# Accessibility

Target WCAG 2.2 AA. Automated checks cover a subset of that standard.

| Need                                   | Check                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Keyboard role choice                   | tests/login.test.tsx tabs to and activates all three native buttons                              |
| Browser contrast, semantics and layout | e2e/entry.spec.ts runs axe and checks viewport overflow on desktop light, desktop dark and phone |

jsdom cannot measure contrast. Keep browser and manual keyboard checks separate.
