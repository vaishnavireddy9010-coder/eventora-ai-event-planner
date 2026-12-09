import { Compass, Hammer, Scale } from 'lucide-react';
import type { AgentId } from '../../shared/types.ts';

export const AGENT_INFO: Record<
  AgentId,
  { name: string; role: string; className: string }
> = {
  mastermind: {
    name: 'Mastermind',
    role: 'Sets phases & rules',
    className: 'agent-mastermind',
  },
  workhorse: {
    name: 'Workhorse',
    role: 'Drafts & fixes plan',
    className: 'agent-workhorse',
  },
  advocate: {
    name: "Devil's Advocate",
    role: 'Math & realism audit',
    className: 'agent-advocate',
  },
};

export function AgentIcon({ agent, size = 15 }: { agent: AgentId; size?: number }) {
  if (agent === 'mastermind') return <Compass size={size} strokeWidth={2} aria-hidden="true" />;
  if (agent === 'workhorse') return <Hammer size={size} strokeWidth={2} aria-hidden="true" />;
  return <Scale size={size} strokeWidth={2} aria-hidden="true" />;
}

export function AgentBadge({ agent }: { agent: AgentId }) {
  const info = AGENT_INFO[agent];
  return (
    <span className={`agent-badge ${info.className}`}>
      <AgentIcon agent={agent} size={14} />
      <span>{info.name}</span>
    </span>
  );
}
