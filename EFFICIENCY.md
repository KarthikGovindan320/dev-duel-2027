# Client budget

| Gzip bytes       | Live board | Ceiling |
| ---------------- | ---------: | ------: |
| Entry JavaScript |      73406 |   80000 |
| All JavaScript   |      79866 |   95000 |
| CSS              |       3042 |   12000 |

Run `npm run build && npm run budget`. scripts/budget.mjs compresses Vite assets individually. Type-only imports keep the server validator out of the client.

QR encoding loads only for a hosting warden. A shared board with three connected clients makes about 90 reads per minute. Each read locks one session, checks the clock and returns four slots and up to 30 events. The server pool allows five concurrent database connections per instance.
