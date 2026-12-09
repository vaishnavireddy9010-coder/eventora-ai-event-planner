import type { EventInput } from '../../shared/types.ts';

export interface EventPreset {
  id: string;
  label: string;
  meta: string;
  build: () => EventInput;
}

function futureDate(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayDateString(): string {
  return futureDate(0);
}

export const EVENT_TYPES = [
  'Workshop',
  'College Fest',
  'Birthday Party',
  'Hackathon',
  'Networking Mixer',
  'Community Meetup',
  'Other',
];

export const PRESETS: EventPreset[] = [
  {
    id: 'tight-workshop',
    label: 'Tight-budget workshop',
    meta: '40 guests · ₹12,000',
    build: () => ({
      eventType: 'Workshop',
      eventDate: futureDate(14),
      totalBudget: 12000,
      currency: 'INR',
      guests: 40,
      notes: 'Hands-on student design sprint; keep snacks simple and protect 15m buffers.',
    }),
  },
  {
    id: 'packed-fest',
    label: 'Packed college fest',
    meta: '250 guests · $2,500',
    build: () => ({
      eventType: 'College Fest',
      eventDate: futureDate(30),
      totalBudget: 2500,
      currency: 'USD',
      guests: 250,
      notes: 'Outdoor campus lawn stage with student bands, food stalls, and sound curfew at 20:00.',
    }),
  },
  {
    id: 'small-birthday',
    label: 'Small birthday party',
    meta: '20 guests · £400',
    build: () => ({
      eventType: 'Birthday Party',
      eventDate: futureDate(10),
      totalBudget: 400,
      currency: 'GBP',
      guests: 20,
      notes: 'Evening garden patio dinner, fairy lights, board games, and birthday cake.',
    }),
  },
];
