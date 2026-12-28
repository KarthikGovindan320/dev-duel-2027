# Court Relay interface

| Requirement                                                  | Implementation                                                      | Verification                                                                                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three demo roles and switching within a sandbox              | `src/Login.tsx`, `src/App.tsx`, `src/client.ts`                     | `tests/login.test.tsx` tabs to each role. `tests/ui.test.tsx` checks login payloads, role changes and focus.                                                           |
| Responsive board, light and dark themes                      | `public/rally.svg`, `src/base.css`, `src/login.css`, `src/desk.css` | `e2e/entry.spec.ts` checks entry contrast and overflow. The browser walkthrough below covers the board.                                                                |
| Book an available court, join a queue and cancel either spot | `src/Courts.tsx`, `src/Personal.tsx`                                | `tests/ui.test.tsx` checks the exact command bodies and removes other claim buttons while a student holds a spot.                                                      |
| Check in during play before the deadline                     | `src/Personal.tsx`, `src/format.ts`                                 | `tests/ui.test.tsx` covers early, on-time, checked-in and expired states. `tests/ui-client.test.ts` covers noon, midnight and minute padding.                          |
| Warden clock, no-show handoff and closure with a reason      | `src/Personal.tsx`, `src/Courts.tsx`                                | `tests/ui.test.tsx` checks promotion, the new deadline, closure confirmation, escaped reason text and ended slots.                                                     |
| Activity and conflict recovery                               | `src/Desk.tsx`, `src/App.tsx`, `src/snapshot.ts`                    | `tests/ui.test.tsx` checks newest-first activity, pending actions, a fresh read after HTTP 409 and focused errors. `tests/ui-client.test.ts` rejects malformed boards. |

## Browser walkthrough

Use a fresh browser context for each run. Try 390 × 844 in light mode, 1440 × 900 in light mode and 1366 × 768 in dark mode. Use Tab and Enter throughout. Check for horizontal scrolling, browser errors and axe violations at each step.

1. Choose **Student A** and find the article named **Court 2 at 6:00 PM**. Select **Book**. The booking panel shows the check-in deadline.
2. Select **Switch role**, choose **Student B** and **Join queue** on the same court. Confirm position 1.
3. Switch to **Warden** and select **Advance +10 min**. Activity should show the missed check-in and promotion.
4. Switch back to **Student B** and **Check in**. Verify that the court shows **Checked in**.
5. As **Warden**, select **Close slot** on the same court. Enter a reason and **Confirm closure**. Verify the reason on the court and in activity.
6. Open **Group chat update** under Activity. Check the snapshot and choose **Copy update**. The text is selectable if clipboard access is unavailable.

Each role selection uses the server's signed cookie. Reloading an active tab asks the server to restore the role. Choosing **Leave room** clears the tab hint. The next role selection opens a new solo board after a shared room. Refresh requests a new snapshot. The browser never advances the clock or promotes a player locally.
