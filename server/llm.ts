import type {
  BudgetCategory,
  CheckItem,
  EventInput,
  MastermindOutput,
  MastermindRules,
  Phase,
  WorkhorsePlan,
} from '../shared/types.ts';
import { BUDGET_CATEGORIES } from '../shared/types.ts';

const TIMEOUT_MS = 60_000;

export function hasLiveProvider(): 'gemini' | 'openai' | null {
  if (process.env.GEMINI_API_KEY?.trim()) return 'gemini';
  if (process.env.OPENAI_API_KEY?.trim()) return 'openai';
  return null;
}

function combineSignals(userSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(TIMEOUT_MS);
  if (!userSignal) return timeoutSignal;
  return AbortSignal.any([userSignal, timeoutSignal]);
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function callJsonModel(
  systemPrompt: string,
  userPrompt: string,
  userSignal?: AbortSignal
): Promise<unknown> {
  const provider = hasLiveProvider();
  if (!provider) {
    throw new Error('NO_PROVIDER');
  }

  const signal = combineSignals(userSignal);

  if (provider === 'gemini') {
    const apiKey = process.env.GEMINI_API_KEY!.trim();
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`MODEL_HTTP_${res.status}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('EMPTY_RESPONSE');
    return extractJson(rawText);
  }

  // OpenAI-compatible path
  const apiKey = process.env.OPENAI_API_KEY!.trim();
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal,
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`MODEL_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawText = data.choices?.[0]?.message?.content;
  if (!rawText) throw new Error('EMPTY_RESPONSE');
  return extractJson(rawText);
}

export async function runLiveMastermind(
  input: EventInput,
  signal?: AbortSignal
): Promise<MastermindOutput> {
  const system = `You are Mastermind, an editorial event architect.
Return strict JSON only. Keep every line short and plain (under 15 words). Do not invent facts outside user input.
Schema:
{
  "phases": [ { "id": "string", "name": "string", "summary": "string" } ], // 4 to 6 phases
  "rules": {
    "maxSpend": number, // <= user totalBudget
    "foodCostPerGuestRange": { "min": number, "max": number },
    "minBufferMinutes": number, // 10 to 20
    "mustHaveEssentials": ["string"],
    "topPriorities": ["string"]
  }
}`;

  const user = `Event input: ${JSON.stringify(input)}. Design 4-6 realistic phases and rules in ${input.currency}.`;
  const parsed = (await callJsonModel(system, user, signal)) as MastermindOutput;

  if (!Array.isArray(parsed?.phases) || parsed.phases.length < 4) {
    throw new Error('INVALID_MASTERMIND_SHAPE');
  }
  return {
    phases: parsed.phases.slice(0, 6),
    rules: {
      maxSpend: Math.min(input.totalBudget, Number(parsed.rules?.maxSpend) || input.totalBudget),
      foodCostPerGuestRange: {
        min: Number(parsed.rules?.foodCostPerGuestRange?.min) || 1,
        max: Number(parsed.rules?.foodCostPerGuestRange?.max) || Math.max(2, Math.round(input.totalBudget / Math.max(1, input.guests))),
      },
      minBufferMinutes: Math.max(5, Number(parsed.rules?.minBufferMinutes) || 15),
      mustHaveEssentials: Array.isArray(parsed.rules?.mustHaveEssentials) ? parsed.rules.mustHaveEssentials : [],
      topPriorities: Array.isArray(parsed.rules?.topPriorities) ? parsed.rules.topPriorities : [],
    },
  };
}

function normalizeCategory(raw: string): BudgetCategory {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('venue') || lower.includes('decor')) return 'Venue & Decor';
  if (lower.includes('food') || lower.includes('drink')) return 'Food & Drinks';
  if (lower.includes('equip') || lower.includes('av') || lower.includes('gear')) return 'Equipment';
  if (lower.includes('market') || lower.includes('extra') || lower.includes('print')) return 'Marketing & Extras';
  if (lower.includes('conting')) return 'Contingency';
  return BUDGET_CATEGORIES[3];
}

export async function runLiveWorkhorse(
  input: EventInput,
  phases: Phase[],
  rules: MastermindRules,
  round: number,
  issues: string[],
  previousPlan: WorkhorsePlan | null,
  signal?: AbortSignal
): Promise<WorkhorsePlan> {
  const system = `You are Workhorse, an event planner drafting structured schedules, budgets, and checklists.
Return strict JSON only. Use 24-hour "HH:MM" times. Keep every description, note, reason, and task short (one concise line).
Budget MUST use ONLY these exact 5 categories: "Venue & Decor", "Food & Drinks", "Equipment", "Marketing & Extras", "Contingency".
Ensure gaps between consecutive schedule slots >= ${rules.minBufferMinutes} minutes, total budget <= ${input.totalBudget} ${input.currency}, and Contingency > 0.
Schema:
{
  "schedule": [{ "id": "s1", "phaseId": "string", "title": "string", "startTime": "HH:MM", "endTime": "HH:MM", "description": "string", "notes": "string" }],
  "budget": [{ "category": "Venue & Decor|Food & Drinks|Equipment|Marketing & Extras|Contingency", "amount": number, "reason": "string" }],
  "checklist": [{ "id": "c1", "phaseId": "string", "task": "string", "priority": "High|Medium|Low" }],
  "changes": ["string"]
}`;

  const user =
    round === 1 || !previousPlan
      ? `Input: ${JSON.stringify(input)}\nPhases: ${JSON.stringify(phases)}\nRules: ${JSON.stringify(rules)}\nDraft Round 1.`
      : `Input: ${JSON.stringify(input)}\nPhases: ${JSON.stringify(phases)}\nRules: ${JSON.stringify(rules)}\nPrevious plan: ${JSON.stringify(previousPlan)}\nIssues to fix (fix ONLY flawed parts and list changes in "changes"): ${JSON.stringify(issues)}`;

  const parsed = (await callJsonModel(system, user, signal)) as WorkhorsePlan;

  return {
    schedule: Array.isArray(parsed?.schedule) ? parsed.schedule : [],
    budget: Array.isArray(parsed?.budget)
      ? parsed.budget.map((b) => ({
          category: normalizeCategory(b.category),
          amount: Math.max(0, Math.round(Number(b.amount) || 0)),
          reason: String(b.reason || ''),
        }))
      : [],
    checklist: Array.isArray(parsed?.checklist) ? parsed.checklist : [],
    changes: Array.isArray(parsed?.changes) ? parsed.changes : [],
  };
}

export async function runLiveAiReview(
  input: EventInput,
  rules: MastermindRules,
  plan: WorkhorsePlan,
  signal?: AbortSignal
): Promise<CheckItem[]> {
  const system = `You are Devil's Advocate performing a realism audit on an event plan.
Check:
1. Unrealistic food cost per guest (compare against currency ${input.currency} and ${input.guests} guests)
2. Missing setup or transition time
3. Weather or venue gaps
4. Safety or permit gaps
5. Missing essentials for this event type
Return strict JSON only:
{
  "checks": [
    { "id": "ai-food", "label": "Food cost per guest", "status": "pass|warn|fail", "detail": "short 1-line reason" },
    { "id": "ai-setup", "label": "Setup & transition time", "status": "pass|warn|fail", "detail": "short 1-line reason" },
    { "id": "ai-venue", "label": "Weather & venue gaps", "status": "pass|warn|fail", "detail": "short 1-line reason" },
    { "id": "ai-safety", "label": "Safety, permits & essentials", "status": "pass|warn|fail", "detail": "short 1-line reason" }
  ]
}
Use "fail" ONLY for serious realistic blockers; use "warn" for minor advisories; use "pass" when solid.`;

  const user = `Input: ${JSON.stringify(input)}\nRules: ${JSON.stringify(rules)}\nPlan: ${JSON.stringify(plan)}`;
  const parsed = (await callJsonModel(system, user, signal)) as {
    checks?: Array<{ id?: string; label?: string; status?: string; detail?: string }>;
  };

  if (!Array.isArray(parsed?.checks)) {
    throw new Error('INVALID_ADVOCATE_SHAPE');
  }

  return parsed.checks.map((c, idx) => ({
    id: c.id || `ai-${idx + 1}`,
    source: 'ai',
    label: String(c.label || 'Realism check'),
    status: c.status === 'fail' || c.status === 'warn' ? c.status : 'pass',
    detail: String(c.detail || ''),
  }));
}
