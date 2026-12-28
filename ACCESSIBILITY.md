# Accessibility checks

Court Relay targets WCAG 2.2 AA. Automated checks cover a subset of the criteria. A player can see who got an hour, who is waiting and when check-in ends without interpreting a color or scanning a code.

| Interaction                 | Evidence                                                                                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enter via keyboard          | [Login tests](tests/login.test.tsx) tab to and activate the three role buttons.                                                                                               |
| Set, edit or withdraw hours | [Evening UI tests](tests/evening-ui.test.tsx) operate the checkboxes by keyboard and verify the actor's own requests.                                                         |
| Understand the outcome      | The [receipt](src/evening/Results.tsx) uses a table, named columns and text for standby. [Score](src/evening/Score.tsx) distinguishes an unassigned choice from no request.   |
| Find a promotion            | [Desktop tests](tests/desktop-evening.test.tsx) verify the new holder and deadline. [Playwright](e2e/evening.spec.ts) checks that the prompt and tie explanation are in view. |
| Join without a camera       | The desk can copy an invitation link. A walk-in can ask staff to enter hours without a phone.                                                                                 |
| Watch the demo              | The video carries visible captions. The [release](https://github.com/KarthikGovindan320/dev-duel-2027/releases/tag/dev-duel-2027) includes plain-text subtitle files.         |

## Browser gate

Run `npm run e2e` against the built server. The [profiles](playwright.config.ts) exercise Chromium at 1440 × 900 in light and dark modes and a touch-enabled 390 × 844 viewport. Each requests reduced motion. The [entry test](e2e/entry.spec.ts) checks browser errors. The [shared check](e2e/controls.ts) exercises axe tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` and verifies horizontal fit at selected states of the evening list and open play.

The December 28 browser run passed locally and on Cloud Run. The phone profile simulates a viewport and touch. A separate run in Chrome on an Android Pixel emulator opened the live site, posted the sample, advanced through B’s missed check-in, checked Dev in and replayed with 8 PM closed. Reaching **Check in Dev** took one short scroll. A physical phone scan, screen-reader walkthrough and venue-network rehearsal still require hands-on checks.

## Manual route

Use Tab and Enter on **Try the 5:30 list**, **Post 5:30 results** and **Advance +10 min**. At 6:10, find the new deadline, check in Dev and confirm that activity and the original receipt say different things for a reason. On a narrow phone, scroll to the desk controls when needed. Use Space to toggle hour choices. Repeat at 200% zoom and verify focus, reading order and the text equivalent of each highlighted cell.
