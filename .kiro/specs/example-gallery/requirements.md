# Example gallery: requirements

The product owner asked (2026-11-29) for a gallery of examples in place of the plain Examples drop-down, on the landing page and in the studio, and for four new examples driven only by `t`.

### R1. New examples, made from formulas of `t` (no keyframes)

1. A chain of pendulums whose angles come from a travelling wave `A sin(kx − ωt + φ)`, its echo off the far wall (inverted, scaled by a coupling slider), damping, and a pulse that bounces between the two ends. Sliders: frequency, phase offset, damping, coupling, speed. A checkbox shows or hides a trail of one bob and its phase-space path.
2. A grid of lights lit by the interference of two draggable sources and the mirror image of one of them. Sliders: frequency, wavelength, phase offset, mirror strength, damping, speed.
3. A gravity well in 3D: the surface `V(r) = −M / √(r² + ε²)`, contour rings, a ball moving under the well's pull from `state()` (so its orbit bends and turns), the flat reference plane and the pull towards the centre. Sliders: mass, softening, aim (impact parameter), start speed. Checkboxes: warped or flat surface, field shown.
4. The same well from above in the plane, with contour circles, field arrows and the ball's trace.

### R2. The gallery

1. The gallery shows examples as cards, each with a picture of the example, its title and the apps it opens in, each app with its own colour.
2. Cards are grouped in sections by topic (such as Rigid bodies, Waves and fields, 3D, Graphing). A row of topic buttons, with counts, filters the sections.
3. A search box filters by words in the title, the topic, the app or the example's lines. A search with no match says so.
4. A section shows its first eight cards; a Show all button shows the rest. A search shows every match.
5. Pictures are drawn only for cards on screen, one at a time and between frames, and each is drawn once a page. A picture that cannot be drawn (an app with no graph, or a failure) shows the example's first lines instead.
6. Clicking a card, or pressing Enter on it, opens the example.

### R3. Where the gallery shows

1. The gallery has its own page, `examples.html` (studio-landing R4); the landing page links to it and shows only a row of recent examples. A card opens the studio in the example's first app with the example loaded.
2. The studio's top bar has an Examples button in place of the drop-down. It opens the gallery in a dialog with the examples for the app in use (Classic: all, in topic sections); Esc or the close button closes it.
3. `?mode=<app>&example=<id>` opens the studio with that example loaded.

### R4. Tests and screenshots

1. Tests load every new example in each of its apps with no failed line, check the gallery's sections, search, Show all and opening, and the landing and studio entry points.
2. Screenshots show the gallery on the landing page and in the studio, and the new examples running.
