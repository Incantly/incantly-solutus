# Example gallery: findings (fix later)

Found while building the new examples (2026-11-29). None is fixed on `feat/example-gallery`.

| Id | Area | What | Seen in |
|---|---|---|---|
| EG-1 | 3D view | A list of shapes in space (`Seq(Segment(…3D…), k, …)`) is not drawn in the Space view; one `Segment` per line is. | The gravity well in 3D needed 16 single segments for its field lines. |
| EG-2 | 3D view | A flat object (a 2D point's `Path`) is not drawn in the Space view, and a `Point3` cannot be traced (`not_traceable`), so a ball moved by `state()` in space has no trail. | The 3D gravity well has no trail; the 2D top view has one. |
| EG-3 | Physics in space | Solids in space are made static (`driver3.ts`), so a solid that moves with `t` cannot push bodies; in the plane it can (a mover). | The 3D walker kicks nothing (also in PR #161). |
| EG-4 | Particles | With `loop = true` a particle is alive only once its emission time is after `start`, so a still grid of lights with a long `life` shows almost nothing at first; `life = 1, start = -1` works round it. | The light grid and the chain's lamps. |
| EG-5 | Style | `visible` and `trace` take only `true` or `false`, not a Bool object, so a checkbox needs two `on … change` handlers to show or hide. | The trail and field checkboxes. |
