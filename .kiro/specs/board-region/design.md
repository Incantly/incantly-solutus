# Drawing inside a region: design

Not built. This is the placement the board agent will use instead of raw x and y. It sits on the board's group and on
`resolvePlace` (`packages/board/src/core/agent-place.ts`), which already slides a thing off whatever it would cover.

## Why not the other two

| Way | How it works | Verdict |
|---|---|---|
| Raw x, y (today) | The model guesses numbers | Parts overlap and leave the screen |
| Graph paper | The model places things on a grid such as `C3`, in page space | Neat, and stiff: one grid for the whole page |
| Region and grid | The board saves an empty box in view. The model places parts in that box's cells | The one to build |

## The steps

1. The board finds a free box in the part of the page that is on screen. The box is large enough for the request and
   does not cover a shape. When the view is full, the box goes below what is there, which is what `free` already does.
2. The box is cut into cells. A small drawing is about 6 across and 4 down. The model is told "your area is 6 × 4"
   and, for each cell that is not empty, what is in it.
3. A `shape`, a `write` and a `stroke` take `at: "B2"` or `near` a name the model gave a part, with a side. The board
   turns the cell into the page point the action uses today.
4. After the place is resolved, a part that would cover something moves to the next free cell, scanning in reading
   order. The part stays inside the region.
5. An arrow's `from` and `to` are part names (or `$last`), never a pair of numbers.
6. The new shapes are wrapped in one group. Each named part is a group inside it: the shape and the label that names
   it, the arrow and its word. The model's name is the group's name, so "clouds" finds that group next time.
7. The camera frames the outer group, as a call already frames shapes that are not fully in view.

## What stays

`{ x, y }` remains a legal place for a person and for an old answer. A talk from the dock asks the model not to use
it: the brief says to place parts in the cells. The check that refuses a raw point is a later task, once the model
has the cells to use.
