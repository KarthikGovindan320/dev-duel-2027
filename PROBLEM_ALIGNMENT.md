# Court Relay · evidence map

Focus area 5 covers shared resources. The campus badminton desk supports a two-court handoff and a three-hour evening list on Court 2. Students can compete for a slot, queue and check in. A warden can protect walk-in time.

| Requirement                                                  | Implementation                                                             | Evidence                                                                      |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Allocate playable hours in request order, including walk-ins | [Evening allocation](docs/adr/0004-evening.md)                             | tests/allocation.test.ts compares all 4,096 inputs with an independent search |
| Withdrawals, closed times and late attendance                | src/domain/evening.ts                                                      | tests/evening.test.ts verifies published and current bookings separately      |
| One workflow and a reason to switch                          | [A court sits empty](README.md)                                            | [Post the evening list](README.md#try-the-evening-list)                       |
| Working custom backend                                       | [Fastify API](docs/api.md) and [PostgreSQL](docs/storage.md)               | tests/relay.test.ts exercises two replicas                                    |
| One booking per court and one claim per student              | Session row lock and unique constraints                                    | tests/store.test.ts and tests/domain.property.test.ts                         |
| No-shows and non-response                                    | Timed FIFO release with a fresh check-in window                            | tests/store-live.test.ts covers late actions and delayed reads                |
| Spam, duplicates, trust                                      | Signed roles and invitations, bounded input, separate quotas               | tests/http-room.test.ts and [pilot limits](README.md#pilot-limits)            |
| Walk-ins and override                                        | Staff closure with a visible reason                                        | e2e/handoff.spec.ts verifies displacement on both devices                     |
| Notifications                                                | Live board, promotion prompt and retry after disconnect                    | tests/live-ui.test.tsx and e2e/handoff.spec.ts                                |
| Phone and keyboard use                                       | [Interface](docs/ui.md) and [accessibility](ACCESSIBILITY.md)              | Playwright, axe and tests/login.test.tsx                                      |
| Design and quality                                           | [Decisions](docs/adr), [quality](CODE_QUALITY.md), [security](SECURITY.md) | [Tests](TESTING.md) and [budgets](EFFICIENCY.md)                              |
| Disclosure and setup                                         | [README](README.md)                                                        | AI tools, packages, sample data and local startup                             |
| Originality                                                  | Incremental Git history                                                    | Verify public repository creation after Dec 17 before submission              |
| Deployment                                                   | [Open the app](https://court-relay-639026421453.asia-south1.run.app)       | Three browser profiles exercised the public service and PostgreSQL            |
| Video                                                        | In production                                                              | Verify end-to-end playback and duration between two and five minutes          |
| Team and submission                                          | Pending confirmation                                                       | Verify registration for 1–4 members and receipt by Dec 29                     |
| Finale                                                       | [Transaction model](docs/storage.md) and [scaling limits](EFFICIENCY.md)   | Rehearse deployed race and individual code walkthrough                        |
