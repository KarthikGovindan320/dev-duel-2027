# What the demo costs to load

The production build of `64c3485` stayed within all three compressed asset budgets. Run `npm run build && npm run budget` with Node 24. The [budget check](scripts/budget.mjs) gzips Vite assets individually and counts the initial HTML references separately. Entry JavaScript is part of the total.

| Gzip bytes       | Measured | Ceiling |
| ---------------- | -------: | ------: |
| Entry JavaScript |   76,527 |  80,000 |
| All JavaScript   |   85,846 |  95,000 |
| CSS              |    5,481 |  12,000 |

The evening panel and invitation QR encoder load on demand. The recording and slides stay outside the app bundle.

## One live measurement

At 11:15 UTC on December 28, 2026, a Google Colab client read the posted evening on the Mumbai deployment. The median was **310.1 ms** and the nearest-rank 95th percentile was **915.5 ms**. These are end-to-end HTTP timings including the network. The sample was small and sequential. It cannot establish throughput or cold-start latency.

To repeat on an instance you operate, use one HTTPS session for the [API](docs/api.md). Create the sample with `POST /api/evening`, publish its current version and warm up with one `GET /api/board`. Time 20 further GETs individually to the end of the response with a monotonic clock, 400 ms between reads. Verify the three bookings each time. The recorded milliseconds in request order were

```text
307.2  915.5  303.9  915.0  311.4  305.6  310.4  307.7  301.4  307.4
966.3  311.2  903.1  303.8  318.5  309.8  309.3  304.5  313.3  314.6
```

## At ten times the traffic

A shared room with three open screens polls about 90 times per minute. Each read locks one session and returns three evening slots or four open-play slots, plus at most 30 events. [The server](server/index.ts) allows five database connections per instance. More replicas still queue at the same room lock.

Measure pool wait, time holding the lock, poll volume and 429s before raising concurrency. A first experiment would slow background polls and use a change signal to trigger a fresh read. Keep the database authoritative for deadlines. Splitting room locks would require a fixed lock order across players and courts so one player could never hold two claims.

The [matcher](src/domain/allocation.ts) searches a small graph with four players and three hours. Its bounded work here does not establish performance for a large roster. Add a realistic load test and a retention policy for old demo rooms before expanding.
