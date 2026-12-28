# Court Relay · evidence map

Planned rows stay pending until verified.

| Requirement                                         | Implementation                        | Verification                                                   |
| --------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------- |
| One real workflow, people and switching cost        | README.md, badminton desk and players | Reproduce two conflicting claims and a missed check-in         |
| Functional web app, custom backend, no BaaS         | Fastify and PostgreSQL (pending)      | Built app through real HTTP                                    |
| Booking without double bookings                     | Transactional slot owner (pending)    | Concurrent claims yield one winner                             |
| No-shows and non-response                           | FIFO and timed release (pending)      | Advance time through two deadlines                             |
| Misuse, spam, duplicates and trust                  | Demo isolation and quota (pending)    | Reject cross-session access and duplicate claims               |
| Partial adoption, admin override                    | Warden closure (pending)              | Block a court for walk-ins and inspect reason                  |
| Notifications                                       | Board activity (pending)              | Displaced user sees reason after refresh                       |
| Phone usability and accessibility                   | Responsive board (pending)            | Keyboard and axe in three browser profiles                     |
| Code quality, secure database, API design           | CODE_QUALITY.md, SECURITY.md          | npm run check and CI                                           |
| Original work after Dec 17, incremental history     | git log                               | Verify dates and public GitHub creation time before submission |
| AI disclosure, library credit and sample data       | README.md                             | Review dependencies and fixtures                               |
| Setup, stack, architecture and trade-offs           | README.md and docs/adr                | Clean checkout rehearsal                                       |
| Live deployment and 2–5 minute video                | Pending                               | Open both signed out and complete full journey                 |
| Register 1–4 people and submit by Dec 29            | Team checklist                        | Confirm receipt and public repository                          |
| Live edge case, individual walkthrough, 10× scaling | Pending rehearsal                     | Explain locks, abuse, pool saturation and failure recovery     |
