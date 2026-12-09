import { RefreshCw } from 'lucide-react';
import type { AgentId } from '../../shared/types.ts';
import { AgentBadge } from './AgentMeta.tsx';

interface PreRunGuideProps {
  isRunning?: boolean;
  activeAgent?: AgentId | null;
}

export function PreRunGuide({ isRunning = false, activeAgent = null }: PreRunGuideProps) {
  return (
    <section className="panel" aria-labelledby="how-eventora-works">
      <div className="guide-hero">
        <span className="guide-kicker">Three-Agent Planning Studio</span>
        <h2 id="how-eventora-works" className="guide-title">
          {isRunning ? 'Your team is drafting the plan…' : 'How your three-agent team plans'}
        </h2>
        <p className="guide-sub">
          {isRunning
            ? 'Watch the War Room on the left as each agent builds and audits your event.'
            : 'Every plan goes through structure, drafting, and strict math checks before it lands here.'}
        </p>
      </div>

      <div className="loop-cards">
        <div className={`loop-card ${isRunning && activeAgent === 'mastermind' ? 'is-active' : ''}`}>
          <div className="loop-card-top">
            <AgentBadge agent="mastermind" />
            <span className="step-num tabular">01</span>
          </div>
          <h3>Sets the rules</h3>
          <p>Splits the day into 4–6 phases and locks your budget cap and buffers.</p>
        </div>

        <div className={`loop-card ${isRunning && activeAgent === 'workhorse' ? 'is-active' : ''}`}>
          <div className="loop-card-top">
            <AgentBadge agent="workhorse" />
            <span className="step-num tabular">02</span>
          </div>
          <h3>Builds the draft</h3>
          <p>Fills out the 24-hour timeline, 5-part budget split, and action checklist.</p>
        </div>

        <div className={`loop-card ${isRunning && activeAgent === 'advocate' ? 'is-active' : ''}`}>
          <div className="loop-card-top">
            <AgentBadge agent="advocate" />
            <span className="step-num tabular">03</span>
          </div>
          <h3>Checks the math</h3>
          <p>Catches overspending, overlaps, and missing essentials. Sends fixes back.</p>
        </div>
      </div>

      <div className="diagram-wrap">
        <svg
          viewBox="0 0 680 175"
          width="100%"
          style={{ height: 'auto', display: 'block' }}
          role="img"
          aria-label="Diagram showing Mastermind feeding Workhorse, Workhorse sending drafts to Devil's Advocate, and Devil's Advocate looping fixes back up to 3 rounds"
        >
          <rect
            x="16"
            y="24"
            width="175"
            height="64"
            rx="10"
            fill="var(--mm-bg)"
            stroke="var(--mm-fg)"
            strokeWidth="1.5"
          />
          <text x="103" y="51" textAnchor="middle" fill="var(--mm-fg)" fontSize="13" fontWeight="700">
            1. Mastermind
          </text>
          <text x="103" y="71" textAnchor="middle" fill="var(--text-secondary)" fontSize="11.5">
            Phases &amp; guardrails
          </text>

          <line x1="191" y1="56" x2="245" y2="56" stroke="var(--border-strong)" strokeWidth="1.8" />
          <polygon points="245,51 255,56 245,61" fill="var(--border-strong)" />

          <rect
            x="255"
            y="24"
            width="175"
            height="64"
            rx="10"
            fill="var(--wh-bg)"
            stroke="var(--wh-fg)"
            strokeWidth="1.5"
          />
          <text x="342" y="51" textAnchor="middle" fill="var(--wh-fg)" fontSize="13" fontWeight="700">
            2. Workhorse
          </text>
          <text x="342" y="71" textAnchor="middle" fill="var(--text-secondary)" fontSize="11.5">
            Schedule, budget &amp; tasks
          </text>

          <line x1="430" y1="56" x2="484" y2="56" stroke="var(--border-strong)" strokeWidth="1.8" />
          <polygon points="484,51 494,56 484,61" fill="var(--border-strong)" />

          <rect
            x="494"
            y="24"
            width="175"
            height="64"
            rx="10"
            fill="var(--da-bg)"
            stroke="var(--da-fg)"
            strokeWidth="1.5"
          />
          <text x="581" y="51" textAnchor="middle" fill="var(--da-fg)" fontSize="13" fontWeight="700">
            3. Devil&apos;s Advocate
          </text>
          <text x="581" y="71" textAnchor="middle" fill="var(--text-secondary)" fontSize="11.5">
            Exact math + realism
          </text>

          <path
            d="M 581 88 L 581 134 Q 581 144 571 144 L 352 144 Q 342 144 342 134 L 342 98"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.6"
            strokeDasharray="5 4"
          />
          <polygon points="337,98 342,88 347,98" fill="var(--accent)" />

          <rect
            x="388"
            y="130"
            width="148"
            height="26"
            rx="13"
            fill="var(--bg-surface)"
            stroke="var(--accent)"
            strokeWidth="1"
          />
          <text x="462" y="147" textAnchor="middle" fill="var(--accent)" fontSize="11" fontWeight="600">
            Needs fixes (max 3 rounds)
          </text>
        </svg>

        <p className="diagram-caption">
          <RefreshCw size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
          Pick a preset on the left and tap <strong>Plan my event</strong> to start the live studio.
        </p>
      </div>
    </section>
  );
}
