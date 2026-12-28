# Court Relay booking rules

| Desk requirement                             | Implementation                     | Verification                                                                |
| -------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------- |
| Start at 6 pm with Court 2 free              | `src/domain/seed.ts`               | `tests/domain.test.ts` checks the opening snapshot                          |
| Prevent duplicate bookings and queue entries | `claim` in `src/domain/booking.ts` | `tests/domain.test.ts` generates sequences of student and warden actions    |
| Recover a no-show or cancellation fairly     | `release` and `advance`            | `tests/domain.test.ts` covers successive deadlines, withdrawal and check-in |
| Let staff close a slot for walk-ins          | `applyCommand`                     | `tests/domain.test.ts` checks role, reason, displacement and blocked reuse  |

The demo uses minutes since midnight. Play starts at the listed minute and stops just before the end minute. A new holder gets ten minutes from the later of the start or the handoff, capped at the end. At the deadline the first waiting student takes over. At the end everyone leaves, including any waiting students. Check-in removes the deadline. The warden advances all courts together in ten-minute steps.

Commands return a new snapshot with activity in chronological order. Rejected actions throw `Conflict` and leave the previous snapshot intact. A closure clears every claim on that slot and retains the reason on the board.
