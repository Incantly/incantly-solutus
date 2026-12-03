# The agent dock: design

| Part | File | Job |
|---|---|---|
| Dock | `apps/studio/src/agent-dock.ts` | Sidebar, messages, thinking line, approval card, prompt box, model picker, the typed reply, the steps row |
| Questions | `apps/studio/src/agent-ask.ts` | The brief for each app, and the questions the card asks |
| Wiring | `apps/studio/src/studio-page.ts` | The Agent button, the dock beside the workspace, the routes to the board and the figure |
| Look | `apps/studio/src/page.css` | `.agent-dock` styles in the studio's colours; the board's own panel hidden |
| Paste | `packages/board/src/web/board-view.ts` | The board's paste skips inputs, text areas, selects and editable elements |

## Chats

A chat is `{ id, title, messages }` in memory. Each app has its own list, and the list on screen is the open app's.
Switching app shows that app's current chat. A turn that is already running keeps writing to the chat it started in.
A message is the person's text, the agent's reply (the words
shown so far, the step lines and whether they are open, and the request a Retry sends), a notice, or an approval card.

## The dock's one state

`DOCK_MACHINE` over `idle | asking | working`: `ask` (idle → asking: an approval card waits), `answer` (asking →
working), `send` (idle → working), `done` (working → idle), `stop` (working → idle), `cancel` (asking → idle).
A new message while asking cancels the card.

## The prompt row

The model picker sits under the box. When GPT-6 Luna is picked, the Thinking control sits there too, except on the
Board. On the Board an options icon opens a menu with the Thinking control and the checkbox "Let it change my work".
The checkbox is what `talk` receives as `allowEdit`. The menu is closed by the icon again, by a click outside it, or
by leaving the Board.

## Routes

- Board: `view.agent.service.talk(text, allowEdit)`; the dock shows the service's new `agent` and `notice` entries.
- Figure: `streamTeach({ ...figureLesson context, text, history }, …, ai.extras())`; `say` is the agent's words, `lines` go in with
  `session.applyLines(…, 'model')`, `control` moves the clock. In Classic, Graphing, Geometry and 3D the turn's
  instruction says to rewrite a line that is already there by keeping its name, and lists those lines. When the picker
  is GPT-6 Luna, `extras()` adds `model` and the `x-openai-key` header, so the turn runs on that model. Free models send neither.
- First, a teach turn with an instruction and no applied lines: the model replies with the question JSON or `{"ask":null}`.
  The answers, when there are any, are added to the text of the turn that does the work.

## The question

The agent decides. After a message, and before it changes anything, it may reply with only this JSON. The questions are
its own, about the app in the brief. Each one is `one` (pick a single option), `many` (tick any) or `blank` (type the
answer). `{"ask":null}` means it needs nothing and the work starts. There is no fixed list of questions.

```json
{"ask":[{"prompt":"How should it move?","kind":"one","options":["Still","Slow spin"]},{"prompt":"What should I call it?","kind":"blank"}]}
```

The card shows what it sent. Continue sends the answers with the request. Skip lets it decide. The lines of that first
turn are not applied.

## The reply

The words and the steps are separate. A `say` piece at most 160 characters, and any piece after the first, is shown as
it arrives. A longer reply that arrives in one piece is typed at about 110 letters a second, with a blinking caret.
`prefers-reduced-motion: reduce` shows it at once. Copy and Retry appear when the reply is on screen and the agent has
stopped. Retry sends the person's words again.

What the agent did on the Board (the "Drew…" and "Wrote…" lines) is one row, closed: "▸ 17 steps · ellipse, arrows,
labels". Opening it shows the lines, with a run of the same line folded ("Drew a stroke × 5"). A shape is "Drew an
ellipse" or "Drew a rect".

## The brief

Every request the model receives ends with a short brief: the app's name, what the agent is expected to know there,
and up to eight lines of what is in it now (the figure's rows, or the board's shapes). The choices, when there are
any, follow the brief. The whole text is cut at 4,000 characters, which is what the teacher accepts.
