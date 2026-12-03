# Drawing inside a region: requirements

Nothing here is built. The product owner asked (2026-12-03) for one drawing to be one group, and for the agent to
draw inside the screen, in empty space, instead of sending raw x and y. The water-cycle drawing overlapped itself
and ran off the page because the model guessed coordinates and skipped the board's "find empty space" tool.

### R1. One request, one group
1. Everything a request adds is one group. The person can move it or delete it as one thing.
2. Inside it, each part the model names is a smaller group: the ocean with its label, an arrow with its word.
3. A later request can name a part ("move the clouds up") and the board knows which group that is.

### R2. A free region, then a grid
1. Before the model places anything, the board finds a free box in view, sized for the request, and keeps it for that request.
2. The box is split into cells, named like a sheet: columns A, B, C… and rows 1, 2, 3…. The model is told how many
   cells across and down, and what is already in each cell.
3. A part is placed with `at: "B2"`, or `near: "ocean", side: "right"`. It is not placed with a raw x and y.
4. If a part would still cover something, the board slides it to the next free cell.
5. An arrow joins two named parts. It does not join two numbers.
6. When the request ends, the camera fits the whole group in view.

### R3. Checks
Lint and types pass. Tests are written from this spec and the public API, after the owner has tried a drawing.
