import { formatDuration, formatMoney } from '../../shared/format.ts';
import type { EventInput, Phase, WorkhorsePlan } from '../../shared/types.ts';

export function buildMarkdownExport(
  input: EventInput,
  phases: Phase[],
  plan: WorkhorsePlan,
  checkedIds: Set<string>
): string {
  const lines: string[] = [];
  lines.push(`# Eventora Plan — ${input.eventType}`);
  lines.push(`**Date:** ${input.eventDate} | **Guests:** ${input.guests} | **Budget Cap:** ${formatMoney(input.totalBudget, input.currency)}`);
  if (input.notes) {
    lines.push(`**Notes:** ${input.notes}`);
  }
  lines.push('');

  lines.push('## Schedule');
  for (const phase of phases) {
    const slots = plan.schedule.filter((s) => s.phaseId === phase.id);
    if (slots.length === 0) continue;
    lines.push(`### ${phase.name}`);
    for (const s of slots) {
      const dur = formatDuration(s.startTime, s.endTime);
      lines.push(`- **${s.startTime}–${s.endTime}** (${dur}) — **${s.title}**: ${s.description}${s.notes ? ` _(${s.notes})_` : ''}`);
    }
    lines.push('');
  }

  lines.push('## Budget Breakdown');
  const totalPlanned = plan.budget.reduce((sum, b) => sum + b.amount, 0);
  lines.push(`| Category | Amount | Share | Reason |`);
  lines.push(`| --- | ---: | ---: | --- |`);
  for (const b of plan.budget) {
    const pct = totalPlanned > 0 ? Math.round((b.amount / totalPlanned) * 100) : 0;
    lines.push(`| ${b.category} | ${formatMoney(b.amount, input.currency)} | ${pct}% | ${b.reason} |`);
  }
  lines.push(`| **Total Planned** | **${formatMoney(totalPlanned, input.currency)}** | **100%** | **Cap: ${formatMoney(input.totalBudget, input.currency)}** |`);
  lines.push('');

  lines.push('## Action Checklist');
  for (const phase of phases) {
    const tasks = plan.checklist.filter((c) => c.phaseId === phase.id);
    if (tasks.length === 0) continue;
    lines.push(`### ${phase.name}`);
    for (const t of tasks) {
      const box = checkedIds.has(t.id) ? 'x' : ' ';
      lines.push(`- [${box}] **[${t.priority}]** ${t.task}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function buildTextExport(
  input: EventInput,
  phases: Phase[],
  plan: WorkhorsePlan,
  checkedIds: Set<string>
): string {
  const lines: string[] = [];
  lines.push(`EVENTORA — ${input.eventType.toUpperCase()}`);
  lines.push(`Date: ${input.eventDate} | Guests: ${input.guests} | Budget: ${formatMoney(input.totalBudget, input.currency)}`);
  if (input.notes) lines.push(`Notes: ${input.notes}`);
  lines.push('');
  lines.push('SCHEDULE');
  lines.push('--------');
  for (const phase of phases) {
    const slots = plan.schedule.filter((s) => s.phaseId === phase.id);
    if (slots.length === 0) continue;
    lines.push(`[${phase.name}]`);
    for (const s of slots) {
      lines.push(`  ${s.startTime}-${s.endTime} (${formatDuration(s.startTime, s.endTime)}) ${s.title} — ${s.description}`);
      if (s.notes) lines.push(`    Note: ${s.notes}`);
    }
  }
  lines.push('');
  lines.push('BUDGET');
  lines.push('------');
  const totalPlanned = plan.budget.reduce((sum, b) => sum + b.amount, 0);
  for (const b of plan.budget) {
    lines.push(`  ${b.category}: ${formatMoney(b.amount, input.currency)} — ${b.reason}`);
  }
  lines.push(`  Total Planned: ${formatMoney(totalPlanned, input.currency)} (Cap: ${formatMoney(input.totalBudget, input.currency)})`);
  lines.push('');
  lines.push('CHECKLIST');
  lines.push('---------');
  for (const phase of phases) {
    const tasks = plan.checklist.filter((c) => c.phaseId === phase.id);
    if (tasks.length === 0) continue;
    lines.push(`[${phase.name}]`);
    for (const t of tasks) {
      const mark = checkedIds.has(t.id) ? '[DONE]' : '[ ]';
      lines.push(`  ${mark} (${t.priority}) ${t.task}`);
    }
  }
  return lines.join('\n');
}

export function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
