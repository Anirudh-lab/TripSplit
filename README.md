# 🧭 TripSplit

**Plan multi-stop group trips together and settle expenses fairly, with the fewest possible payments.**

Built for the GDG IIT Patna × Hack2Skill 1-day hackathon.

- **Live demo:** https://tripsplit-8zip.onrender.com → click **"Try the demo trip"** (a pre-filled copy of the Rajasthan sample scenario is created for you each time)
- **Repo:** https://github.com/Anirudh-lab/TripSplit

| Route planner | Live balances | End-of-trip analysis |
|---|---|---|
| ![Route](docs/screenshots/route.jpg) | ![Balances](docs/screenshots/balances.jpg) | ![Charts](docs/screenshots/charts.jpg) |

---

## Overview

Group trips are fun to plan and painful to settle. TripSplit puts the **route**, the **people** and the **money** in one shared place.

1. **Plan:** a route with an origin, a destination and any number of stops, with a travel mode for every leg.
2. **Collaborate:** invite people by link, QR code or 6-letter code. People can join late or leave early, and every change syncs live to everyone.
3. **Track:** add expenses in a few taps, split equally, by exact amounts or by shares.
4. **Settle:** when the admin closes the trip, you get charts, per-person analysis and a minimal "who pays whom" plan.

## Chosen vertical

**TripSplit: Collaborative Group Trip Planner with Multi-Stop Routes and Smart Expense Settlement** (GDG IIT Patna × Hack2Skill problem statement).

The persona is a group of friends planning and taking a trip together: one person organises it as **Trip Admin**, and the others join as **Members**, sometimes late, sometimes leaving early, mostly on their phones.

## Approach and logic

The app acts as a smart trip assistant that makes decisions from each user's context instead of asking them to work things out by hand:

- **Who should share this cost?** When someone adds an expense, the app looks at the expense date and pre-selects only the people who were on the trip that day. A Member can't charge someone for a day they weren't there; only the Admin can override that, and the form warns when they do.
- **What happens when someone leaves?** Their later equal and shares splits are recalculated automatically, and anything that can't be safely recalculated (exact splits, pre-booked costs) is flagged for the Admin to review.
- **Who pays whom?** The settlement is computed from everyone's net balance and simplified to the provably minimum number of payments, so circular debts disappear.
- **Where is the group going?** The route keeps a travel mode for every pair of stops, estimates distance and time per leg, and suggests places, food and stay length for each stop (Gemini AI, with a Wikipedia fallback).
- **Is my view up to date?** Every change is pushed live to everyone on the trip.

All money logic is plain, deterministic code in `shared/logic.js`, stored in integer paise and covered by tests. The AI only gives travel suggestions and never touches money.

## How the solution works

1. The Admin creates a trip (name, origin, destination, dates, currency) and shares an invite link, QR code or 6-letter code.
2. Members join at any time; their join time is recorded. Anyone can add, edit, reorder or insert stops and set the travel mode of each leg.
3. During the trip, people add expenses in a few taps (equal, exact or weighted split). Balances update live, and a slider shows who owed whom on any day.
4. When the Admin closes the trip, it locks and the Summary tab shows totals, per-person spend, category and day-wise charts, paid vs. consumed, and the minimal settlement plan. Payments can then be marked as paid.

Under the hood: a React app talks to an Express API; each trip is one JSON document in PostgreSQL with a version number, so concurrent edits never overwrite each other; Server-Sent Events push updates to every open device.

## Assumptions

- **Days, not hours, decide eligibility.** Someone who joins on Day 4 shares Day 4 costs, and someone who leaves on Day 5 shares Day 5 costs. Expense dates are calendar days in the trip's local time.
- **One currency per trip.** All amounts are in the trip's base currency; there is no conversion between currencies.
- **Pre-booked (fixed) costs stay with the people they were booked for**, even if someone leaves early, because the booking was usually already paid. The Admin is told so they can adjust if there was a refund.
- **No passwords or email sign-up.** Each person gets a private device link, which keeps joining to one tap and lets evaluators switch between people in the demo. Losing the link means asking the Admin to send it again.
- **Distance and travel times are estimates** from straight-line distance and typical speeds per mode, not live routing.
- **Settlement payments happen outside the app** (cash, UPI); the app records them and updates balances.
- **AI suggestions are optional.** Without a Gemini key, or when the AI is unavailable, Explore shows a Wikipedia summary instead, and everything else works the same.
- **The free hosting plan sleeps when idle**, so the first visit after a quiet period can take about a minute.

## Features

### Core requirements (Section 4)
| Requirement | How it's done |
|---|---|
| Create a trip (name, origin, destination, dates, currency) | Home → *Create a trip*. Origin and destination become the first and last stops. |
| Invite by link / join code | People tab: share link, copy link, **QR code**, 6-character code. Admin can regenerate the code. |
| Join any time, join time recorded | `joinedAt` is stored when someone joins. Admin can adjust it. |
| Mark left / inactive from a date | *Manage → Mark as left* (admin, or the member themself). |
| Roles: Trip Admin & Member | Admin manages members, settings, close/reopen, and can override the late-joiner rule. Admin rights can be shared with others. |
| Shared data, visible to all | Server-side state, with **real-time sync over Server-Sent Events** plus refresh-on-focus and 30 s polling as fallbacks. |
| Multi-stop route; add / edit / remove / **reorder** / insert in the middle | Route tab: "＋ stop here" between any two stops, ↑/↓ to reorder. |
| Travel mode per leg (car, bus, train, flight, bike, walk) | A dropdown on every leg. The mode is stored **per pair of stops**, so it always belongs to that journey. |
| Stop: arrival/departure, duration of stay, notes | Duration is calculated automatically from arrival and departure. |
| Expense: title, amount, category, date, payer, participants | Quick-add sheet from the floating ＋ button on every screen. |
| Equal & exact splits | Plus a third option: **weighted shares** (e.g. a couple = 2). |
| Late-joiner rule | See [below](#how-the-late-joiner--early-leaver-logic-works). |
| Fixed / pre-booked costs | Mark an expense as "📌 Fixed cost" and choose exactly who pays. Fixed costs are kept as entered even when someone leaves later. |
| Rounding always adds up | All money is stored as integer **paise**. See [rounding](#rounding). |
| Live balances at any point | Balances tab, plus a **time-travel slider** to see balances at the end of any day. |
| End-of-trip analysis | Total and per-person spend, category doughnut, day-wise bar chart, paid-vs-consumed chart and table, per-person category table, and the minimal settlement. |
| Responsive, modern UI | Mobile-first design with a bottom tab bar on phones, a consistent design system, skeleton loaders, empty states and friendly errors. |

### Edge cases (Section 5)
All of these are covered by `npm run e2e`, which runs against a live server:

| Scenario | Behaviour |
|---|---|
| Person joins mid-trip | Excluded by default from expenses dated before their join day. A member gets an error if they try to include them, including by moving an existing expense to an earlier date. Only the admin can. |
| Person leaves early | Can't be charged for expenses dated after their last day. Existing later equal or shares splits are re-split automatically. Exact splits and fixed costs are flagged for the admin to review. |
| Split among only some people | Only the selected participants get a share. |
| Payer is part of the split | Net = paid − own share, so your own share is never "owed to yourself". |
| Amounts that don't divide evenly | The leftover paise are handed out deterministically. The total always matches exactly. |
| Circular debts A→B→C→A | Only net balances are used, so a cycle cancels to **0 payments**. |
| Closed trip | Expenses, the route and membership (join/leave dates) are locked, so the final settlement can't change underneath anyone. Recording settlement payments still works. |
| Two people editing at once | Each trip's writes are serialised and use a version check (compare-and-swap with retry), so no write is lost. Editing a stale copy of an expense or stop returns `409` and the app reloads the latest version instead of overwriting. |
| New stop between two stops | Inserted by position (or `afterId`). Both new legs inherit the old leg's mode, and every client updates live. |
| Travel mode changed | Saved for that specific leg (`fromId>toId`) and shown to everyone. |

### Extra features ⭐
1. **Real-time collaboration**: Server-Sent Events push every change instantly. A green "live" dot shows the connection status.
2. **Interactive route map**: Leaflet and OpenStreetMap with numbered pins and legs coloured by travel mode.
3. **Place search with autocomplete**: geocoding through OpenStreetMap Nominatim, cached and rate-limited on the server. If it fails, you can still add a stop by name.
4. **Distance and travel-time estimates** for each leg and for the whole trip, based on the travel mode.
5. **"Explore" a stop**: places to visit, local food and tips from Google Gemini when `GEMINI_API_KEY` is set. Otherwise it falls back to a Wikipedia summary. This is for ideas only and is never used for money.
6. **Provably optimal debt simplification** (see below). The app shows "*3 payments instead of 6*".
7. **Record settlement payments** ("Mark paid") with undo. Balances update straight away, and payments can be recorded after the trip is closed.
8. **Balance time-travel slider**: see who owed whom at the end of any day.
9. **Weighted "shares" split**, in addition to equal and exact.
10. **Trip budget** with a progress bar.
11. **Spend per stop**: link an expense to a stop and see the total on the route.
12. **Activity feed**: who changed what, and when.
13. **Share the settlement**: copy it as text, share to WhatsApp, export CSV (expenses, per-person shares, balances, settlement), or print to PDF.
14. **QR-code invites** and the native share sheet on phones.
15. **Personal device links and identity switching**: open your trip on another device, and the admin can add friends who aren't on the app yet and send them their link later.
16. **Expense search and filters**: involving me, fixed costs, or by category.
17. **One-click demo trip** based on the Rajasthan scenario, dated so that "today" is Day 4, the day Neha joins.

## How the late-joiner / early-leaver logic works

Every member has `joinedAt` and an optional `leftAt`. For an expense dated `D`:

```
active(member, D)  ⇔  day(joinedAt) ≤ D  and  (leftAt is empty  or  D ≤ day(leftAt))
```

Both days count: you share the costs on the day you join and on the day you leave.

- **Default participants:** when you open the expense form or change the date, only members active on that date are pre-selected. Inactive members appear with a dashed outline marked *(not joined)* or *(left)*.
- **Enforced on the server** (`shared/logic.js → validateExpense`): if a non-admin includes someone who wasn't active, the request is rejected. The **Trip Admin may explicitly include them**, for example when Neha agrees to chip in for the hotel. The form then shows a warning that she was included by the admin. Later edits by members keep people the admin already included.
- **Leaving early:** marking someone as left on day `L` removes them from equal and shares expenses dated after `L` (non-fixed) and re-splits those among the rest. Exact-amount splits can't be re-split safely, so they're listed for manual review. Fixed / pre-booked costs are left as entered (they were booked for those people) but are listed for review, so the admin can remove the leaver if they're getting a refund.
- In the sample scenario, Neha joins on Day 4, so she pays ¼ of the scooter (₹300) and nothing towards the Day 2 dinner or the Jaipur hotel.

## How settlement works

1. **Net balance** per person = `paid − consumed + settlements sent − settlements received`, in integer paise. The nets always add up to exactly 0.
2. **Minimum number of payments.** Any set of debts can be settled in `(number of people with a non-zero balance) − (largest number of separate groups whose balances add up to zero)` payments, and no fewer. A **bitmask dynamic-programming** search finds that grouping exactly (it is exact for up to 18 people with a non-zero balance at once). Inside each group, the largest debtor pays the largest creditor, which uses `group size − 1` payments. Larger groups fall back to the greedy method.
   - Example: `A −500, B +500, C −300, D +300`. Plain greedy matching gives 3 payments; TripSplit finds the two independent pairs and gives **2**.
3. Circular debts disappear, because only net balances are used.
4. All of this is plain, deterministic code that is unit-tested and fuzz-tested. **No LLM is ever involved in money.**

### Rounding
Amounts are parsed from text straight into integer paise (`"1,000.01"` → `100001`), so no floating-point arithmetic is involved.
- **Equal:** `base = floor(total / n)`. The leftover `r = total − base·n` paise go one each to the first `r` participants, in member order. For example, ₹1000.01 split three ways is 333.34 + 333.34 + 333.33.
- **Shares:** largest-remainder method.
- **Exact:** the server rejects the expense unless the amounts add up exactly to the total. The form shows "₹X left to assign" as you type.

## Testing

69 automated tests run on every push (GitHub Actions):

- **Money logic** (`test/logic*.test.js`, `test/settlement.test.js`): rounding, all three split types, late-joiner and early-leaver eligibility, balances at any date, analysis totals, the demo scenario, and a seeded fuzz test. The settlement is checked against a **brute-force search on 400 random groups** to prove it always uses the minimum number of payments. 100% line coverage of `shared/logic.js`.
- **API integration** (`test/api.test.js`): starts a real server with a throwaway database and checks every Section 5 edge case, roles and permissions, route editing (insert in the middle, reorder, remove, all six modes), concurrent writes, closing the trip, settlement payments, CSV export, live updates, security headers and rate limits.
- **UI** (`client/src/**/*.test.jsx`): the expense form's late-joiner defaults and admin override, exact-split validation, keyboard access to the expense list, and dialog focus handling.

## Security

- Member tokens are random 24-character secrets, compared in constant time, sent only in the `Authorization` header (the live event stream is the one exception, because browsers can't set headers there). Tokens are never included in trip data sent to the browser.
- Every write is authorised on the server by role; invite codes only let someone join.
- Helmet security headers with a strict Content-Security-Policy (no inline scripts, no framing), `nosniff` and `no-referrer`.
- Per-IP rate limits on the API, trip creation, joining and place search.
- All input is validated and size-limited; trips have caps on members, stops, expenses and payments.
- AI and Wikipedia responses are treated as untrusted: only expected fields are kept, as plain text, and never used for money.
- No secrets in the repo; `npm audit` runs in CI.

## Accessibility

- Checked with **axe-core** on every screen and dialog (WCAG 2.1 A/AA): no violations.
- Fully keyboard-usable: dialogs trap focus, close on Escape and return focus; a "Skip to content" link; visible focus outlines.
- Proper labels and roles: toggle chips use `aria-pressed`, the split type is a radio group, errors are announced with `role="alert"`, the live-sync status is announced.
- Charts and the map have text descriptions; scrollable tables are keyboard-focusable.
- Colours meet 4.5:1 contrast; animations are turned off for people who prefer reduced motion.

## Performance

- The map and chart libraries load only when their tab is opened: the first screen downloads about a third of the JavaScript it used to (≈61 KB gzipped).
- Gzip compression; hashed assets are cached for a year, while `index.html` always revalidates so new deploys show up immediately.
- Live updates are coalesced, so a burst of changes triggers one reload, and polling runs only when the live connection is down.
- Expensive calculations are memoised in the UI; geocoding and stop insights are cached on the server.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + Vite, custom CSS design system (Plus Jakarta Sans), Chart.js (`react-chartjs-2`), Leaflet + OpenStreetMap, `qrcode` |
| Backend | Node.js 22+, Express, Server-Sent Events |
| Database | **PostgreSQL** (production, via `DATABASE_URL`, e.g. Neon/Supabase/Render). Falls back to Node's built-in SQLite for local development. Each trip is one JSONB document with a version column (optimistic concurrency). |
| Shared logic | `shared/logic.js`: one pure module used by the server (source of truth) and the client (instant previews) |
| Tests | `node:test` unit and API integration tests, Vitest + Testing Library for the UI, an end-to-end script for a live URL, GitHub Actions CI |
| Quality | ESLint (incl. `jsx-a11y` accessibility rules) + Prettier formatting, EditorConfig; Helmet, express-rate-limit, compression |
| Hosting | Render (one web service serves both the API and the built frontend). `render.yaml` included. |

### Project structure
```
shared/logic.js            money, eligibility, settlement and route maths (pure and deterministic, used by server and client)
server/index.js            entry point: connect to the database, start, shut down cleanly
server/app.js              Express app: security headers, compression, rate limits, routes, static client, errors
server/config.js           every limit, timeout, cache size and rate limit in one place
server/routes/             one file per area: trips, members, stops, expenses (+ payments), export, places (search + Explore)
server/lib/                http helpers, ids, auth, trip-document helpers, the read-modify-write `action` wrapper
server/services/           geocoding (OpenStreetMap) and Explore suggestions (Gemini / Wikipedia)
server/realtime.js         Server-Sent Events: live updates to every open device
server/store.js            Postgres / SQLite storage + serialised compare-and-swap writes
server/demo.js             pre-filled Rajasthan demo trip
client/src/pages/          Home, Join and Trip pages
client/src/tabs/           Route, Expenses, Balances, Summary, People
client/src/hooks/          useTripSync: live data for a trip (load, live updates, fallbacks, changes)
client/src/components/     dialogs and widgets; summary/ (charts, settlement, tables) and expense/ (split pickers + pure draft helpers)
client/src/**/*.test.jsx   UI tests
test/                      unit tests (money logic, settlement optimality) + API integration tests
scripts/e2e.mjs            edge-case checks against any running server, including the live deployment
.github/workflows/         CI: lint + format check, tests, build, audit, e2e
```

### Identity model
There are no passwords to make up. Creating or joining a trip issues a random **member token**, stored in the browser. The token is sent as a Bearer header, and every action is authorised on the server against the member's role. If you need the trip on another device, use **"My device link"**. Invite codes only let someone *join*; they can't be used to act as an existing member.

## Setup

Requires **Node.js 22.13 or newer**.

```bash
git clone https://github.com/Anirudh-lab/TripSplit.git && cd TripSplit
npm install
cp .env.example .env      # optional – everything works without keys
npm run build             # builds the React app into client/dist
npm start                 # http://localhost:3000  (SQLite at ./data/tripsplit.db)
```

To develop with hot reload: run `npm run dev` (API on :3000) and `npm run dev:client` (Vite on :5173, which forwards `/api` to the API).

Quality checks:
```bash
npm run check             # lint + format check + all tests + production build
npm run format            # auto-format the code with Prettier
npm test                  # server tests (unit + API integration) and UI tests
npm run coverage          # coverage report for the money logic
npm run e2e               # Section 5 edge cases against a running server (default http://localhost:3000)
npm run e2e -- https://<app>.onrender.com   # …or against the live site
```

### Environment variables
| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | **production: yes** | PostgreSQL connection string. Without it, SQLite is used, and on most free hosts that data is lost on every redeploy. |
| `PORT` | no | Set automatically by the host |
| `PGSSL` | no | `disable` for a local Postgres without SSL |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | no | AI suggestions under "Explore". Defaults to `gemini-3.5-flash-lite`, then tries `gemini-3.8-flash` and the latest Flash models if it is busy or unavailable. If the key is missing or the call fails, Wikipedia is used instead. |
| `RATE_LIMIT_MULTIPLIER` | no | Scales the per-IP rate limits (default `1`). Raise it if many evaluators share one network. |
| `VITE_GITHUB_URL` | no | Adds a GitHub link to the home page (read when the app is built) |

No secrets are committed. See `.env.example`.

## Deployment (Render + Neon, both free)
1. Create a free Postgres database at [neon.tech](https://neon.tech) and copy its connection string.
2. Push this repo to GitHub.
3. On [render.com](https://render.com): **New → Blueprint**, then pick the repo. `render.yaml` sets up the build and start commands.
4. Set `DATABASE_URL` (and optionally `GEMINI_API_KEY` and `VITE_GITHUB_URL`), then deploy.
5. Open `https://<app>.onrender.com/api/health`. It should report `"db":"postgres"`.

Railway or Fly.io also work: build with `npm ci --include=dev && npm run build` and start with `npm start`. Serverless hosts such as Vercel or Netlify are not a good fit, because live sync needs a long-running server.

## Open-source libraries and AI assistance used

- **Server:** Express, pg (PostgreSQL), Helmet, compression, express-rate-limit
- **Client:** React, React DOM, Vite (+ @vitejs/plugin-react), Chart.js, react-chartjs-2, Leaflet, qrcode
- **Quality:** ESLint (+ eslint-plugin-react, eslint-plugin-react-hooks, eslint-plugin-jsx-a11y, eslint-config-prettier), Prettier, Vitest, jsdom, Testing Library (react, user-event, jest-dom); axe-core was used for the accessibility audit
- **Services:** OpenStreetMap tiles, Nominatim geocoding, Wikipedia REST API, Google Gemini (optional, suggestions only)

Development was assisted by an AI coding assistant.
