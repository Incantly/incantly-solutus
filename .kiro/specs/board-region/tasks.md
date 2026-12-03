# Drawing inside a region: tasks

Branch: `feat/board-region`, cut when this is built. Nothing below is done.

- [ ] 1. A request's new shapes become one group, and each named part is a group inside it (R1)
- [ ] 2. The board reserves a free box in view and tells the model its cells (R2.1, R2.2)
- [ ] 3. `at: "B2"` and `near` a named part place a shape; a clash slides to the next free cell (R2.3, R2.4)
- [ ] 4. An arrow joins two named parts, and the camera fits the group (R2.5, R2.6)
- [ ] 5. Tests, after the owner has tried a drawing (R3)
