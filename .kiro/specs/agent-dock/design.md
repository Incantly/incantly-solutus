# The agent dock: design

| Part | File | Job |
|---|---|---|
| Dock | `apps/studio/src/agent-dock.ts` | Sidebar, messages, thinking line, approval card, prompt box, model picker |
| Wiring | `apps/studio/src/studio-page.ts` | The Agent button, the dock beside the workspace, the routes to the board and the figure |
| Look | `apps/studio/src/page.css` | `.agent-dock` styles in the studio's colours; the board's own panel hidden |
| Paste | `packages/board/src/web/board-view.ts` | The board's paste skips inputs, text areas, selects and editable elements |

## Chats

A chat is `{ id, title, messages }` in memory for the page. A message is the person's text, the agent's text with a
note, a notice, or an approval card `{ question, options, answer? }`.

## The dock's one state

`DOCK_MACHINE` over `idle | asking | working`: `ask` (idle → asking: an approval card waits), `answer` (asking →
working), `send` (idle → working), `done` (working → idle), `stop` (working → idle), `cancel` (asking → idle).
A new message while asking cancels the card.

## Routes

- Board: `view.agent.service.talk(text, allowEdit)`; the dock shows the service's new `agent` and `notice` entries.
- Figure: `streamTeach({ ...figureLesson context, text, history })`; `say` is the agent's words, `lines` go in with
  `session.applyLines(…, 'model')`, `control` moves the clock.
- The choice adds one sentence to the text: live graph, "Show it as a live figure."; drawn, "Draw it by hand on the
  board with shapes, arrows and ink. Do not make a figure card." Drawn in a figure app switches to the Board first.

## The question

`/\b(show|plot|graph|chart|animat\w*|draw|sketch|represent\w*|visuali[sz]\w*|illustrat\w*|diagram)\b/i` on the text.
