// Studio Engine: a deterministic, offline planner used when no live LLM key is configured.
// It mirrors the shapes produced by the live agents in llm.ts so the pipeline behaves the same.
import type {
  BudgetCategory,
  BudgetItem,
  CheckItem,
  ChecklistItem,
  Currency,
  EventInput,
  MastermindOutput,
  MastermindRules,
  Phase,
  ScheduleItem,
  WorkhorsePlan,
} from '../shared/types.ts';

// Rough per-guest food cost bands by currency.
const FOOD_BANDS: Record<Currency, { min: number; max: number }> = {
  INR: { min: 400, max: 2500 },
  USD: { min: 15, max: 90 },
  EUR: { min: 14, max: 85 },
  GBP: { min: 12, max: 75 },
};

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

type Kind = 'wedding' | 'conference' | 'party' | 'workshop' | 'general';

function classify(eventType: string): Kind {
  const t = eventType.toLowerCase();
  if (/(wedding|reception|engagement|sangeet|marriage)/.test(t)) return 'wedding';
  if (/(conference|summit|meetup|seminar|corporate|launch|expo|hackathon)/.test(t)) return 'conference';
  if (/(birthday|party|anniversary|celebration|shower|gala|festival)/.test(t)) return 'party';
  if (/(workshop|class|training|bootcamp|retreat)/.test(t)) return 'workshop';
  return 'general';
}

interface PhaseTemplate {
  id: string;
  name: string;
  summary: string;
  slotTitle: string;
  minutes: number;
  description: string;
}

const TEMPLATES: Record<Kind, { start: number; phases: PhaseTemplate[]; essentials: string[]; priorities: string[] }> = {
  wedding: {
    start: 14 * 60,
    phases: [
      { id: 'setup', name: 'Venue Setup', summary: 'Decor, seating, and sound check.', slotTitle: 'Venue setup & decor', minutes: 90, description: 'Dress the venue and test sound.' },
      { id: 'welcome', name: 'Guest Welcome', summary: 'Arrival, seating, and welcome drinks.', slotTitle: 'Guest arrival & welcome', minutes: 45, description: 'Greet guests and guide seating.' },
      { id: 'ceremony', name: 'Ceremony', summary: 'Main ritual and vows.', slotTitle: 'Ceremony', minutes: 60, description: 'Core ceremony with officiant.' },
      { id: 'dinner', name: 'Dinner', summary: 'Served or buffet meal.', slotTitle: 'Dinner service', minutes: 75, description: 'Meal service for all guests.' },
      { id: 'celebration', name: 'Celebration', summary: 'Toasts, music, and dancing.', slotTitle: 'Toasts & dancing', minutes: 75, description: 'Speeches followed by dance floor.' },
      { id: 'wrap', name: 'Send-off & Wrap', summary: 'Farewell and teardown.', slotTitle: 'Send-off & teardown', minutes: 45, description: 'Farewell moment, then clear venue.' },
    ],
    essentials: ['Officiant', 'Seating plan', 'Sound system', 'Catering', 'First-aid kit'],
    priorities: ['Smooth ceremony timing', 'Guest comfort', 'Quality catering'],
  },
  conference: {
    start: 8 * 60 + 30,
    phases: [
      { id: 'setup', name: 'Setup & Check-in', summary: 'AV test and registration desk.', slotTitle: 'AV check & registration', minutes: 60, description: 'Test AV and open check-in.' },
      { id: 'keynote', name: 'Keynote', summary: 'Opening talk sets the theme.', slotTitle: 'Opening keynote', minutes: 60, description: 'Welcome and headline talk.' },
      { id: 'sessions', name: 'Sessions', summary: 'Talks and panels.', slotTitle: 'Morning sessions', minutes: 90, description: 'Talks and a moderated panel.' },
      { id: 'lunch', name: 'Lunch & Networking', summary: 'Meal and open networking.', slotTitle: 'Lunch & networking', minutes: 60, description: 'Lunch with sponsor tables.' },
      { id: 'workshops', name: 'Workshops', summary: 'Hands-on breakout tracks.', slotTitle: 'Breakout workshops', minutes: 90, description: 'Parallel hands-on breakouts.' },
      { id: 'close', name: 'Closing', summary: 'Wrap-up and teardown.', slotTitle: 'Closing remarks & teardown', minutes: 45, description: 'Key takeaways, then pack down.' },
    ],
    essentials: ['Projector & mics', 'Wi-Fi', 'Name badges', 'Catering', 'Signage'],
    priorities: ['On-time sessions', 'Reliable AV', 'Networking time'],
  },
  party: {
    start: 17 * 60,
    phases: [
      { id: 'setup', name: 'Setup', summary: 'Decor, music, and food stations.', slotTitle: 'Decor & music setup', minutes: 75, description: 'Decorate and set playlist.' },
      { id: 'arrival', name: 'Arrival', summary: 'Guests arrive with drinks.', slotTitle: 'Guest arrival & drinks', minutes: 45, description: 'Welcome drinks and mingling.' },
      { id: 'activities', name: 'Activities', summary: 'Games or entertainment.', slotTitle: 'Games & entertainment', minutes: 60, description: 'Planned activity block.' },
      { id: 'food', name: 'Food', summary: 'Main food service.', slotTitle: 'Food service', minutes: 60, description: 'Buffet or served meal.' },
      { id: 'highlight', name: 'Highlight Moment', summary: 'Cake, toast, or reveal.', slotTitle: 'Cake & toasts', minutes: 30, description: 'The signature moment.' },
      { id: 'wrap', name: 'Wrap-up', summary: 'Goodbyes and cleanup.', slotTitle: 'Goodbyes & cleanup', minutes: 45, description: 'Thank guests and tidy up.' },
    ],
    essentials: ['Music', 'Food & drinks', 'Decor', 'Seating', 'Cleanup supplies'],
    priorities: ['Fun atmosphere', 'Good food', 'Easy flow'],
  },
  workshop: {
    start: 9 * 60 + 30,
    phases: [
      { id: 'setup', name: 'Room Setup', summary: 'Tables, materials, and screen.', slotTitle: 'Room & materials setup', minutes: 45, description: 'Lay out kits and test screen.' },
      { id: 'intro', name: 'Introduction', summary: 'Goals and icebreaker.', slotTitle: 'Welcome & icebreaker', minutes: 30, description: 'Set goals and warm up.' },
      { id: 'session1', name: 'Hands-on Block 1', summary: 'Guided practice.', slotTitle: 'Hands-on block 1', minutes: 90, description: 'Guided core exercise.' },
      { id: 'lunch', name: 'Lunch Break', summary: 'Meal and rest.', slotTitle: 'Lunch break', minutes: 60, description: 'Lunch for attendees.' },
      { id: 'session2', name: 'Hands-on Block 2', summary: 'Projects and feedback.', slotTitle: 'Hands-on block 2', minutes: 90, description: 'Project work with feedback.' },
      { id: 'close', name: 'Showcase & Close', summary: 'Demos and wrap.', slotTitle: 'Showcase & wrap', minutes: 45, description: 'Short demos and next steps.' },
    ],
    essentials: ['Materials kits', 'Screen', 'Wi-Fi', 'Lunch', 'Feedback forms'],
    priorities: ['Hands-on time', 'Clear instructions', 'Attendee feedback'],
  },
  general: {
    start: 10 * 60,
    phases: [
      { id: 'setup', name: 'Setup', summary: 'Venue, seating, and AV ready.', slotTitle: 'Venue setup', minutes: 60, description: 'Prepare the space and test AV.' },
      { id: 'welcome', name: 'Welcome', summary: 'Arrival and opening.', slotTitle: 'Guest arrival & welcome', minutes: 45, description: 'Greet guests and open.' },
      { id: 'main', name: 'Main Program', summary: 'Core agenda of the event.', slotTitle: 'Main program', minutes: 90, description: 'Primary event activities.' },
      { id: 'meal', name: 'Meal', summary: 'Food and refreshments.', slotTitle: 'Meal service', minutes: 60, description: 'Food and drinks for guests.' },
      { id: 'close', name: 'Closing', summary: 'Thanks and teardown.', slotTitle: 'Closing & teardown', minutes: 45, description: 'Thank guests and pack down.' },
    ],
    essentials: ['Venue', 'Seating', 'Catering', 'Sound', 'First-aid kit'],
    priorities: ['Guest experience', 'Staying on budget', 'Smooth timing'],
  },
};

function toHHMM(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

export async function runStudioMastermind(
  input: EventInput,
  signal?: AbortSignal
): Promise<MastermindOutput> {
  await wait(700, signal);
  const tpl = TEMPLATES[classify(input.eventType)];
  const band = FOOD_BANDS[input.currency] ?? FOOD_BANDS.USD;

  const phases: Phase[] = tpl.phases.map((p) => ({ id: p.id, name: p.name, summary: p.summary }));
  const essentials = [...tpl.essentials];
  if (input.guests >= 100 && !essentials.includes('Crowd & safety plan')) {
    essentials.push('Crowd & safety plan');
  }

  return {
    phases,
    rules: {
      maxSpend: input.totalBudget,
      foodCostPerGuestRange: { min: band.min, max: band.max },
      minBufferMinutes: 15,
      mustHaveEssentials: essentials,
      topPriorities: tpl.priorities,
    },
  };
}

// Share of the total budget per category. Sums to 1.
const SPLIT: Record<BudgetCategory, number> = {
  'Venue & Decor': 0.3,
  'Food & Drinks': 0.38,
  Equipment: 0.12,
  'Marketing & Extras': 0.1,
  Contingency: 0.1,
};

const REASONS: Record<BudgetCategory, string> = {
  'Venue & Decor': 'Space rental and core styling.',
  'Food & Drinks': 'Catering sized to the guest count.',
  Equipment: 'Sound, lighting, and AV rental.',
  'Marketing & Extras': 'Invites, signage, and small touches.',
  Contingency: 'Buffer for surprises and overruns.',
};

export async function runStudioWorkhorse(
  input: EventInput,
  phases: Phase[],
  rules: MastermindRules,
  round: number,
  issues: string[],
  signal?: AbortSignal
): Promise<WorkhorsePlan> {
  await wait(900, signal);
  const tpl = TEMPLATES[classify(input.eventType)];
  const buffer = Math.max(rules.minBufferMinutes, 15);

  // Build the schedule from the phases, keeping every gap >= buffer.
  const schedule: ScheduleItem[] = [];
  let cursor = tpl.start;
  phases.forEach((phase, idx) => {
    const match = tpl.phases.find((p) => p.id === phase.id);
    const minutes = match?.minutes ?? 60;
    // Keep the day inside 23:59.
    if (cursor + minutes > 23 * 60 + 59) return;
    schedule.push({
      id: `s${idx + 1}`,
      phaseId: phase.id,
      title: match?.slotTitle ?? phase.name,
      startTime: toHHMM(cursor),
      endTime: toHHMM(cursor + minutes),
      description: match?.description ?? phase.summary,
      notes: idx === 0 ? 'Crew arrives 30 minutes early.' : `${buffer}m transition before this slot.`,
    });
    cursor += minutes + buffer;
  });

  // Budget: split under the cap, and never exceed the max spend.
  const cap = Math.min(input.totalBudget, rules.maxSpend || input.totalBudget);
  const budget: BudgetItem[] = (Object.keys(SPLIT) as BudgetCategory[]).map((category) => ({
    category,
    amount: Math.max(0, Math.floor(cap * SPLIT[category])),
    reason: REASONS[category],
  }));
  const contingency = budget.find((b) => b.category === 'Contingency')!;
  if (contingency.amount <= 0) contingency.amount = Math.min(1, cap);
  let sum = budget.reduce((s, b) => s + b.amount, 0);
  if (sum > cap) {
    const venue = budget[0];
    venue.amount = Math.max(0, venue.amount - (sum - cap));
    sum = budget.reduce((s, b) => s + b.amount, 0);
  }

  const firstPhase = phases[0]?.id ?? 'setup';
  const lastPhase = phases[phases.length - 1]?.id ?? firstPhase;
  const checklist: ChecklistItem[] = [
    { id: 'c1', phaseId: firstPhase, task: `Book venue for ${input.guests} guests`, priority: 'High' },
    { id: 'c2', phaseId: phases.find((p) => /food|meal|dinner|lunch/i.test(p.name))?.id ?? firstPhase, task: 'Confirm catering menu and headcount', priority: 'High' },
    { id: 'c3', phaseId: firstPhase, task: 'Reserve sound and AV equipment', priority: 'Medium' },
    { id: 'c4', phaseId: firstPhase, task: 'Send invitations and track RSVPs', priority: 'Medium' },
    ...rules.mustHaveEssentials.slice(0, 4).map((essential, i) => ({
      id: `c${5 + i}`,
      phaseId: firstPhase,
      task: `Confirm: ${essential}`,
      priority: (i < 2 ? 'High' : 'Low') as ChecklistItem['priority'],
    })),
    { id: 'c9', phaseId: lastPhase, task: 'Assign teardown crew and cleanup', priority: 'Low' },
  ];

  const changes =
    round > 1 && issues.length > 0
      ? issues.map((issue) => `Addressed: ${issue.slice(0, 90)}`)
      : [];

  return { schedule, budget, checklist, changes };
}

export async function runStudioAiReview(
  input: EventInput,
  rules: MastermindRules,
  plan: WorkhorsePlan,
  signal?: AbortSignal
): Promise<CheckItem[]> {
  await wait(600, signal);
  const checks: CheckItem[] = [];

  const food = plan.budget.find((b) => b.category === 'Food & Drinks')?.amount ?? 0;
  const perGuest = input.guests > 0 ? Math.round(food / input.guests) : 0;
  const { min, max } = rules.foodCostPerGuestRange;
  checks.push({
    id: 'ai-food',
    source: 'ai',
    label: 'Food cost per guest',
    status: perGuest < min ? 'warn' : 'pass',
    detail:
      perGuest < min
        ? `About ${perGuest} ${input.currency} per guest, below the typical ${min}–${max}.`
        : `About ${perGuest} ${input.currency} per guest, a workable amount.`,
  });

  const hasSetup = plan.schedule.some((s) => /setup|check/i.test(s.title));
  checks.push({
    id: 'ai-setup',
    source: 'ai',
    label: 'Setup & transition time',
    status: hasSetup ? 'pass' : 'warn',
    detail: hasSetup ? 'Dedicated setup slot and buffered transitions.' : 'Add a setup slot before guests arrive.',
  });

  const month = Number(input.eventDate.slice(5, 7));
  const rainy = month >= 6 && month <= 9;
  checks.push({
    id: 'ai-venue',
    source: 'ai',
    label: 'Weather & venue gaps',
    status: rainy ? 'warn' : 'pass',
    detail: rainy ? 'Rain-prone season: keep an indoor or covered backup.' : 'No obvious weather risk; confirm venue access.',
  });

  const large = input.guests >= 150;
  checks.push({
    id: 'ai-safety',
    source: 'ai',
    label: 'Safety, permits & essentials',
    status: large ? 'warn' : 'pass',
    detail: large ? 'Large crowd: check permits and on-site first aid.' : 'Essentials covered for this group size.',
  });

  return checks;
}
