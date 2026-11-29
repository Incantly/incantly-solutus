# Example gallery: design

## Parts

| Part | File | Job |
|---|---|---|
| Topics | `apps/studio/src/examples.ts` (`topicOf`, `TOPICS`) | Gives each example one topic from its id and lines; an example may name its own with `topic` |
| Gallery | `apps/studio/src/gallery.ts` (`createGallery`) | Search box, topic buttons, sections of cards, Show all, picking |
| Pictures | `apps/studio/src/thumbs.ts` (`ThumbQueue`) | Draws a card's picture when it comes on screen, one at a time, and keeps it for the page |
| Landing | `apps/studio/src/landing.ts` | Examples button and section; a card opens the studio with the example |
| Studio | `apps/studio/src/studio-page.ts` | Examples button and dialog in place of the `<select>` |
| Entry | `apps/studio/src/main.ts` | `?example=` and the landing's pick load the example after mounting |

## Topics

`topicOf(e)` takes the first rule that fits: an own `topic`; `wave-` or `gravity-well` ids are Waves and fields; physics lines with `Cloth` are Cloth, with `Smoke` or `Fire` are Smoke and fire, with `Liquid`, `Pour`, `Water` or `Waves` are Liquids and water, other `physics-` ids are Rigid bodies; `sound-` is Sound; `sheet-` is Spreadsheet; the CAS app is Algebra; the scientific app is Scientific; the probability app is Probability; the 3D app is 3D; lines with `Particles` are Particles; lines that read `t` or use `state(` or `Trace(` are Motion; the geometry app is Geometry; the graphing app is Graphing; the rest are Basics. `TOPICS` fixes their order and colour.

## Pictures

- A picture is a PNG of 320 × 200 px (twice that for a sharp screen), made by `exportFigure` from a headless app (`createHeadlessApp`) in the example's first app. A figure with physics, liquid, cloth or smoke is drawn at its start, t = 0, so no world is stepped; other moving figures are drawn at t = 1.2 s, so particles and traces have something to show.
- The scientific, CAS and spreadsheet-only examples, and any failure, show the example's first three lines in a code box with the topic's colour.
- Cards are watched with an `IntersectionObserver` (margin 200 px). A card that comes on screen asks the queue; the queue draws one picture, then waits for the next idle slot (`requestIdleCallback`, else a 16 ms timer), so scrolling stays smooth. Pictures are kept in a map by id for the life of the page, as object URLs. A card that leaves the screen before its turn is skipped.

## Gallery

- `createGallery({ examples, onPick, compact? })` returns `{ element, focusSearch(), setExamples(list), destroy() }`.
- Sections follow `TOPICS`; each shows 8 cards and a Show all (n) button. With a search, every match shows, and the topic buttons count the matches.
- Search: lower-case words, each must be found in the title, the topic, the app names or the lines.
- A card is a `<button>` with `data-example`; its app badges carry `data-mode` and the mode's colour.

## Studio and landing

- The studio's Examples button opens a `<dialog class="ex-dialog">` that holds the gallery of `examplesFor(mode)` (flattened). The button is hidden when the app has no examples. Picking closes the dialog and calls `loadExample`.
- The landing's `onStart(mode, example?)` gains the example; `main.ts` mounts the studio in that mode and loads it.
