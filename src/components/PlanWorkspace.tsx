import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Copy,
  Download,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { formatDuration, formatMoney } from '../../shared/format.ts';
import type {
  BudgetCategory,
  ChecklistPriority,
  EventInput,
  FinalStatus,
  Phase,
  WorkhorsePlan,
} from '../../shared/types.ts';
import {
  buildMarkdownExport,
  buildTextExport,
  triggerDownload,
} from '../utils/exportPlan.ts';

type TabId = 'schedule' | 'budget' | 'checklist';

interface PlanWorkspaceProps {
  input: EventInput;
  phases: Phase[];
  plan: WorkhorsePlan;
  finalStatus: FinalStatus | null;
  isRunning: boolean;
  checkedIds: Set<string>;
  onToggleTask: (taskId: string) => void;
}

const SEGMENT_COLORS: Record<BudgetCategory, string> = {
  'Venue & Decor': 'var(--seg-venue)',
  'Food & Drinks': 'var(--seg-food)',
  Equipment: 'var(--seg-equip)',
  'Marketing & Extras': 'var(--seg-mkt)',
  Contingency: 'var(--seg-cont)',
};

export function PlanWorkspace({
  input,
  phases,
  plan,
  finalStatus,
  isRunning,
  checkedIds,
  onToggleTask,
}: PlanWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<TabId>('schedule');
  const [priorityFilter, setPriorityFilter] = useState<'All' | ChecklistPriority>('All');
  const [copied, setCopied] = useState(false);
  const [hoveredCat, setHoveredCat] = useState<BudgetCategory | null>(null);

  const plannedTotal = plan.budget.reduce((sum, item) => sum + item.amount, 0);
  const diff = input.totalBudget - plannedTotal;
  const isOver = diff < 0;
  const costPerGuest = Math.round(plannedTotal / Math.max(1, input.guests));

  const totalTasks = plan.checklist.length;
  const doneTasks = plan.checklist.filter((t) => checkedIds.has(t.id)).length;
  const progressPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  async function handleCopyMarkdown() {
    const md = buildMarkdownExport(input, phases, plan, checkedIds);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const area = document.createElement('textarea');
      area.value = md;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  }

  function handleDownloadMd() {
    const slug = input.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const md = buildMarkdownExport(input, phases, plan, checkedIds);
    triggerDownload(`eventora-${slug}.md`, md, 'text/markdown;charset=utf-8');
  }

  function handleDownloadTxt() {
    const slug = input.eventType.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const txt = buildTextExport(input, phases, plan, checkedIds);
    triggerDownload(`eventora-${slug}.txt`, txt, 'text/plain;charset=utf-8');
  }

  const tabs: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'schedule', label: 'Schedule', icon: <Calendar size={15} aria-hidden="true" /> },
    { id: 'budget', label: 'Budget', icon: <Wallet size={15} aria-hidden="true" /> },
    { id: 'checklist', label: 'Checklist', icon: <CheckSquare size={15} aria-hidden="true" /> },
  ];

  const knownPhaseIds = new Set(phases.map((p) => p.id));
  const orphanSlots = plan.schedule.filter((s) => !knownPhaseIds.has(s.phaseId));
  const orphanTasks = plan.checklist.filter((c) => !knownPhaseIds.has(c.phaseId));

  return (
    <>
      <section className="panel" aria-label="Final event plan">
        {/* Eye-catching Editorial Plan Overview */}
        <div className="plan-overview">
          <div className="plan-overview-top">
            <div>
              <h2 className="plan-overview-title">{input.eventType}</h2>
              <div className="plan-overview-meta tabular">
                {input.eventDate} · {input.guests} guests · {formatMoney(input.totalBudget, input.currency)} cap
              </div>
            </div>

            {isRunning ? (
              <span className="verdict-pill is-running">
                <Clock size={14} aria-hidden="true" />
                <span>Auditing draft…</span>
              </span>
            ) : finalStatus === 'Passed all checks' ? (
              <span className="verdict-pill is-pass">
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>Passed all checks</span>
              </span>
            ) : finalStatus === 'Completed with advisories' ? (
              <span className="verdict-pill is-warn">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>Completed with advisories</span>
              </span>
            ) : null}
          </div>

          <div className="quick-stats tabular">
            <div className="quick-stat">
              <div className="quick-stat-label">Phases</div>
              <div className="quick-stat-val">{phases.length}</div>
            </div>
            <div className="quick-stat">
              <div className="quick-stat-label">Time slots</div>
              <div className="quick-stat-val">{plan.schedule.length}</div>
            </div>
            <div className="quick-stat">
              <div className="quick-stat-label">Cost / guest</div>
              <div className="quick-stat-val">{formatMoney(costPerGuest, input.currency)}</div>
            </div>
            <div className="quick-stat">
              <div className="quick-stat-label">Tasks</div>
              <div className="quick-stat-val">
                {doneTasks} / {totalTasks}
              </div>
            </div>
          </div>
        </div>

        <div className="workspace-header">
          <div className="tabs-desktop" role="tablist" aria-label="Plan sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={activeTab === tab.id}
                aria-controls={`panel-${tab.id}`}
                className="tab-btn"
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="export-bar">
            <button type="button" className="export-btn" onClick={handleCopyMarkdown}>
              {copied ? (
                <>
                  <Check size={15} color="var(--pass)" aria-hidden="true" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy size={15} aria-hidden="true" />
                  <span>Copy as Markdown</span>
                </>
              )}
            </button>
            <button type="button" className="export-btn" onClick={handleDownloadMd}>
              <Download size={15} aria-hidden="true" />
              <span>Download .md</span>
            </button>
            <button type="button" className="export-btn" onClick={handleDownloadTxt}>
              <Download size={15} aria-hidden="true" />
              <span>Download .txt</span>
            </button>
          </div>
        </div>

        {/* SCHEDULE TAB */}
        {activeTab === 'schedule' && (
          <div role="tabpanel" id="panel-schedule" aria-labelledby="tab-schedule">
            {phases.map((phase) => {
              const slots = plan.schedule.filter((s) => s.phaseId === phase.id);
              if (slots.length === 0) return null;
              return (
                <div key={phase.id} className="phase-block">
                  <div className="phase-label">
                    <h3>{phase.name}</h3>
                    <span>{phase.summary}</span>
                  </div>
                  <div className="timeline-list">
                    {slots.map((slot) => (
                      <div key={slot.id} className="slot-card">
                        <div className="slot-top">
                          <span className="slot-time tabular">
                            {slot.startTime}–{slot.endTime}
                          </span>
                          <span className="duration-pill tabular">
                            {formatDuration(slot.startTime, slot.endTime)}
                          </span>
                        </div>
                        <h4 className="slot-title">{slot.title}</h4>
                        <p className="slot-desc">{slot.description}</p>
                        {slot.notes && <p className="slot-note">Note: {slot.notes}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {orphanSlots.length > 0 && (
              <div className="phase-block">
                <div className="phase-label">
                  <h3>Additional Slots</h3>
                </div>
                <div className="timeline-list">
                  {orphanSlots.map((slot) => (
                    <div key={slot.id} className="slot-card">
                      <div className="slot-top">
                        <span className="slot-time tabular">
                          {slot.startTime}–{slot.endTime}
                        </span>
                        <span className="duration-pill tabular">
                          {formatDuration(slot.startTime, slot.endTime)}
                        </span>
                      </div>
                      <h4 className="slot-title">{slot.title}</h4>
                      <p className="slot-desc">{slot.description}</p>
                      {slot.notes && <p className="slot-note">Note: {slot.notes}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* BUDGET TAB */}
        {activeTab === 'budget' && (
          <div role="tabpanel" id="panel-budget" aria-labelledby="tab-budget">
            <div className="budget-metrics">
              <div className="metric-box">
                <div className="metric-label">Planned vs. Cap</div>
                <div className="metric-value tabular">
                  {formatMoney(plannedTotal, input.currency)} /{' '}
                  {formatMoney(input.totalBudget, input.currency)}
                </div>
              </div>

              <div className="metric-box">
                <div className="metric-label">{isOver ? 'Overrun' : 'Remaining'}</div>
                <div
                  className="metric-value tabular"
                  style={{ color: isOver ? 'var(--fail)' : 'var(--pass)' }}
                >
                  {isOver ? (
                    <AlertTriangle size={18} aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={18} aria-hidden="true" />
                  )}
                  <span>
                    {formatMoney(Math.abs(diff), input.currency)}{' '}
                    {isOver ? 'over budget' : 'left'}
                  </span>
                </div>
              </div>

              <div className="metric-box">
                <div className="metric-label">Cost per guest</div>
                <div className="metric-value tabular">
                  {formatMoney(costPerGuest, input.currency)}
                </div>
              </div>
            </div>

            <div className="stacked-bar-wrap">
              <div
                className="stacked-bar"
                role="img"
                aria-label="Proportional budget allocation bar"
              >
                {plan.budget.map((item) => {
                  const pct = plannedTotal > 0 ? (item.amount / plannedTotal) * 100 : 0;
                  return (
                    <div
                      key={item.category}
                      className="stacked-seg"
                      tabIndex={0}
                      title={`${item.category}: ${formatMoney(item.amount, input.currency)} (${Math.round(pct)}%)`}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: SEGMENT_COLORS[item.category],
                        opacity: hoveredCat && hoveredCat !== item.category ? 0.45 : 1,
                      }}
                      onMouseEnter={() => setHoveredCat(item.category)}
                      onMouseLeave={() => setHoveredCat(null)}
                      onFocus={() => setHoveredCat(item.category)}
                      onBlur={() => setHoveredCat(null)}
                    />
                  );
                })}
              </div>

              <div className="stacked-legend">
                {plan.budget.map((item) => {
                  const pct = plannedTotal > 0 ? Math.round((item.amount / plannedTotal) * 100) : 0;
                  return (
                    <span key={item.category} className="legend-item tabular">
                      <span
                        className="legend-swatch"
                        style={{ backgroundColor: SEGMENT_COLORS[item.category] }}
                      />
                      <span>
                        {item.category} ({pct}%)
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>

            <table className="budget-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Why it&apos;s needed</th>
                  <th className="num">Share</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {plan.budget.map((item) => {
                  const pct = plannedTotal > 0 ? Math.round((item.amount / plannedTotal) * 100) : 0;
                  return (
                    <tr key={item.category}>
                      <td>
                        <span className="legend-item" style={{ fontWeight: 600 }}>
                          <span
                            className="legend-swatch"
                            style={{ backgroundColor: SEGMENT_COLORS[item.category] }}
                          />
                          {item.category}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{item.reason}</td>
                      <td className="num tabular">{pct}%</td>
                      <td className="num tabular" style={{ fontWeight: 700 }}>
                        {formatMoney(item.amount, input.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="budget-cards-mobile">
              {plan.budget.map((item) => {
                const pct = plannedTotal > 0 ? Math.round((item.amount / plannedTotal) * 100) : 0;
                return (
                  <div key={item.category} className="slot-card">
                    <div className="slot-top">
                      <span className="legend-item" style={{ fontWeight: 700 }}>
                        <span
                          className="legend-swatch"
                          style={{ backgroundColor: SEGMENT_COLORS[item.category] }}
                        />
                        {item.category}
                      </span>
                      <span className="tabular" style={{ fontWeight: 700 }}>
                        {formatMoney(item.amount, input.currency)} ({pct}%)
                      </span>
                    </div>
                    <p className="slot-desc" style={{ marginTop: 6 }}>
                      {item.reason}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CHECKLIST TAB */}
        {activeTab === 'checklist' && (
          <div role="tabpanel" id="panel-checklist" aria-labelledby="tab-checklist">
            <div className="checklist-toolbar">
              <strong className="tabular">
                {doneTasks} of {totalTasks} done
              </strong>

              <div className="filter-pills" role="group" aria-label="Filter tasks by priority">
                {(['All', 'High', 'Medium', 'Low'] as const).map((prio) => (
                  <button
                    key={prio}
                    type="button"
                    className="filter-pill"
                    aria-pressed={priorityFilter === prio}
                    onClick={() => setPriorityFilter(prio)}
                  >
                    {prio}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Checklist completion"
            >
              <div className="progress-fill" style={{ width: `${progressPct}%` }} />
            </div>

            {phases.map((phase) => {
              const tasks = plan.checklist.filter(
                (t) =>
                  t.phaseId === phase.id &&
                  (priorityFilter === 'All' || t.priority === priorityFilter)
              );
              if (tasks.length === 0) return null;
              return (
                <div key={phase.id} className="phase-block">
                  <div className="phase-label">
                    <h3>{phase.name}</h3>
                  </div>
                  {tasks.map((task) => {
                    const checked = checkedIds.has(task.id);
                    return (
                      <label key={task.id} className="task-row">
                        <span className="task-check-wrap">
                          <input
                            type="checkbox"
                            className="task-checkbox"
                            checked={checked}
                            onChange={() => onToggleTask(task.id)}
                          />
                          <span className={`task-text ${checked ? 'is-done' : ''}`}>
                            {task.task}
                          </span>
                        </span>
                        <span className={`prio-pill prio-${task.priority}`}>
                          {task.priority}
                        </span>
                      </label>
                    );
                  })}
                </div>
              );
            })}

            {orphanTasks.filter((t) => priorityFilter === 'All' || t.priority === priorityFilter).length > 0 && (
              <div className="phase-block">
                <div className="phase-label">
                  <h3>General Tasks</h3>
                </div>
                {orphanTasks
                  .filter((t) => priorityFilter === 'All' || t.priority === priorityFilter)
                  .map((task) => {
                    const checked = checkedIds.has(task.id);
                    return (
                      <label key={task.id} className="task-row">
                        <span className="task-check-wrap">
                          <input
                            type="checkbox"
                            className="task-checkbox"
                            checked={checked}
                            onChange={() => onToggleTask(task.id)}
                          />
                          <span className={`task-text ${checked ? 'is-done' : ''}`}>
                            {task.task}
                          </span>
                        </span>
                        <span className={`prio-pill prio-${task.priority}`}>
                          {task.priority}
                        </span>
                      </label>
                    );
                  })}
              </div>
            )}
          </div>
        )}
      </section>

      <nav className="mobile-bottom-tabs" aria-label="Plan sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="mobile-tab-btn"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
