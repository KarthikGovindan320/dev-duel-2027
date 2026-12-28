# Client budget

| Gzip bytes       | First scaffold | Ceiling |
| ---------------- | -------------: | ------: |
| Entry JavaScript |          67749 |   80000 |
| All JavaScript   |          67749 |   95000 |
| CSS              |              0 |   12000 |

Run `npm run build && npm run budget`. scripts/budget.mjs compresses Vite assets individually. Type-only imports keep the server validator out of the client.
