export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface EventInput {
  eventType: string;
  eventDate: string;
  totalBudget: number;
  currency: Currency;
  guests: number;
  notes: string;
}

export type AgentId = 'mastermind' | 'workhorse' | 'advocate';

export interface Phase {
  id: string;
  name: string;
  summary: string;
}

export interface MastermindRules {
  maxSpend: number;
  foodCostPerGuestRange: {
    min: number;
    max: number;
  };
  minBufferMinutes: number;
  mustHaveEssentials: string[];
  topPriorities: string[];
}

export interface MastermindOutput {
  phases: Phase[];
  rules: MastermindRules;
}

export interface ScheduleItem {
  id: string;
  phaseId: string;
  title: string;
  startTime: string; // 24h HH:MM
  endTime: string;   // 24h HH:MM
  description: string;
  notes: string;
}

export type BudgetCategory =
  | 'Venue & Decor'
  | 'Food & Drinks'
  | 'Equipment'
  | 'Marketing & Extras'
  | 'Contingency';

export const BUDGET_CATEGORIES: BudgetCategory[] = [
  'Venue & Decor',
  'Food & Drinks',
  'Equipment',
  'Marketing & Extras',
  'Contingency',
];

export interface BudgetItem {
  category: BudgetCategory;
  amount: number;
  reason: string;
}

export type ChecklistPriority = 'High' | 'Medium' | 'Low';

export interface ChecklistItem {
  id: string;
  phaseId: string;
  task: string;
  priority: ChecklistPriority;
}

export interface WorkhorsePlan {
  schedule: ScheduleItem[];
  budget: BudgetItem[];
  checklist: ChecklistItem[];
  changes: string[];
}

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface CheckItem {
  id: string;
  source: 'exact' | 'ai';
  label: string;
  status: CheckStatus;
  detail: string;
}

export type AdvocateVerdict = 'Approved' | 'Needs Fixes';

export interface AdvocateOutput {
  exactChecks: CheckItem[];
  aiChecks: CheckItem[];
  issues: string[];
  advisories: string[];
  verdict: AdvocateVerdict;
}

export interface WarRoomCard {
  id: string;
  agent: AgentId;
  round: number;
  summary: string;
  durationMs: number;
  details: {
    phases?: Phase[];
    rules?: MastermindRules;
    scheduleCount?: number;
    budgetTotal?: number;
    checklistCount?: number;
    notes?: string[];
  };
  changes?: string[];
  checks?: CheckItem[];
  issues?: string[];
  advisories?: string[];
  verdict?: AdvocateVerdict;
}

export type FinalStatus = 'Passed all checks' | 'Completed with advisories';

export type StreamEvent =
  | {
      type: 'status';
      round: number;
      maxRounds: number;
      activeAgent: AgentId;
      message: string;
    }
  | {
      type: 'card';
      card: WarRoomCard;
    }
  | {
      type: 'plan';
      phases: Phase[];
      rules: MastermindRules;
      plan: WorkhorsePlan;
    }
  | {
      type: 'complete';
      finalStatus: FinalStatus;
      leftovers: string[];
      roundsUsed: number;
      mode: 'live' | 'studio';
    }
  | {
      type: 'error';
      message: string;
    };
