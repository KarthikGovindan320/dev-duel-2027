# Court Relay interface

| Requirement                                                            | Implementation                                      | Verification                                                                    |
| ---------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| Login buttons Student A/B/Warden                                       | `src/Login.tsx`                                     | `tests/login.test.tsx` activates each role by keyboard and runs axe.            |
| Branded court graphic, light/dark, phone 390 and projector             | `public/rally.svg`, `src/base.css`, `src/login.css` | `e2e/entry.spec.ts` checks contrast and overflow in all three browser profiles. |
| Role switch and board refresh                                          | Planned                                             | Select another actor in the same demo and read back the board.                  |
| Book, queue occupied, cancel own, check in before deadline during play | Planned                                             | Verify commands and one active spot across the board.                           |
| Warden advance and close with reason                                   | Planned                                             | Check time, handoff, reason and event text from responses.                      |
| Activity and conflict recovery                                         | Planned                                             | Verify a fresh GET after conflicts and focus on errors.                         |
