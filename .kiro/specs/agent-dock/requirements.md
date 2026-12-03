# The agent dock: requirements

The product owner asked (2026-12-03) for one agent chat in every app, a proper chat look, a question before the agent
draws a graph, and a fix for pasting into the agent's box. Look and feel follow the layout of the chat-app, approval-card
and loading-states patterns the owner pointed to; no code or asset of them is used.

### R1. One agent in every app
1. An **Agent** button in the studio's top bar opens a dock on the right, in every app: Classic, Graphing, Geometry, 3D,
   Probability, Scientific, CAS and Board.
2. The dock stays open when the app changes. Each app keeps its own chats: switching to 3D shows the 3D chats, and
   coming back shows the chats of the app that was left.
3. Each app keeps its own figure. Lines written in Classic are not in 3D, and an app opened for the first time is
   empty. Coming back shows that app's lines.
4. On the Board it talks to the board's agent; in the other apps it changes the figure (the teacher, `POST /v1/teach`).
   The board's own agent panel is hidden in the studio, so there is one agent. The model picker applies to both: GPT-6
   Luna is sent on `/v1/teach` as well as on the board, with the person's key. Free models stay the free models.

### R2. The chat
1. A sidebar of chats: New chat, then the chats of the app that is open, newest first, each named by its first message.
2. Messages: the person's on the right in a bubble; the agent's on the left with an avatar, its words, and a line that
   says what it changed (lines added, shapes drawn).
3. While the agent works a thinking line shimmers ("Thinking…", then "Drawing…" once it changes something), with Stop.
4. The prompt box grows with the text; Enter sends, Shift+Enter is a new line. Under it: the model picker (Settings → AI),
   and, when GPT-6 Luna is picked, a Thinking control (None, Low, Medium, High, Extra high, Max),
   a microphone icon where the browser can turn speech into text (the words go in the box). Click switches it on and it
   stays on until they click it again. Sending a message leaves it on. On the Board the Thinking control and
   "Let it change my work" are not in that row. An options icon opens them: the thinking level, and a checkbox that
   allows the agent to edit the board.

### R3. The agent asks when it needs to
1. The agent decides whether to ask. Nothing in the studio is a fixed question for a phrase or an app.
2. When it asks, it sends JSON. It chooses the questions, and for each whether the person picks one option, ticks any
   that apply, or fills in a blank. The questions are about the app that is open.
3. The card shows that JSON. Continue sends the answers. Skip lets the agent decide.
4. When it does not need to ask, it does the work.

### R6. The reply streams
1. Words that arrive in pieces are shown as each piece arrives. A reply that arrives whole is typed out at about 110
   letters a second, with a blinking caret at the end.
2. When the computer is set to reduce motion, the reply is shown at once.
3. Copy and Retry are shown only once the reply is complete. Retry sends the same request again.

### R7. The steps stay closed
1. The lines that say what the agent did ("Drew an ellipse", "Drew a stroke", "Wrote …") are one row, closed until the
   person opens it: "▸ 17 steps · ellipse, arrows, labels".
2. The open list folds a run of the same line: "Drew a stroke × 5".
3. A shape takes "a" or "an", so an ellipse is "Drew an ellipse".

### R8. The agent knows which app is open
1. Every request carries a short brief: the app, what the agent should know about it, and what is in it now.
2. The brief follows the app. The Board reports shapes. Graphing reports functions and sliders. 3D reports solids and
   surfaces. CAS reports rows. Classic, Scientific and Probability report their objects.

### R9. A formula that is already there is rewritten
1. In Classic, Graphing, Geometry and 3D, when the person asks to change a formula or an object that is already in the
   figure, the agent draws a line that keeps that object's name. That line replaces it, and the figure updates.
2. A new name is used only when they ask for something new. The other lines stay as they are.

### R4. Paste
1. A paste into a text box on the board (the agent's box, any field) goes into that box, never onto the board.

### R5. Checks
Lint and types pass. The owner tests it in the studio before tests are written.
