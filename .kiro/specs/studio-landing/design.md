# Studio landing

The page is drawn by `apps/studio/src/landing.ts` into `#app`. `main.ts` shows it only when the address has no `mode`, no `start`, and no `#f=` figure. Start and a section's Open replace `#app` and call `mountStudio`.

There is no state machine. The page is either the landing or the studio, and Start only goes one way.

Each example is that app itself, mounted in the section and running an example the studio already has. The page does not draw a second graph, calculator, or board. The page is English, the same language as the source catalogue. The studio's own language switch is inside, after Start.

The embed and the notes page do not use this entry.

## The new look and the examples page (R3, R4)

- `landing.ts` keeps its live stages (`createApp`, mounted when they come near the screen) and lays them out as panels. The hero frame holds the spoken-lesson figure in a window, with a second window that shows the sentence and its lines as text.
- Colours live in CSS variables under `.theme-site`, set from the studio's own (`--panel`, `--line`, `--ink`, `--muted`, `--accent`, `--tab`, on a `#f4f6f8` ground), so the landing page, the examples page and the studio look the same.
- `examples.html` loads `src/examples-page.ts`, which mounts the top bar and `createGallery` with every example; picking calls `location.assign('./?mode=…&example=…')`. The page is a fourth build input in `vite.config.ts`.
- The landing shows the four newest examples as gallery cards (the last four in `EXAMPLES`), with "View all examples" to `examples.html`.
