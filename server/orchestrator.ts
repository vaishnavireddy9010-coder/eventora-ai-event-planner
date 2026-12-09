import { formatMoney } from '../shared/format.ts';
import type {
  AdvocateOutput,
  EventInput,
  FinalStatus,
  MastermindOutput,
  StreamEvent,
  WarRoomCard,
  WorkhorsePlan,
} from '../shared/types.ts';
import {
  hasLiveProvider,
  runLiveAiReview,
  runLiveMastermind,
  runLiveWorkhorse,
} from './llm.ts';
import {
  runStudioAiReview,
  runStudioMastermind,
  runStudioWorkhorse,
} from './studioEngine.ts';
import { buildAdvocateVerdict, runExactChecks } from './verifier.ts';

const MAX_ROUNDS = 3;

function withTimeout(parentSignal: AbortSignal, ms = 60_000): AbortSignal {
  return AbortSignal.any([parentSignal, AbortSignal.timeout(ms)]);
}

export async function runPlanningPipeline(
  input: EventInput,
  emit: (event: StreamEvent) => void,
  signal: AbortSignal
): Promise<void> {
  const provider = hasLiveProvider();
  let mode: 'live' | 'studio' = provider ? 'live' : 'studio';

  // Run the live agent when a provider is configured. If the live call fails
  // (bad key, quota, outage, malformed output), switch the rest of the run to
  // the offline Studio Engine so the user still gets a plan.
  async function liveOrStudio<T>(live: () => Promise<T>, studio: () => Promise<T>): Promise<T> {
    if (mode === 'live') {
      try {
        return await live();
      } catch (err) {
        if (signal.aborted) throw err;
        console.warn('Live provider failed, falling back to Studio Engine:', err instanceof Error ? err.message : err);
        mode = 'studio';
      }
    }
    return studio();
  }

  // Step 1: Mastermind
  emit({
    type: 'status',
    round: 1,
    maxRounds: MAX_ROUNDS,
    activeAgent: 'mastermind',
    message: 'Mastermind is mapping phases and budget guardrails…',
  });

  const mmStart = Date.now();
  const mmSignal = withTimeout(signal);
  const mastermind: MastermindOutput = await liveOrStudio(
    () => runLiveMastermind(input, mmSignal),
    () => runStudioMastermind(input, signal)
  );
  const mmDuration = Date.now() - mmStart;

  const mmCard: WarRoomCard = {
    id: 'mastermind-r1',
    agent: 'mastermind',
    round: 1,
    summary: `Locked ${mastermind.phases.length} phases, ${mastermind.rules.minBufferMinutes}m buffers, and ${formatMoney(mastermind.rules.maxSpend, input.currency)} cap.`,
    durationMs: mmDuration,
    details: {
      phases: mastermind.phases,
      rules: mastermind.rules,
    },
  };
  emit({ type: 'card', card: mmCard });

  // Step 2 & 3: Workhorse <-> Devil's Advocate loop (hard stop at 3 rounds)
  let currentPlan: WorkhorsePlan | null = null;
  let lastAdvocate: AdvocateOutput | null = null;
  let pendingIssues: string[] = [];
  let roundsUsed = 0;

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    roundsUsed = round;

    // Workhorse
    emit({
      type: 'status',
      round,
      maxRounds: MAX_ROUNDS,
      activeAgent: 'workhorse',
      message:
        round === 1
          ? 'Workhorse is drafting the schedule, budget, and checklist…'
          : `Workhorse is fixing ${pendingIssues.length} flagged issue${pendingIssues.length === 1 ? '' : 's'}…`,
    });

    const whStart = Date.now();
    const whSignal = withTimeout(signal);
    const previousPlan: WorkhorsePlan | null = currentPlan;
    currentPlan = await liveOrStudio<WorkhorsePlan>(
      () =>
        runLiveWorkhorse(
            input,
            mastermind.phases,
            mastermind.rules,
            round,
            pendingIssues,
            previousPlan,
            whSignal
          ),
      () =>
        runStudioWorkhorse(
            input,
            mastermind.phases,
            mastermind.rules,
            round,
            pendingIssues,
            signal
          )
    );
    const whDuration = Date.now() - whStart;

    const plannedSum = currentPlan.budget.reduce((s, b) => s + b.amount, 0);
    const whCard: WarRoomCard = {
      id: `workhorse-r${round}`,
      agent: 'workhorse',
      round,
      summary:
        round === 1
          ? `Drafted ${currentPlan.schedule.length} slots, ${formatMoney(plannedSum, input.currency)} split, ${currentPlan.checklist.length} tasks.`
          : `Revised plan (${currentPlan.changes.length || 1} update${currentPlan.changes.length === 1 ? '' : 's'}) and adjusted budget to ${formatMoney(plannedSum, input.currency)}.`,
      durationMs: whDuration,
      changes: round > 1 ? currentPlan.changes : undefined,
      details: {
        scheduleCount: currentPlan.schedule.length,
        budgetTotal: plannedSum,
        checklistCount: currentPlan.checklist.length,
        notes: currentPlan.budget.map(
          (b) => `${b.category}: ${formatMoney(b.amount, input.currency)} — ${b.reason}`
        ),
      },
    };
    emit({ type: 'card', card: whCard });
    emit({
      type: 'plan',
      phases: mastermind.phases,
      rules: mastermind.rules,
      plan: currentPlan,
    });

    // Devil's Advocate
    emit({
      type: 'status',
      round,
      maxRounds: MAX_ROUNDS,
      activeAgent: 'advocate',
      message: 'Checking budget math, overlapping slots, and venue realism…',
    });

    const daStart = Date.now();
    const { checks: exactChecks, issues: exactIssues } = runExactChecks(
      input,
      mastermind.rules,
      currentPlan
    );

    const aiSignal = withTimeout(signal);
    const planForReview = currentPlan;
    const aiChecks = await liveOrStudio(
      () => runLiveAiReview(input, mastermind.rules, planForReview, aiSignal),
      () => runStudioAiReview(input, mastermind.rules, planForReview, signal)
    );

    const advocate = buildAdvocateVerdict(exactChecks, exactIssues, aiChecks);
    lastAdvocate = advocate;
    const daDuration = Date.now() - daStart;

    const allChecks = [...advocate.exactChecks, ...advocate.aiChecks];
    const failCount = advocate.issues.length;
    const warnCount = advocate.advisories.length;

    const daSummary =
      advocate.verdict === 'Approved'
        ? warnCount > 0
          ? `Approved with ${warnCount} minor advisor${warnCount === 1 ? 'y' : 'ies'}.`
          : 'Approved — every exact and realism check passed.'
        : round < MAX_ROUNDS
          ? `Found ${failCount} problem${failCount === 1 ? '' : 's'}, sending back to the Workhorse.`
          : `Reached round limit with ${failCount} item${failCount === 1 ? '' : 's'} remaining.`;

    const daCard: WarRoomCard = {
      id: `advocate-r${round}`,
      agent: 'advocate',
      round,
      summary: daSummary,
      durationMs: daDuration,
      checks: allChecks,
      issues: advocate.issues,
      advisories: advocate.advisories,
      verdict: advocate.verdict,
      details: {
        notes: allChecks.map((c) => `[${c.status.toUpperCase()}] ${c.label}: ${c.detail}`),
      },
    };
    emit({ type: 'card', card: daCard });

    if (advocate.verdict === 'Approved') {
      break;
    }

    pendingIssues = advocate.issues;
  }

  const leftovers = [
    ...(lastAdvocate?.issues ?? []),
    ...(lastAdvocate?.advisories ?? []),
  ];

  const finalStatus: FinalStatus =
    lastAdvocate?.verdict === 'Approved' && leftovers.length === 0
      ? 'Passed all checks'
      : 'Completed with advisories';

  emit({
    type: 'complete',
    finalStatus,
    leftovers,
    roundsUsed,
    mode,
  });
}
