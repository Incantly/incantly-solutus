# Board: UI

What a user sees and does. Every part below can be changed or removed by the host (`design.md` 10); this file describes the defaults.

## Layout

| Part | Where | Default |
|---|---|---|
| Toolbar | Bottom centre | Select, Hand, Pen, Highlighter, Eraser, Laser, Lasso · Rect (with a More shapes menu: Triangle, Diamond, Star), Ellipse, Arrow, Line, Text, Sticky, Frame, Image · Figures (Figure, Graph, Geometry, Calculator, Probability, 3D), Ask |
| Style bar | Right, for a shape or a selection. Pen, highlighter and eraser open a row on their toolbar button instead | Colour, size, nib, fill, dash, opacity, font, and where a shape's label sits |
| Page bar | Top left | Current page name, a list of pages, add page |
| Zoom bar | Bottom right | −, the zoom as a number (click for 100%), +, zoom to fit, zoom to selection |
| Main menu | Top left button | Round 4: Undo, Redo, Image, Figure, Fix, Zoom to fit, Save. New, Open and Export are the host's, added through `menus.main`; Settings is the host's too |
| Page menu | The ⋯ button of the page bar | Rename, Duplicate, Delete (not the last page), the paper |
| Context menu | Right-click (long press later) | The selection's commands when something is selected; always Select all, Add a figure card here, Zoom to fit |
| Agent panel | Right, when an agent is set | The conversation with the talking agent: what you said, what the agent did, a box to talk, a Stop button and a box that lets it change your work (off by default). A stand-in agent says what it is under the title |

With no `tools` option the toolbar shows every built-in tool (`defaultTools`: Select, Hand, the ink tools, the shapes); a board that only draws uses `inkTools`. The canvas fills the rest. The toolbar is icons only (the name and key are in the tooltip and the spoken name) unless the host turns on labels; it can also be at the top, on the left or the right (a column), or hidden. The selection bar, over the top, is one row that never wraps and scrolls on a phone. The toolbar is one row that never wraps: it fits a laptop, and on a phone it scrolls sideways and the style bar opens from it. On the bottom it stops short of the zoom bar, so the zoom never covers a tool. The More shapes menu is the small arrow after the Rect button; it opens above the toolbar, closes when a shape is chosen, on Esc or on a press elsewhere, and its arrow shows as pressed while one of its shapes is the tool. The Figures button opens the same kind of menu: Figure, Graph, Geometry, Calculator, Probability and 3D. A host who names those buttons in `toolbar.groups` gets each one on the bar instead.

## Pen

- The pen draws with no wait. Pressure changes the width as you press.
- The pen's eraser end erases while it is used, then the last tool comes back.
- The barrel button, held, gives the Ask tool for that stroke.
- Hovering shows a small dot of the nib's size and colour.
- Pen, highlighter and eraser open their colours on the toolbar button. Each nib is its own icon, and the icon takes the chosen colour. A hidden toolbar keeps those controls in the style bar. The zoom bar is its own piece.
- While a pen is near, a palm or finger on the screen does not draw.

## Keys (defaults)

Every key is an entry of one map (design 10): the host moves it, gives it a list, or removes it with `false`. Space (hand), Esc, Enter and the arrows are fixed. Copy, cut and paste are the system clipboard's.

| Action | Key |
|---|---|
| Select, Hand | `v`, `h` (hold Space for the hand) |
| Pen, Highlighter, Eraser, Laser, Lasso | `p`, `shift+p`, `e`, `k`, `l` |
| Rect, Ellipse, Arrow, Line, Text, Sticky, Frame | `r`, `o`, `a`, `shift+l`, `t`, `n`, `f` |
| Triangle, Diamond, Star (More shapes) | `shift+t`, `d`, `shift+s` |
| Figure, Ask | `g`, `?` |
| Undo, Redo | `mod+z`, `mod+shift+z` and `mod+y` |
| Copy, Cut, Paste, Duplicate | `mod+c`, `mod+x`, `mod+v`, `mod+d` |
| Delete | `Delete`, `Backspace` |
| Group, Ungroup | `mod+g`, `mod+shift+g` |
| Forward, Back, To front, To back | `]`, `[`, `mod+]`, `mod+[` |
| Zoom in, out, 100%, fit, selection | `mod+=`, `mod+-`, `shift+0`, `shift+1`, `shift+2` |
| Next page, previous page | `mod+pagedown`, `mod+pageup` |
| Nudge, big nudge | arrows, `shift`+arrows |
| Leave a figure card, cancel a tool | `Escape` |

## Shapes and editing

- Drag on the canvas with a shape tool to make the shape; click makes the default size.
- Hold Shift while drawing a shape for a square or a circle; Alt draws from the centre.
- A selected shape shows 8 handles to resize, one to rotate, and its own handles (an arrow's bend, a line's points). A line or an arrow alone shows only its own handles; select it with another shape and the box with its 8 handles and the rotate handle shows.
- Esc or a cancelled touch in the middle of a drag, a resize, a turn or an arrow-end drag puts everything back as it was, the bindings an arrow end dropped included, and leaves nothing to undo.
- Bring forward and send back keep the order of the shapes you selected.
- Moving shows snap lines in the accent colour when edges, centres or gaps line up.
- Double-click a shape with text (or press Enter) to type in it. A rectangle, ellipse, triangle, diamond or star keeps its label at the left, middle or right, and at the top, middle or bottom; the style row sets both while the shape is selected.
- Dragging a shape into the edge of the view pans the page, so the shape can move onto the part that was off screen.
- Draw a rough circle, line or polygon and keep the pen still for half a second: it turns into a clean shape (a pentagon or a hexagon stays a pentagon or a hexagon, and a circle stays a circle). Undo brings the ink back.

## Figure cards

- The Figures menu (or `g` for an empty card) places a card in the middle of the view and gives it the input. Graph, Geometry, Calculator, Probability and 3D each open in that mode. A Calculator card is the results column. A Probability card is the probability calculator. A Geometry card is the graphics view with that mode's axes and grid and the construction tools. A Graph card is the graph, and a 3D card is the space view. Or paste a script (`# incantly 1`): the card appears where the pointer is and goes live. Each of these is a button, not a tool: it makes a card and hands back to the select tool. A host can put any of them on the toolbar by naming it.
- A card shows its picture until it comes into view, then goes live (at most 3 at once, the rest stay pictures; a card with no picture yet gets one made from its script).
- While the camera pans or zooms, live cards show their picture; 150 ms after it stops they are live again, sized for the new zoom. Zooming the board scales the card. It does not zoom the graph inside: that zoom stays where the learner left it.
- Double-click a card, or press Enter with it selected, to use it: drag points, move sliders, play. Esc, or a press on the board outside the card, gives the pen back to the board. A live 3D card can be grabbed straight away: drag turns the scene, Shift-drag moves it, scroll zooms it. That drag stays in the card.
- A card's toolbar (shown above the selected card or the card that has the input): edit lines, mode, play or pause, delete. Edit lines opens a panel with the script under the card; Apply (or Ctrl+Enter) writes it as one undo step. A line that fails shows a small badge on the card. (Ask the agent comes with the agent, round 5.)
- Cards sit above ink and shapes; the selection frame and handles draw above the card.

## Pages

- Each page has a paper: plain, grid, dots or lines. Choose it in the style bar (select or hand tool with nothing selected) or in the page menu. The grid and dots follow the snap grid (24 units); lines are 32 units apart; paper finer than 5 pixels is not drawn.
- The page bar lists every page with its thumbnail. Drag to reorder. The menu on a page: rename, duplicate, delete.
- Each page remembers where you were looking.

## Circle to ask

1. Pick Ask (or hold the barrel button) and circle part of the board.
2. Suggestions appear beside the circle at once, such as "Graph it", "Solve it", "Measure it", or "Ask something else".
3. Pick one. A card appears next to the circle and fills in as the agent writes its lines.
4. The card stays on the board, joined to what you circled by an arrow. Undo removes the agent's work.

## The talking agent

- The agent panel shows what you said and what the agent did.
- While the agent draws, a small hand icon moves where it draws, and its strokes appear as if written by hand.
- Anything the agent made can be selected, changed or deleted like your own.
- A "Stop" button stops the agent at once; what it drew so far stays.

## Accessibility

- Every tool and menu item has a label and a spoken name; the toolbar works with Tab and arrows.
- Shapes are listed in a hidden list for screen readers, in reading order, with their text and a figure card's summary.
- High-contrast theme; the focus ring is always shown on keyboard use.
- Motion: with reduced motion, the agent's strokes appear at once and the laser does not fade.
