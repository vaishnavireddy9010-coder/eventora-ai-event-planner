import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import { formatMoney } from '../../shared/format.ts';
import type {
  CheckItem,
  Currency,
  FinalStatus,
  WarRoomCard,
} from '../../shared/types.ts';
import { AgentBadge } from './AgentMeta.tsx';

interface WarRoomFeedProps {
  cards: WarRoomCard[];
  currency: Currency;
  isRunning: boolean;
  activeMessage: string;
  finalStatus: FinalStatus | null;
  leftovers: string[];
  errorMessage: string | null;
  cancelled: boolean;
  onRetry: () => void;
}

function AuditRow({ check }: { check: CheckItem }) {
  const icon =
    check.status === 'pass' ? (
      <CheckCircle2 size={13} aria-hidden="true" />
    ) : check.status === 'warn' ? (
      <AlertTriangle size={13} aria-hidden="true" />
    ) : (
      <XCircle size={13} aria-hidden="true" />
    );

  const tag =
    check.status === 'pass' ? 'PASS' : check.status === 'warn' ? 'WARN' : 'FAIL';

  return (
    <div className={`audit-row is-${check.status}`} title={check.detail}>
      <span style={{ marginTop: 1, flexShrink: 0 }}>{icon}</span>
      <span className="audit-tag">{tag}</span>
      <span>{check.label}</span>
    </div>
  );
}

function WarRoomCardItem({
  card,
  currency,
}: {
  card: WarRoomCard;
  currency: Currency;
}) {
  const [expanded, setExpanded] = useState(false);
  const seconds = (card.durationMs / 1000).toFixed(1);

  return (
    <article className="agent-card">
      <div className="agent-card-top">
        <AgentBadge agent={card.agent} />
        <div className="card-meta tabular">
          <span>Round {card.round}</span>
          <span aria-hidden="true">·</span>
          <span>
            <Clock size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} aria-hidden="true" />
            {seconds}s
          </span>
        </div>
      </div>

      <p className="card-summary">{card.summary}</p>

      {card.changes && card.changes.length > 0 && (
        <div className="changes-box">
          <p className="changes-title">What changed</p>
          <ul className="issue-list" style={{ marginTop: 0 }}>
            {card.changes.map((chg, idx) => (
              <li key={idx}>{chg}</li>
            ))}
          </ul>
        </div>
      )}

      {card.checks && card.checks.length > 0 && (
        <div className="audit-rows">
          {card.checks.map((chk) => (
            <AuditRow key={chk.id} check={chk} />
          ))}
        </div>
      )}

      {card.issues && card.issues.length > 0 && (
        <ul className="issue-list">
          {card.issues.map((issue, idx) => (
            <li key={idx}>{issue}</li>
          ))}
        </ul>
      )}

      <button
        type="button"
        className="details-btn"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        {expanded ? (
          <>
            <ChevronUp size={14} aria-hidden="true" />
            <span>Hide details</span>
          </>
        ) : (
          <>
            <ChevronDown size={14} aria-hidden="true" />
            <span>Details</span>
          </>
        )}
      </button>

      {expanded && (
        <div className="details-body">
          {card.details.phases && (
            <div>
              <strong>Phases:</strong>{' '}
              {card.details.phases.map((p) => p.name).join(' → ')}
            </div>
          )}
          {card.details.rules && (
            <>
              <div>
                <strong>Food target / guest:</strong>{' '}
                <span className="tabular">
                  {formatMoney(card.details.rules.foodCostPerGuestRange.min, currency)}–
                  {formatMoney(card.details.rules.foodCostPerGuestRange.max, currency)}
                </span>
              </div>
              <div>
                <strong>Essentials:</strong>{' '}
                {card.details.rules.mustHaveEssentials.join(' · ')}
              </div>
            </>
          )}
          {card.details.notes &&
            card.details.notes.map((n, i) => <div key={i}>{n}</div>)}
        </div>
      )}
    </article>
  );
}

export function WarRoomFeed({
  cards,
  currency,
  isRunning,
  activeMessage,
  finalStatus,
  leftovers,
  errorMessage,
  cancelled,
  onRetry,
}: WarRoomFeedProps) {
  if (cards.length === 0 && !isRunning && !errorMessage && !cancelled) {
    return null;
  }

  return (
    <section className="panel" aria-labelledby="war-room-heading" aria-live="polite">
      <div className="panel-head">
        <div>
          <h2 id="war-room-heading" className="panel-title">
            War Room
          </h2>
          <p className="panel-sub">
            {isRunning
              ? activeMessage
              : cancelled
                ? 'Run stopped. Adjust details or run again.'
                : 'Step-by-step log of drafts and audits.'}
          </p>
        </div>
      </div>

      {errorMessage && (
        <div className="error-banner" role="alert" style={{ marginBottom: 14 }}>
          <span>{errorMessage}</span>
          <button type="button" className="btn-secondary" onClick={onRetry}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {cancelled && !isRunning && (
        <div
          className="error-banner"
          style={{ marginBottom: 14, borderColor: 'var(--warn)', background: 'var(--warn-soft)' }}
        >
          <span>Planning run was cancelled before finishing.</span>
          <button type="button" className="btn-secondary" onClick={onRetry}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="warroom-list">
        {cards.map((card, idx) => {
          const prevRound = idx > 0 ? cards[idx - 1].round : null;
          const showDivider = prevRound === null || card.round !== prevRound;
          return (
            <Fragment key={card.id}>
              {showDivider && (
                <div className="round-divider tabular">Round {card.round}</div>
              )}
              <WarRoomCardItem card={card} currency={currency} />
            </Fragment>
          );
        })}
      </div>

      {finalStatus && (
        <div
          className={`final-banner ${finalStatus === 'Passed all checks' ? 'is-pass' : 'is-warn'}`}
          style={{ marginTop: 16 }}
        >
          <div className="final-banner-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              {finalStatus === 'Passed all checks' ? (
                <CheckCircle2 size={18} color="var(--pass)" aria-hidden="true" />
              ) : (
                <AlertTriangle size={18} color="var(--warn)" aria-hidden="true" />
              )}
              <span>{finalStatus}</span>
            </span>
          </div>

          {leftovers.length > 0 && (
            <ul className="issue-list" style={{ marginTop: 0 }}>
              {leftovers.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
