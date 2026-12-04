# Incantly

A voice-driven live blackboard for maths and science. A teacher speaks, and the figure is drawn and changed in real time: points, lines, curves, sliders, motion, particles and sound, all driven by a small formula language and the engine behind it.

Built with Kiro.

## What it can do

A lesson, spoken and drawn on the board at the same time — a plan, a figure, and the teacher's questions:

<img src="handoff/lesson/screens/live-lesson-turn1.png" alt="A live lesson: a spoken plan, a vector figure, and the teacher's questions in the Talk panel" width="760">

Ask in words and the figure is built: a circle, a point on it, and its tangent:

<img src="handoff/teacher/screens/live-voice-geometry.png" alt="A geometry figure drawn from a spoken request: a circle, a point on it and its tangent" width="760">

Graphs, live figure cards, pictures and handwriting on the endless board:

<img src="handoff/board/screens/final-three-live-cards-with-pictures.png" alt="The board with live figure cards, pictures, handwritten curves and a background menu" width="760">

## Requirements

- Node.js 22.12 or later, with npm.
- macOS, Linux or Windows.

## Install

```sh
git clone https://github.com/Incantly/incantly-solutus.git
cd incantly-solutus
npm install
```

## Run

```sh
npm run studio     # the web app at http://127.0.0.1:5173
```

Open the address in a browser. The first page explains each part of the studio. Start opens it; an address with `?mode=geometry` (or any mode) opens that app directly. Type a line such as `A = (1, 2)` or `c = Circle(A, 3)` into the input bar; the line list shows each object, its value and any error with a one-click fix. Undo, redo, rename, delete, sliders, save and load work from the studio. Drawing on a canvas arrives with the renderer area.

## Configuration

The studio runs on its own. The AI teacher, voice and the picture tools need the server, which holds the model keys.

```sh
cp packages/server/.env.example packages/server/.env   # then put your key in it
npm run server                                         # http://127.0.0.1:8787
npm run studio                                         # http://127.0.0.1:5173
```

The settings that matter, all documented line by line in `packages/server/.env.example`:

| Setting | Where | What it does |
|---|---|---|
| `OPENROUTER_API_KEY` | `packages/server/.env` | The free models for teaching, drawing and speech. Without it the server answers, but model calls fail with `key_missing`. |
| `OPENAI_API_KEY` | `packages/server/.env`, or the studio's Settings → AI | Optional. The board agent's paid models; a person's own key in Settings wins over the server's. |
| `ALLOWED_ORIGINS` | `packages/server/.env` | The pages allowed to call the server, comma separated, each an origin. |
| `HOST`, `PORT` | `packages/server/.env` | Where the server listens (`127.0.0.1:8787` by default). |
| `VITE_API_BASE` | `apps/studio/.env` | The server the built studio calls, for example `https://incantly-server.vercel.app`. Empty in development, so the Vite proxy is used. |

In development the studio proxies `/v1` to the local server, so no `VITE_API_BASE` is needed. A production build needs it before `npm run build:studio`.

Both apps deploy to Vercel from the repository root: the root `vercel.json` builds the studio and the server, serves the studio, and rewrites `/v1` to the serverless handler in `api/index.ts`.

## Hackathon

This repository is the Kiroween 2026 submission. The write-up — what the project does, how Kiro's specs, steering, hooks and MCP were used, and the judging notes — is in [`docs/hackathon/submission.md`](docs/hackathon/submission.md). The running record of every Kiro feature used is in [`.kiro/steering/kiro-usage-log.md`](.kiro/steering/kiro-usage-log.md).

## Check

```sh
npm run check      # lint, typecheck and all tests
npm run lint       # ESLint only
npm run typecheck  # TypeScript only
npm test           # Vitest only
npm run bench      # benchmarks
```

## Layout

```text
packages/
  kernel/     language, types, commands, rules, graph, clock, solver, errors (no DOM)
  plot/       function and curve sampling (no DOM)
  symbolic/   CAS, loaded on demand
  view/       our own 2D and 3D renderer, shared GPU context, figure scheduler
  audio/      sound with Tone.js
  ui/         algebra view, toolbars, input bar, sheet, maths keyboard
  modes/      app mode records and exam profiles
  sdk/        createApp, embed API, file format, export
  tiptap/     the Tiptap extension
  teacher/    draw and figure tools, catalogue, streaming
  server/     model calls (OpenRouter), keys, headless checks
apps/
  studio/     the full web app
docs/
  design/     core design, performance, libraries
  features/   one folder per feature area
  process/    the build pipeline
  research/   the engine study and the physics papers
  hackathon/  the Kiroween submission write-up
.kiro/
  steering/   product, tech, structure, hackathon rules, Kiro usage log
  specs/      one spec per feature area
  hooks/      agent hooks
```

Agents and contributors: read `AGENTS.md` first.

## Pre-existing work

The repository's history begins on 2026-10-20 with a first prototype. The current implementation was started from a new base on 2026-11-10 (commit `b091601`, "start fresh; previous implementation kept on legacy/v1"). The earlier history is still in the repository, but none of its code is on `main`: it is kept on the `legacy/v1` branch (420 commits, 2026-10-20 to 2026-11-10) and listed here in full.

| Path on `legacy/v1` | What it was |
|---|---|
| `packages/core` | The first SDK: an expression evaluator, 2D graphs, kits for particles, physics, mechanisms, sound and an SVG 3D engine |
| `packages/generation` | Prompt-to-figure generation (plan call plus scene call) |
| `packages/tiptap` | The first Tiptap extension and its figure scheduler |
| `apps/playground` | The first playground app, with films and live voice |

The current code was written after that point, from the design docs in `docs/`. Two ideas were carried over as designs, not code: the figure scheduler rules (at most 3 live figures, pause off screen, a picture after 8 s) and the sound limits. Both are described in `docs/design/performance.md` and `docs/features/sound/design.md`.

## Third-party libraries

Only the libraries listed in `docs/design/libraries.md`, each under its own licence.

## Licence

- **Source code:** the European Union Public Licence 1.2, in `LICENSE`.
- **The Incantly product** (the built apps, the hosted service, the name, the logo and the assets): free for non-commercial use; commercial use needs written permission from the project owners. See `TERMS.md`.

Contributions need a signed contributor licence agreement; see `CONTRIBUTING.md`.
