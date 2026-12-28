# Court Relay interface

| Requirement                                                  | Implementation                                                      | Verification                                                                                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three demo roles and switching within a sandbox              | `src/Login.tsx`, `src/App.tsx`, `src/client.ts`                     | `tests/login.test.tsx` tabs to each role. `tests/ui.test.tsx` checks login payloads, role changes and focus.                                                           |
| Responsive board, light and dark themes                      | `public/rally.svg`, `src/base.css`, `src/login.css`, `src/desk.css` | `e2e/entry.spec.ts` checks entry contrast and overflow. The browser walkthrough below covers the board.                                                                |
| Book an available court, join a queue and cancel either spot | `src/Courts.tsx`, `src/Personal.tsx`                                | `tests/ui.test.tsx` checks the exact command bodies and removes other claim buttons while a student holds a spot.                                                      |
| Check in during play before the deadline                     | `src/Personal.tsx`, `src/format.ts`                                 | `tests/ui.test.tsx` covers early, on-time, checked-in and expired states. `tests/ui-client.test.ts` covers noon, midnight and minute padding.                          |
| Warden clock, no-show handoff and closure with a reason      | `src/Personal.tsx`, `src/Courts.tsx`                                | `tests/ui.test.tsx` checks promotion, the new deadline, closure confirmation, escaped reason text and ended slots.                                                     |
| Activity and conflict recovery                               | `src/Desk.tsx`, `src/App.tsx`, `src/snapshot.ts`                    | `tests/ui.test.tsx` checks newest-first activity, pending actions, a fresh read after HTTP 409 and focused errors. `tests/ui-client.test.ts` rejects malformed boards. |

## Evening list

The [seed](../src/domain/seed.ts) uses the same request commands as the two-phone workflow. Choose **Try the 5:30 list** to open it as Warden. For an empty shared list use **Host a new list** and send one private invitation to each player. Each phone accepts its invitation with **Join shared court**. Staff use **Manage walk-ins** for Mira and Dev.

1. Tick every playable hour. The [request form](../src/evening/Requests.tsx) sends the complete set. A saved replacement goes to the back of the line. An unrelated refresh leaves the draft intact. If a warden closes one hour, the remaining open draft hours survive.
2. Choose **Post 5:30 results**. Compare the row for B under **First free** and **Posted**. The [score](../src/evening/Score.tsx) counts bookings and the [table](../src/evening/Results.tsx) explains standby. Standby and a closed-only request carry different labels from a booking.
3. Advance through 6:10 without checking B in. The current booking changes to Dev while B’s row on the 5:30 receipt stays unchanged. Choose **Check in Dev** at the desk. The latest status and activity show the handoff.
4. Choose **Replay sample**, expand **Close an hour before posting**, close 8 PM with a reason and post again. The desk now shows two bookings under both methods.

[Browser coverage](../e2e/evening.spec.ts) includes the two phones, B reconnecting after posting and a reload after Dev checks in. [Component coverage](../tests/evening-ui.test.tsx) covers drafts, withdrawal and standby.

## Open play walkthrough

Use a fresh browser context for each run. Try 390 × 844 in light mode, 1440 × 900 in light mode and 1440 × 900 in dark mode. Use Tab and Enter throughout. Check for horizontal scrolling, browser errors and axe violations at each step.

1. Choose **Student A** and find the article named **Court 2 at 6:00 PM**. Select **Book**. The booking panel shows the check-in deadline.
2. Select **Switch role**, choose **Student B** and **Join queue** on the same court. Confirm position 1.
3. Switch to **Warden** and select **Advance +10 min**. Activity should show the missed check-in and promotion.
4. Switch back to **Student B** and **Check in**. Verify that the court shows **Checked in**.
5. As **Warden**, select **Close slot** on the same court. Enter a reason and **Confirm closure**. Verify the reason on the court and in activity.
6. Open **Group chat update** under Activity. Check the snapshot and choose **Copy update**. The text is selectable if clipboard access is unavailable.

Each role selection uses the server's signed cookie. Reloading an active tab asks the server to restore the role. Choosing **Leave room** clears the tab hint. The next role selection opens a new solo board after a shared room. Refresh requests a new snapshot. The browser never advances the clock or promotes a player locally.
