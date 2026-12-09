import { formatMoney, normalizeHHMM, parseTimeToMinutes } from '../shared/format.ts';
import type {
  AdvocateOutput,
  AdvocateVerdict,
  CheckItem,
  EventInput,
  MastermindRules,
  WorkhorsePlan,
} from '../shared/types.ts';

export function runExactChecks(
  input: EventInput,
  rules: MastermindRules,
  plan: WorkhorsePlan
): { checks: CheckItem[]; issues: string[] } {
  const checks: CheckItem[] = [];
  const issues: string[] = [];

  // 1. Budget check
  const budgetSum = (plan.budget ?? []).reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  const hasNegative = (plan.budget ?? []).some((item) => !Number.isFinite(item.amount) || item.amount < 0);
  if (hasNegative) {
    const msg = 'One or more budget lines have invalid or negative amounts.';
    checks.push({
      id: 'exact-budget',
      source: 'exact',
      label: 'Budget math & cap',
      status: 'fail',
      detail: msg,
    });
    issues.push(msg);
  } else if (budgetSum > input.totalBudget) {
    const overrun = budgetSum - input.totalBudget;
    const msg = `Planned spend (${formatMoney(budgetSum, input.currency)}) exceeds budget by ${formatMoney(overrun, input.currency)}.`;
    checks.push({
      id: 'exact-budget',
      source: 'exact',
      label: 'Budget math & cap',
      status: 'fail',
      detail: msg,
    });
    issues.push(msg);
  } else {
    const remaining = input.totalBudget - budgetSum;
    checks.push({
      id: 'exact-budget',
      source: 'exact',
      label: 'Budget math & cap',
      status: 'pass',
      detail: `${formatMoney(budgetSum, input.currency)} planned (${formatMoney(remaining, input.currency)} under cap).`,
    });
  }

  // 2. Schedule time validity & overlap check
  const schedule = plan.schedule ?? [];
  const parsedSlots = schedule.map((slot) => ({
    slot,
    start: parseTimeToMinutes(slot.startTime),
    end: parseTimeToMinutes(slot.endTime),
  }));

  const invalidSlots = parsedSlots.filter(
    (item) => item.start === null || item.end === null || item.start >= item.end
  );

  const validSorted = parsedSlots
    .filter((item): item is { slot: (typeof schedule)[number]; start: number; end: number } =>
      item.start !== null && item.end !== null && item.start < item.end
    )
    .sort((a, b) => a.start - b.start);

  const overlaps: string[] = [];
  for (let i = 1; i < validSorted.length; i++) {
    const prev = validSorted[i - 1];
    const curr = validSorted[i];
    if (curr.start < prev.end) {
      overlaps.push(
        `"${prev.slot.title}" (${normalizeHHMM(prev.slot.startTime)}–${normalizeHHMM(prev.slot.endTime)}) overlaps "${curr.slot.title}" (${normalizeHHMM(curr.slot.startTime)}–${normalizeHHMM(curr.slot.endTime)})`
      );
    }
  }

  if (invalidSlots.length > 0 || overlaps.length > 0) {
    const parts: string[] = [];
    if (invalidSlots.length > 0) {
      parts.push(
        `${invalidSlots.length} slot(s) have invalid start/end times (${invalidSlots.map((s) => s.slot.title).join(', ')})`
      );
    }
    if (overlaps.length > 0) {
      parts.push(overlaps.join('; '));
    }
    const msg = `Schedule conflict: ${parts.join('. ')}.`;
    checks.push({
      id: 'exact-schedule',
      source: 'exact',
      label: 'Valid slots & zero overlaps',
      status: 'fail',
      detail: msg,
    });
    issues.push(msg);
  } else {
    checks.push({
      id: 'exact-schedule',
      source: 'exact',
      label: 'Valid slots & zero overlaps',
      status: 'pass',
      detail: `All ${schedule.length} time slots are valid and conflict-free.`,
    });
  }

  // 3. Minimum buffer check
  const minBuffer = Math.max(0, rules.minBufferMinutes ?? 10);
  const bufferViolations: string[] = [];
  for (let i = 1; i < validSorted.length; i++) {
    const prev = validSorted[i - 1];
    const curr = validSorted[i];
    const gap = curr.start - prev.end;
    if (gap >= 0 && gap < minBuffer) {
      bufferViolations.push(
        `${gap}m gap between "${prev.slot.title}" and "${curr.slot.title}" (need ${minBuffer}m)`
      );
    }
  }

  if (bufferViolations.length > 0) {
    const msg = `Buffer too tight: ${bufferViolations.join('; ')}.`;
    checks.push({
      id: 'exact-buffer',
      source: 'exact',
      label: `Minimum ${minBuffer}m buffer`,
      status: 'fail',
      detail: msg,
    });
    issues.push(msg);
  } else {
    checks.push({
      id: 'exact-buffer',
      source: 'exact',
      label: `Minimum ${minBuffer}m buffer`,
      status: 'pass',
      detail: `Every transition gives at least ${minBuffer} minutes of breathing room.`,
    });
  }

  // 4. Completeness & contingency check
  const hasSchedule = schedule.length >= 3;
  const hasBudget = (plan.budget ?? []).length >= 3;
  const hasChecklist = (plan.checklist ?? []).length >= 4;
  const contingencyLine = (plan.budget ?? []).find(
    (b) => b.category.toLowerCase().includes('contingency') && b.amount > 0
  );

  const missingParts: string[] = [];
  if (!hasSchedule) missingParts.push('complete schedule');
  if (!hasBudget) missingParts.push('budget breakdown');
  if (!hasChecklist) missingParts.push('action checklist');
  if (!contingencyLine) missingParts.push('positive Contingency budget line');

  if (missingParts.length > 0) {
    const msg = `Plan is incomplete: missing ${missingParts.join(', ')}.`;
    checks.push({
      id: 'exact-completeness',
      source: 'exact',
      label: 'All sections & contingency',
      status: 'fail',
      detail: msg,
    });
    issues.push(msg);
  } else {
    checks.push({
      id: 'exact-completeness',
      source: 'exact',
      label: 'All sections & contingency',
      status: 'pass',
      detail: `Schedule (${schedule.length}), budget (${plan.budget.length}), checklist (${plan.checklist.length}), and ${formatMoney(contingencyLine!.amount, input.currency)} contingency present.`,
    });
  }

  return { checks, issues };
}

export function buildAdvocateVerdict(
  exactChecks: CheckItem[],
  exactIssues: string[],
  aiChecks: CheckItem[]
): AdvocateOutput {
  const aiIssues = aiChecks
    .filter((c) => c.status === 'fail')
    .map((c) => `${c.label}: ${c.detail}`);
  const advisories = aiChecks
    .filter((c) => c.status === 'warn')
    .map((c) => `${c.label}: ${c.detail}`);

  const allIssues = [...exactIssues, ...aiIssues];
  const hasExactFail = exactChecks.some((c) => c.status === 'fail');
  const hasSeriousAiFail = aiChecks.some((c) => c.status === 'fail');

  const verdict: AdvocateVerdict =
    hasExactFail || hasSeriousAiFail ? 'Needs Fixes' : 'Approved';

  return {
    exactChecks,
    aiChecks,
    issues: allIssues,
    advisories,
    verdict,
  };
}
