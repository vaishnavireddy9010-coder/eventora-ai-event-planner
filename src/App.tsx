import { Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AgentId,
  EventInput,
  FinalStatus,
  Phase,
  StreamEvent,
  WarRoomCard,
  WorkhorsePlan,
} from '../shared/types.ts';
import { AGENT_INFO } from './components/AgentMeta.tsx';
import { EventForm } from './components/EventForm.tsx';
import { PlanWorkspace } from './components/PlanWorkspace.tsx';
import { PreRunGuide } from './components/PreRunGuide.tsx';
import { WarRoomFeed } from './components/WarRoomFeed.tsx';

function getChecklistStorageKey(input: EventInput): string {
  return `eventora-checks:${input.eventType}:${input.eventDate}:${input.totalBudget}:${input.guests}`;
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('eventora-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [isRunning, setIsRunning] = useState(false);
  const [round, setRound] = useState(0);
  const [maxRounds, setMaxRounds] = useState(3);
  const [activeAgent, setActiveAgent] = useState<AgentId | null>(null);
  const [statusMessage, setStatusMessage] = useState('Ready when you are.');

  const [lastInput, setLastInput] = useState<EventInput | null>(null);
  const [cards, setCards] = useState<WarRoomCard[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [plan, setPlan] = useState<WorkhorsePlan | null>(null);
  const [finalStatus, setFinalStatus] = useState<FinalStatus | null>(null);
  const [leftovers, setLeftovers] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('eventora-theme', theme);
  }, [theme]);

  function loadChecklistProgress(input: EventInput): Set<string> {
    try {
      const raw = localStorage.getItem(getChecklistStorageKey(input));
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  }

  function handleToggleTask(taskId: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      if (lastInput) {
        localStorage.setItem(getChecklistStorageKey(lastInput), JSON.stringify([...next]));
      }
      return next;
    });
  }

  async function startPlan(input: EventInput) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLastInput(input);
    setCards([]);
    setPhases([]);
    setPlan(null);
    setFinalStatus(null);
    setLeftovers([]);
    setErrorMessage(null);
    setCancelled(false);
    setCheckedIds(loadChecklistProgress(input));
    setIsRunning(true);
    setRound(1);
    setMaxRounds(3);
    setActiveAgent('mastermind');
    setStatusMessage('Starting planning session…');

    try {
      const response = await fetch('/api/plan/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        let friendly = 'Could not start the planner. Tap Retry to try again.';
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload?.error) friendly = payload.error;
        } catch {
          // ignore parse failure
        }
        setErrorMessage(friendly);
        setIsRunning(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const line = frame
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!line) continue;
          const jsonText = line.slice(6).trim();
          if (!jsonText) continue;
          const event = JSON.parse(jsonText) as StreamEvent;

          if (event.type === 'status') {
            setRound(event.round);
            setMaxRounds(event.maxRounds);
            setActiveAgent(event.activeAgent);
            setStatusMessage(event.message);
          } else if (event.type === 'card') {
            setCards((prev) => [...prev, event.card]);
          } else if (event.type === 'plan') {
            setPhases(event.phases);
            setPlan(event.plan);
          } else if (event.type === 'complete') {
            setFinalStatus(event.finalStatus);
            setLeftovers(event.leftovers);
            setActiveAgent(null);
            setStatusMessage(
              event.finalStatus === 'Passed all checks'
                ? `Done in ${event.roundsUsed} round${event.roundsUsed === 1 ? '' : 's'} — passed all checks.`
                : `Done in ${event.roundsUsed} round${event.roundsUsed === 1 ? '' : 's'} — completed with advisories.`
            );
          } else if (event.type === 'error') {
            setErrorMessage(event.message);
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setCancelled(true);
        setStatusMessage('Run cancelled.');
      } else {
        setErrorMessage('Connection dropped while planning. Tap Retry to run again.');
      }
    } finally {
      setIsRunning(false);
      setActiveAgent(null);
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
  }

  function handleRetry() {
    if (lastInput) {
      void startPlan(lastInput);
    }
  }

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-emblem" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="3" width="16" height="18" rx="2" />
                <line x1="8" y1="8" x2="16" y2="8" />
                <line x1="8" y1="12.5" x2="13" y2="12.5" />
                <circle cx="15.5" cy="15.5" r="2" />
              </svg>
            </span>
            <div className="brand-text">
              <h1 className="brand-mark">Eventora</h1>
              <span className="brand-tagline">Your Events, Perfectly Planned.</span>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="theme-toggle"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? (
                <>
                  <Sun size={16} aria-hidden="true" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon size={16} aria-hidden="true" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {(isRunning || round > 0) && (
        <div className="status-strip" role="status" aria-live="polite">
          <div className="status-strip-inner">
            <div className="status-left">
              {round > 0 && (
                <span className="round-pill tabular">
                  {isRunning && <span className="pulse-dot" aria-hidden="true" />}
                  <span>
                    Round {round} of {maxRounds}
                  </span>
                </span>
              )}
              {activeAgent && <strong>{AGENT_INFO[activeAgent].name} working</strong>}
              <span style={{ color: 'var(--text-secondary)' }}>{statusMessage}</span>
            </div>
          </div>
        </div>
      )}

      <main className="app-shell">
        <div className="left-col">
          <EventForm
            isRunning={isRunning}
            hasResults={Boolean(plan || cards.length > 0)}
            onSubmit={startPlan}
            onCancel={handleCancel}
          />
          <WarRoomFeed
            cards={cards}
            currency={lastInput?.currency ?? 'INR'}
            isRunning={isRunning}
            activeMessage={statusMessage}
            finalStatus={finalStatus}
            leftovers={leftovers}
            errorMessage={errorMessage}
            cancelled={cancelled}
            onRetry={handleRetry}
          />
        </div>

        <div className="right-col">
          {plan && lastInput ? (
            <PlanWorkspace
              input={lastInput}
              phases={phases}
              plan={plan}
              finalStatus={finalStatus}
              isRunning={isRunning}
              checkedIds={checkedIds}
              onToggleTask={handleToggleTask}
            />
          ) : (
            <PreRunGuide isRunning={isRunning} activeAgent={activeAgent} />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
