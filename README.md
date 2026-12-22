# TempoAI

See what your meetings really cost, and win back your time: **https://rjtshukla.github.io/tempoai/**

Add a calendar file, type in meetings, or try the example. TempoAI prices every meeting, scores the week, and suggests fixes you can try with one tap. You can also send your free times, save quiet time to your calendar, compare weeks, and share a report by link.

It runs entirely in the browser on GitHub Pages. There is no server.

- **Meetings** are saved in the visitor's own browser. "Save a copy" moves them to another device.
- **Shared reports** are packed inside the link itself, so nothing is stored online.
- **Free month and plan**: everything is free for 30 days on each device, then needs an unlock code. Settings are in `js/config.js`. Codes are signed with a private key that is **not** in this repository.

## Files

- `index.html`, `app.html`, `report.html`, `privacy.html`: the pages. `styles.css`: the look.
- `js/core.js`: costs, score, fixes, share links. `js/ics.js`: reads calendar files. `js/view.js`: drawing. `js/app.js`, `js/home.js`, `js/report.js`: one per page.
- `js/google.js`: reads Google Calendar in the browser (read-only). Needs `GOOGLE_CLIENT_ID` in `js/config.js`.
- `js/plan.js`: the free month and unlock codes. `live.html`: the live meeting clock. `sw.js`: opens without internet.
- `js/ical.js`: the [ical.js](https://github.com/kewisch/ical.js) library, version 2.2.1 (MPL-2.0).

## Test

    npm test                 # calendar, cost and share link tests
    npm run test:browser     # full browser run, needs Playwright with Chromium

Pushing to `main` publishes the site.
