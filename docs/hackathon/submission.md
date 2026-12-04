# Kiroween 2026 — submission

Paste-ready text for the Devpost form.

- **Category:** Frankenstein
- **Bonus prizes requested:** Best Kiro Crew App, Best Startup Project, Best Demo, Best Blog, Social Blitz
- **Repository:** https://github.com/Incantly/incantly-solutus
- **App:** https://incantly-studio.vercel.app

---

## Elevator pitch

Incantly is a live blackboard for maths and science — draw, graph in 2D and 3D, and let an AI teacher work the board with you.

---

## What it does

Incantly is one surface for mathematics. Handwriting, graphs, geometry, statistics, probability, exact algebra, a spreadsheet, sound, 2D and 3D physics, and an AI teacher that works the board beside you.

A figure is written in a small formula language rather than clicked together:

```text
c = Circle((0, 0), 2)
P = PointOn(c, 0.6)
T = Tangent(P, c)
```

Each line is checked, evaluated and drawn. Dependents update when a line changes, one edit is one undo step, and every value can be read back — a length, an angle, a volume, a distribution's tail, a matrix, a cell.

What that gives a learner:

- **Handwriting.** Pen, highlighter, eraser, lasso and laser on an endless paged board, with pressure and tilt, drawn in WebGL with a Canvas 2D fallback.
- **Graphing.** Functions sampled adaptively by curvature and screen space, with sliders, animation, traces and shaded regions.
- **Geometry.** Points, lines, circles, polygons, conics, loci, transformations, construction tools, measurements, and keyboard-only use through a virtual cursor.
- **3D.** Solids, surfaces, curves, a clip box, a camera that can be driven from a formula, and scenes you can grab: drag to turn, Shift-drag to move, wheel to zoom, by touch or mouse.
- **Probability and statistics.** Distributions with shaded tails, samplers, simulations, charts and descriptive statistics.
- **Exact algebra.** A CAS with factoring, solving, calculus and exact answers, running on the main thread or in a worker.
- **A spreadsheet.** Cell references, ranges, fills with series detection, paste and import, with formulas that are real figure objects.
- **Physics.** Rigid bodies, joints, vehicles, cloth, liquids, smoke and waves in 2D and 3D, with a film that can be scrubbed and replayed exactly.
- **An AI teacher.** It sees the lines, the current figure, the page, or a picture of the circled area, and it answers by drawing, explaining or proposing a step — every action is an ordinary edit, so it can be undone.

Nine app modes (classic, graphing, geometry, 3D, probability, scientific, algebra/CAS, board, sheet) narrow the commands, the keyboard and the tools, and an exam mode locks settings and records what was blocked.

## How it is built

A small mathematical core with no browser in it, and layers on top.

| Package | What it owns |
|---|---|
| `kernel` | The language, types, commands, rules, graph, clock, solver and errors — no DOM, no timers, no clock |
| `plot` | Function and curve sampling |
| `symbolic` | The CAS, loaded on demand |
| `view` | Our own 2D and 3D renderer, shared GPU context, figure scheduler |
| `audio` | Sound |
| `ui` | Algebra view, toolbars, input bar, sheet, maths keyboard |
| `modes` | App mode records and exam profiles |
| `sdk` | `createApp`, the embed API, the file format, export |
| `teacher` | Draw and figure tools, catalogue, streaming |
| `server` | Model calls, keys, the serverless handler |
| `board` | Ink, cards, pages, the Space view |
| `tiptap` | The editor extension |

Because the core has no DOM, the same engine runs in the tab, in a worker and in a headless check on the server. The renderer is ours — no scene library — so it also runs on a phone.

The numbers at submission: about 211,000 lines of TypeScript outside tests, 1,100+ commits, 40 specs, 13,473 tests, and a benchmark suite with a budget for every hot path.

## Technology requirement (form answer)

Incantly was built in Kiro, and Kiro's features are load-bearing rather than decorative. Every product used, and what it did:

- **Kiro (IDE)** — the environment for the work: the docs, the specs, the code and the checks.

- **Kiro Crew** — the build ran as a crew of agents rather than one long session, with the feature areas moving in parallel against the same specs and the same steering.

- **Custom agents** — the build is a nine-role pipeline, written down in `docs/process/pipeline.md`, and each role is a separate agent with its own brief: builder, blind tester, fixer, checker, second fixer, regression tester, second checker, spec reviewer, studio builder. Each brief is a file in `handoff/<area>/` — `brief.md` for the builder, `test-brief.md` for the tester, `fix-brief.md` for the fixer — stating what that agent may read, what it may write and what it must not do. The tester is deliberately blind: it reads the docs and the package's public API, never `src/` internals, so its tests measure the promise rather than the code. The checker runs on Opus 5.5, writes ranked findings and fixes nothing. The same nine roles ran across 25 areas, handing work on only through files, because every agent starts with no memory of the last.

- **Specs** — 40 specs in `.kiro/specs/`, each with `requirements.md`, `design.md` and `tasks.md`, written before the code. Requirements are numbered so a test can name the one it proves (`R5`, `SYM-SM-14`, `B114`).

- **Steering** — five documents, three always included: `product.md`, `tech.md`, `structure.md`, plus `hackathon-rules.md` and the usage log. They record the refusals — no DOM in the kernel, no wall clock, no dependency outside the allowed list — so agents proposed the right shape of solution first.

- **Hooks** — `check-on-save` runs lint, typecheck and all tests when a source file is saved. `log-spec-task` appends a dated row to `.kiro/steering/kiro-usage-log.md` after each spec task (163 entries). `warn-kiro-gitignored` fails if `.gitignore` would exclude `.kiro`.

- **MCP** — Firecrawl, for the physics research: papers on position-based fluids, surface tension and vorticity confinement, written up against our own code in `docs/research/physics-papers.md`, with our timings beside Box2D, Rapier and Jolt.

- **Property-based testing** — 27 samplers, 20,000 seeded draws each, checked with a Kolmogorov–Smirnov test, plus differential testing against Nerdamer, Algebrite and mathjs as oracles.

- **Powers** — not used.

The longer version, with the examples and the bugs each part caught, is below.

## How Kiro was used

### Spec-driven development

This is the part that made the project possible. Forty areas each began as `.kiro/specs/<area>/` with `requirements.md`, `design.md` and `tasks.md`, written before the code. The specs are numbered so a test can name the requirement it proves: `SYM-SM-14` is a symbolic state-machine rule, `B114` an error code, `R5` a performance target.

The specs were not prose. Example, from the 3D area:

> **R1** Points, vectors, lines and planes in space … **R5** A 200-line 3D figure applies in 7.3 ms (target 200 ms).

That last line is a requirement with a number in it, and `packages/sdk/bench/space.bench.ts` checks it. When a budget was missed, the work was not "done"; when it was met, the spec said the WebGL 2 back-end could move to phase 2 — which is exactly how the renderer was sequenced.

The comparison with vibe coding is the useful part. Vibe coding is fast at the first version and slow at the tenth, because the only record of intent is the code. Here, when a bug appeared in the physics engine, the fix had a home: the spec said which behaviour was intended, the test named the requirement, and the usage log recorded what changed. Two examples of the difference:

- A wheel never came off in a crash, because only its spring was counted toward the break force. The spec said the wheel breaks above *its* force; the test failed; the code changed.
- `Q1` and `Q3` were refused as command names, because in a sheet they are cells. The spec already distinguished a cell from a call; the parser was wrong.

### Steering

Five steering documents, three of them always included: `product.md` (what the app is and is not), `tech.md` (the stack, the allowed libraries, the commands), `structure.md` (where a file goes) — and `hackathon-rules.md`, which repeats the rules that must survive every task.

The single biggest improvement came from writing the *refusals* down. `tech.md` says the kernel has no DOM and no wall clock; `structure.md` says a renderer lives in `view` and never in `kernel`. Because those were always in context, the agent stopped proposing the wrong shape of solution, and the review at the end was about behaviour rather than about moving files.

`hackathon-rules.md` earned its place too: it states that `.kiro` must never be gitignored, that a feature starts as a spec, and that a dependency may only come from the allowed list. The repository's own lint rules then check the same things in code, so steering and CI agree.

### Custom agents

The build is a pipeline of nine roles, and each role is its own agent with its own brief. `docs/process/pipeline.md` is the table of roles; `handoff/<area>/` holds the brief each one is given. There are 25 area folders, so the same nine roles ran repeatedly, and no agent carried memory from the one before it — work passed on only through files.

- **Builder** (`brief.md`): reads the area's docs and the kernel's public API. Writes code, and writes no tests. If it needs a hook the kernel does not have, it writes that under "Kernel gaps" instead of editing the kernel.
- **Blind tester** (`test-brief.md`): reads the docs and the package's public API — `src/index.ts` and the types it exports — and is forbidden from reading `src/` internals. It writes the spec tests, so a passing test means the documentation's promise was kept, not that the code was described back to itself.
- **Fixer** (`fix-brief.md`): reads the tester's failing report and makes those tests pass. It may contest a test only by quoting the doc line that shows the test is wrong.
- **Checker** (Opus 5.5): reads all the code in the area, finds the state machines, documents their states and transitions in `docs/state-machines.md`, and writes ranked findings to `handoff/<area>/findings.md`. It fixes nothing — that separation is the point. It also checks security: file, network and model input, resource limits, anything that could run code or leak a key.
- **Second fixer, regression tester and second checker**: one round, so every finding gets a fix and a regression test, and the fix is confirmed rather than assumed.
- **Spec reviewer**: reads the docs and the code and lists the gaps against the documentation in `review.md`.

The separation is what caught things one agent would not: a blind tester wrote a test from a doc line the builder had read differently, and the fix had to follow the doc; a checker found a state machine reachable in an invalid state through a retry path no test touched; and a fixer, forced to quote a doc before contesting a test, twice found that the doc was the thing that was wrong.

### Agent hooks

Three hooks, each doing a job that would otherwise be forgotten:

| Hook | When | What it does |
|---|---|---|
| `check-on-save` | A source file in `packages/` or `apps/` is saved | Runs lint, typecheck and all tests |
| `log-spec-task` | A spec task finishes | Appends one dated row to `.kiro/steering/kiro-usage-log.md` |
| `warn-kiro-gitignored` | `.gitignore` changes | Fails if any pattern would exclude `.kiro` |

The second is the one that changed the workflow. Instead of reconstructing "what did we do" at submission time, the log was written as the work happened — 163 entries, each naming the spec, the task and the bug that was found and fixed. This document is largely assembled from it.

### MCP

Firecrawl, over MCP and the CLI, for the physics research. The question was narrow: our liquid, smoke, cloth and solver code worked, but the water looked like small balls rather than water. Rather than guess, the MCP server was used to search the literature, and the findings were written up in `docs/research/physics-papers.md` against the actual code — position-based fluids (Macklin and Müller), surface tension and adhesion (Akinci et al.), vorticity confinement, small steps, and the cost of each.

That produced decisions rather than opinions: our fluid had no artificial pressure term and no vorticity confinement, and that is why it clumped; our smoke had no swirl term. The same session put our engine's timings beside Box2D v3, Rapier and Jolt on the same scenes. Without MCP this would have been an afternoon of tab-hopping with weaker notes.

### Property-based testing

One suite is explicitly property-based: twenty-seven samplers, 20,000 seeded draws each, checked with a Kolmogorov–Smirnov test rather than a handful of hand-picked values. It found samplers whose tails were wrong in a way point tests never would.

The larger use of the same idea is differential testing: our symbolic results are checked against Nerdamer Prime, Algebrite and mathjs, and our LaTeX parsing against the Compute Engine — independent implementations as oracles, never shipped. Where a disagreement was real, the spec changed.

### Kiro Crew

The build ran as a crew of agents rather than one long session. Work moved in parallel across the feature areas, and every agent worked from the same `.kiro` folder: the same specs, the same always-included steering, the same hooks.

That is what made the parallel work safe. The conventions were files each agent read — the kernel has no DOM, a renderer lives in `view`, a dependency comes only from the allowed list — instead of instructions repeated in each session. Without that, a crew does not build one product, it builds several that happen to share a folder.

### What we did not use

Being straight about this is more useful than pretending otherwise:

- **The Kiro CLI and the Web app were not used.** We worked in the IDE and in Kiro Crew, so we cannot compare those two surfaces against the others.
- **No Kiro powers.** The build leaned on specs, steering, hooks, custom agents and MCP instead.
- **No property-based framework.** The seeded randomized checks and the cross-engine oracles are hand-written.

## What was built in this period

The repository holds an earlier prototype. On 2026-11-10 the current implementation was started from a new base (commit `b091601`); the earlier code is kept on the `legacy/v1` branch and is not on `main`. Every package, app, spec, hook and steering document used for this submission was written after that point, inside the submission period. `README.md` lists the pre-existing work in full.

## Testing instructions (judges only — not public)

**No credentials are needed.** Open https://incantly-studio.vercel.app, press **Start**, and everything works: the hosted backend already holds a key for the free models, so the AI teacher and the voice run out of the box. There is no account and no login.

**To test the agent with your own model:** Settings → AI, paste an OpenAI key. It is sent with each request as a header, never stored and never logged, and it overrides the server's key.

**To run it locally:** Node 22.12 or later, then `npm install`; copy `packages/server/.env.example` to `packages/server/.env` and set `OPENROUTER_API_KEY` (the free models need nothing else); then `npm run server` and `npm run studio`. Full steps are in `README.md` → Configuration.

## Judging notes

- Open https://incantly-studio.vercel.app and press **Start**.
- The first page explains each mode; `?mode=geometry` (or any mode) opens one directly.
- In any figure, type a line into the input bar — `c = Circle((0, 0), 2)`, then `P = PointOn(c, 0.6)`, then `T = Tangent(P, c)`.
- Open a 3D figure and drag the scene: it turns. Hold Shift and drag: it moves. Scroll: it zooms.
- Press **✦ Agent** and ask it to add something to what is on the board; then press Undo.
- No login is needed. The free models are rate-limited (20 requests a minute, 900 calls a day); a person may add their own OpenAI key in Settings → AI.
- To run it locally, see the Configuration section of `README.md`: `npm install`, an `OPENROUTER_API_KEY`, then `npm run server` and `npm run studio`.
