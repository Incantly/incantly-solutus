# Examples per app mode: design

- `Example` gains `modes: readonly AppModeId[]`. `examplesFor(mode)` returns the mode's examples; for `classic` it returns its own first, then the others grouped by mode.
- The studio rebuilds the Examples `<select>` on every mode change (`AppModes.onChange`), with `<optgroup>` per mode in classic. The menu shows in every mode but `figure`.
- Geometry animations use the clock `t`, `Trace`, particles (R4) and `state()` motion (R5).
- Particles are allowed in graphing, classic and (R4) geometry.
- Scientific examples are rows `r1 = …`, which the results column shows; trig there uses `pi`, since a loaded line is not rewritten to degrees.
- Probability gets `graphics` in its views (initial: distribution, graphics), following ui.md 2.
- Walking person (R6): one phase `s = 5 t`; hip swing `a = 0.45 sin(s)`; a knee bends only while its leg swings forward (`0.6 max(0, ±cos(s))`); the hip moves at 1.3 m/s, close to the feet's backward speed in a step, so a foot on the ground barely slides. In the plane each foot is a small circle `with solid = true`, a mover, so it kicks the ball bodies. In space solids are fixed shapes (the space driver makes them static), so the 3D walker is drawn only and kicks nothing.
- Rag dolls (R6): a torso box, a head ball, two legs and two arms, each a `Body`, joined by `Hinge` with angle limits (neck ±30°, hips −90° to 30°, shoulders ±150°); one `Push` on the torso starts the fall. In space each hinge takes the axis `(0, 1, 0)` and the stairs are five solid boxes.
