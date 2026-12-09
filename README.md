# Eventora — AI Event Planner

Eventora plans an event using three cooperating AI agents that check each other's work. Built for PromptWars x Syntax Squad.

## How it works
1. **Mastermind** turns the event type, date, budget and guest count into a blueprint: phases, spending limit, buffer times and must-haves.
2. **Workhorse** drafts the schedule, budget split and checklist from that blueprint.
3. **Devil's Advocate** audits the draft with code checks (budget total, overlapping slots, buffers, empty sections) plus an AI realism review, then sends issues back for fixes.

The loop repeats up to a fixed number of rounds. The final plan is marked as passed or completed with advisories.

## Tech stack
React 19 + Vite (frontend), Express + TypeScript (API server), lucide-react icons. The API key stays on the server.

## Getting started
Requires Node.js 20+.

```bash
git clone https://github.com/YOUR_USERNAME/eventora-ai-event-planner.git
cd eventora-ai-event-planner
npm install
cp .env.example .env     # optional: add GEMINI_API_KEY or OPENAI_API_KEY
npm run dev              # web on http://localhost:5173, API on http://localhost:3001
```

With no API key, the built-in Studio Engine is used, so every preset still works.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and the web app together |
| `npm run build` | Builds the frontend into `dist/` |
| `npm start` | Runs the API server |
| `npm test` | Runs the verifier tests |
| `npm run typecheck` | Checks TypeScript types |

## Deployment note
The app has two parts: a static frontend and an Express API. The API must run somewhere too (for example Google Cloud Run, Render or Railway). Hosting only the built frontend will leave the buttons without a backend.
