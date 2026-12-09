import assert from 'node:assert/strict';
import test from 'node:test';
import type { EventInput, MastermindRules, WorkhorsePlan } from '../shared/types.ts';
import { buildAdvocateVerdict, runExactChecks } from './verifier.ts';

const baseInput: EventInput = {
  eventType: 'Workshop',
  eventDate: '2026-12-23',
  totalBudget: 12000,
  currency: 'INR',
  guests: 40,
  notes: '',
};

const baseRules: MastermindRules = {
  maxSpend: 12000,
  foodCostPerGuestRange: { min: 60, max: 120 },
  minBufferMinutes: 15,
  mustHaveEssentials: ['Projector'],
  topPriorities: ['Stay under cap'],
};

const validPlan: WorkhorsePlan = {
  schedule: [
    {
      id: 's1',
      phaseId: 'setup',
      title: 'Setup',
      startTime: '09:00',
      endTime: '09:30',
      description: 'Prep room',
      notes: '',
    },
    {
      id: 's2',
      phaseId: 'program',
      title: 'Session 1',
      startTime: '09:45',
      endTime: '11:00',
      description: 'Main sprint',
      notes: '',
    },
  ],
  budget: [
    { category: 'Venue & Decor', amount: 3000, reason: 'Room' },
    { category: 'Food & Drinks', amount: 4000, reason: 'Snacks' },
    { category: 'Equipment', amount: 2500, reason: 'Projector' },
    { category: 'Marketing & Extras', amount: 1000, reason: 'Badges' },
    { category: 'Contingency', amount: 1500, reason: 'Buffer' },
  ],
  checklist: [
    { id: 'c1', phaseId: 'prep', task: 'Book room', priority: 'High' },
    { id: 'c2', phaseId: 'setup', task: 'Test HDMI', priority: 'High' },
    { id: 'c3', phaseId: 'program', task: 'Print QR', priority: 'Medium' },
    { id: 'c4', phaseId: 'wrap', task: 'Feedback form', priority: 'Low' },
  ],
  changes: [],
};

test('passes all exact checks for valid plan (with 3+ slots)', () => {
  const plan: WorkhorsePlan = {
    ...validPlan,
    schedule: [
      ...validPlan.schedule,
      {
        id: 's3',
        phaseId: 'wrap',
        title: 'Wrap',
        startTime: '11:15',
        endTime: '11:45',
        description: 'Close',
        notes: '',
      },
    ],
  };

  const { checks, issues } = runExactChecks(baseInput, baseRules, plan);
  assert.equal(issues.length, 0);
  assert.ok(checks.every((c) => c.status === 'pass'));
});

test('flags budget overrun with exact amount', () => {
  const overPlan: WorkhorsePlan = {
    ...validPlan,
    schedule: [
      ...validPlan.schedule,
      {
        id: 's3',
        phaseId: 'wrap',
        title: 'Wrap',
        startTime: '11:15',
        endTime: '11:45',
        description: 'Close',
        notes: '',
      },
    ],
    budget: [
      ...validPlan.budget.slice(0, 4),
      { category: 'Contingency', amount: 2500, reason: 'Too high' },
    ],
  };
  const { checks, issues } = runExactChecks(baseInput, baseRules, overPlan);
  const budgetCheck = checks.find((c) => c.id === 'exact-budget');
  assert.equal(budgetCheck?.status, 'fail');
  assert.ok(issues[0].includes('1,000'));
});

test('flags overlapping schedule slots and tight buffers', () => {
  const badSchedulePlan: WorkhorsePlan = {
    ...validPlan,
    schedule: [
      {
        id: 's1',
        phaseId: 'setup',
        title: 'Setup',
        startTime: '09:00',
        endTime: '09:40',
        description: 'Prep',
        notes: '',
      },
      {
        id: 's2',
        phaseId: 'program',
        title: 'Kickoff',
        startTime: '09:30',
        endTime: '10:30',
        description: 'Overlap',
        notes: '',
      },
      {
        id: 's3',
        phaseId: 'wrap',
        title: 'Wrap',
        startTime: '10:35',
        endTime: '11:00',
        description: '5m gap',
        notes: '',
      },
    ],
  };
  const { checks } = runExactChecks(baseInput, baseRules, badSchedulePlan);
  assert.equal(checks.find((c) => c.id === 'exact-schedule')?.status, 'fail');
  assert.equal(checks.find((c) => c.id === 'exact-buffer')?.status, 'fail');
});

test('verdict approves minor warnings as advisories and blocks on any fail', () => {
  const { checks, issues } = runExactChecks(baseInput, baseRules, {
    ...validPlan,
    schedule: [
      ...validPlan.schedule,
      {
        id: 's3',
        phaseId: 'wrap',
        title: 'Wrap',
        startTime: '11:15',
        endTime: '11:45',
        description: 'Close',
        notes: '',
      },
    ],
  });

  const approvedWithWarn = buildAdvocateVerdict(checks, issues, [
    {
      id: 'ai-venue',
      source: 'ai',
      label: 'Weather & venue',
      status: 'warn',
      detail: 'Confirm forecast 48h out.',
    },
  ]);
  assert.equal(approvedWithWarn.verdict, 'Approved');
  assert.equal(approvedWithWarn.advisories.length, 1);

  const needsFixes = buildAdvocateVerdict(checks, issues, [
    {
      id: 'ai-safety',
      source: 'ai',
      label: 'Safety',
      status: 'fail',
      detail: 'Missing permit.',
    },
  ]);
  assert.equal(needsFixes.verdict, 'Needs Fixes');
  assert.equal(needsFixes.issues.length, 1);
});
