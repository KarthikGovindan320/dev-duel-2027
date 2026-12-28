# 4. Offer every playable hour before confirming one

A player who can use 6 or 7 can accidentally shut out somebody who can only use 6. Moving a confirmed booking later would also require the player to see a message in time. The evening desk instead collects acceptable hours on Court 2 and posts a single result at 5:30 PM on its demo clock. A student can ask at the desk without a phone. The warden has two fictional roster names for those requests. The demo clock advances to posting only when the warden publishes.

## Decision

Process requests in the order the desk accepted them. Each player lists hours they will attend, without ranking them. A change goes to the back of the line. Before posting, the desk can close an hour with a reason. Only hours still open enter the calculation.

For each request, first try the earliest acceptable free hour. If all are occupied, look for a chain of provisional occupants who can use another listed hour. Visit each occupied hour at most once per request. Only update the chain if a free hour is reached. This is a bipartite matching by augmenting paths. It never unseats an earlier group. After each request the matching is maximum for that prefix, since adding a single group can add at most one match and the search tries every reachable way to do so. Admission priority breaks ties, without promising the earliest group its earliest hour.

The comparison assigns each group the earliest accepted hour still free on arrival and never revisits that choice. Both calculations use the same ordered requests and hours. The difference measures bookings on this list. It cannot measure attendance or campus-wide demand.

## Consequences

A group that misses out waits on its earliest acceptable open hour, behind earlier requests for the same hour. A group with no open choice receives no assignment. After posting, the existing check-in, release and closure rules handle changes. No subsequent action can rerun the match. Desk staff can check in or release the two walk-ins.

The deadline and queue are a trade-off. Later arrivals have fewer options, and putting more hours on a form means accepting any one of them. A mistaken choice can be withdrawn before posting. Releasing a confirmed hour afterwards gives the next person a chance. The demo uses fictional identities and a small fixed roster. Actual rollout would require a campus roster, independent desk supervision and a policy for repeated no-shows.

See [the matcher](../../src/domain/allocation.ts), [exhaustive checks](../../tests/allocation.test.ts) and [evening transitions](../../tests/evening.test.ts).
