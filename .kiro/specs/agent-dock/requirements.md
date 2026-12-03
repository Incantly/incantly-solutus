# The agent dock: requirements

The product owner asked (2026-12-03) for one agent chat in every app, a proper chat look, a question before the agent
draws a graph, and a fix for pasting into the agent's box. Look and feel follow the layout of the chat-app, approval-card
and loading-states patterns the owner pointed to; no code or asset of them is used.

### R1. One agent in every app
1. An **Agent** button in the studio's top bar opens a dock on the right, in every app: Classic, Graphing, Geometry, 3D,
   Probability, Scientific, CAS and Board.
2. The dock stays open and keeps its chats when the app changes.
3. On the Board it talks to the board's agent; in the other apps it changes the figure (the teacher, `POST /v1/teach`).
   The board's own agent panel is hidden in the studio, so there is one agent.

### R2. The chat
1. A sidebar of chats: New chat, then the chats of this page, newest first, each named by its first message.
2. Messages: the person's on the right in a bubble; the agent's on the left with an avatar, its words, and a line that
   says what it changed (lines added, shapes drawn).
3. While the agent works a thinking line shimmers ("Thinking…", then "Drawing…" once it changes something), with Stop.
4. The prompt box grows with the text; Enter sends, Shift+Enter is a new line. Under it: the model picker (Settings → AI)
   and, on the Board, "Let the agent change my work".

### R3. Ask before drawing a graph
1. When a message asks to show, plot, graph, animate, draw or represent something, the agent does not start at once. An
   approval card asks "How should I show this?" with **As a live graph** and **Drawn on the board**, and a box for
   another answer.
2. Live graph: in a figure app the figure changes; on the Board a live figure card is made.
3. Drawn on the board: the studio switches to the Board and the agent draws it by hand with shapes and ink, no card.
4. The card then shows the answer chosen and stays in the chat.

### R4. Paste
1. A paste into a text box on the board (the agent's box, any field) goes into that box, never onto the board.

### R5. Checks
Lint and types pass. The owner tests it in the studio before tests are written.
