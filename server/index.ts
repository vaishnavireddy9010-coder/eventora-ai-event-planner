import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { Currency, EventInput, StreamEvent } from '../shared/types.ts';
import { hasLiveProvider } from './llm.ts';
import { runPlanningPipeline } from './orchestrator.ts';

const app = express();
app.use(cors());
app.use(express.json());

const VALID_CURRENCIES = new Set<Currency>(['INR', 'USD', 'EUR', 'GBP']);

function validateInput(body: unknown): { ok: true; data: EventInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Please fill out the event details first.' };
  }
  const b = body as Record<string, unknown>;
  const eventType = typeof b.eventType === 'string' ? b.eventType.trim() : '';
  const eventDate = typeof b.eventDate === 'string' ? b.eventDate.trim() : '';
  const totalBudget = Number(b.totalBudget);
  const guests = Number(b.guests);
  const currency = VALID_CURRENCIES.has(b.currency as Currency)
    ? (b.currency as Currency)
    : 'USD';
  const notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 600) : '';

  if (!eventType) return { ok: false, error: 'Please choose an event type.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return { ok: false, error: 'Please pick a valid event date.' };
  }
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (eventDate < todayStr) {
    return { ok: false, error: 'Event date cannot be in the past.' };
  }
  if (!Number.isFinite(totalBudget) || totalBudget <= 0) {
    return { ok: false, error: 'Total budget must be a positive number.' };
  }
  if (!Number.isFinite(guests) || guests <= 0) {
    return { ok: false, error: 'Number of guests must be at least 1.' };
  }

  return {
    ok: true,
    data: {
      eventType,
      eventDate,
      totalBudget: Math.round(totalBudget),
      currency,
      guests: Math.round(guests),
      notes,
    },
  };
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: hasLiveProvider() ? 'live' : 'studio',
  });
});

app.post('/api/plan/stream', async (req, res) => {
  const validated = validateInput(req.body);
  if (!validated.ok) {
    res.status(400).json({ error: validated.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  const emit = (event: StreamEvent) => {
    if (res.writableEnded || controller.signal.aborted) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    await runPlanningPipeline(validated.data, emit, controller.signal);
  } catch (err) {
    if (!controller.signal.aborted) {
      const isTimeout =
        err instanceof Error &&
        (err.name === 'TimeoutError' || err.message.includes('timeout'));
      emit({
        type: 'error',
        message: isTimeout
          ? 'One of the agents took longer than 60 seconds. Tap Retry to try again.'
          : 'We hit a snag while building your plan. Tap Retry to run the team again.',
      });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Serve built frontend in production if dist exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => {
  console.log(`Eventora server running on http://localhost:${port}`);
});
