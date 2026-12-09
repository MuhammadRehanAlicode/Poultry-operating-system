# PoultryOS

Poultry farm management prototype for client presentation. It runs entirely in the browser: no backend, no database server, no API.

**All farms, people, records and figures in it are fictional demo data.**

## Open it

Double-click `dist/PoultryOS.html`. It is one self-contained file, works offline, and needs a current Chrome, Edge, Firefox or Safari.

On first screen you are signed in as **Owner**. Use the avatar menu to sign out and pick another demo profile.

## Develop

    npm install
    npm run dev           # Vite development server
    npm run build         # Vite production build into dist/
    npm run build:single  # one-file build: dist/PoultryOS.html

Note: `dist/PoultryOS.html` was produced with `build:single` (esbuild + the Tailwind compiler). The Vite commands and the version ranges in `package.json` have **not** been run, so expect to confirm them on the first install. `npm run build` replaces the contents of `dist/`, so keep a copy of the one-file build.

## Modules

Dashboard, Farms and sheds, Flocks, Daily operations, Broiler, Layer, Breeder, Hatchery, Feed, Health and veterinary, Inventory, Purchases, Sales and customers, Finance and accounting, Employees, Maintenance, Reports (20), Tasks and notifications, Users and permissions, Settings.

## Suggested 10-minute demonstration

1. Dashboard: change farm and date range at the top.
2. Daily operations: record mortality and feed; birds and feed stock update.
3. Sales: create an egg invoice with part payment, print it, record a payment, return some items.
4. Finance: show profit and loss, receivables and flock profitability.
5. Reports: filter, export to CSV, print.
6. Users: preview the app as Farm Worker.
7. Settings > Data management: **Reset demo data** to return to a clean start.

## Structure

    src/
      components/   common, layout, forms, tables, charts
      features/     reusable CRUD, invoices, stock, egg records
      pages/        one folder per module
      services/     store.js (persistence), calculations.js, alerts.js
      data/seed/    demo data, generated relative to today's date
      context/ hooks/ lib/ utils/ constants/ routes/ styles/

Stock, bird numbers, balances, finance totals and alerts are calculated from source records, not stored, so linked screens stay consistent. A backend would mainly replace `services/store.js` (writes are synchronous today, so screens would need loading and error handling).

## How money is counted

Sales are income on the invoice date. Feed, medicine and vaccines are expensed when used, and chicks at placement. Stock purchases show in payables and the cashbook rather than directly as expense. Have an accountant confirm this basis before relying on it.

## Limits of this prototype

- Data is stored in LocalStorage, in one browser on one device. Export a backup under Settings > Data management. IndexedDB is not used.
- Sign-in and role permissions are simulated. They are **not** security.
- Urdu covers navigation, headline labels and common actions, with right-to-left layout. Forms and reports stay in English.
- It does not diagnose disease or recommend treatment. Health records and recommendations must be reviewed by a qualified veterinary professional.
- The broiler growth curve is illustrative, not a breed company standard.
- There are no automated tests in the package.

## Differences from the requested stack

Some libraries could not be installed where this was built, so small local replacements are used:

| Requested | Used instead |
|---|---|
| Vite (for the delivered build) | `scripts/build.mjs` (esbuild + Tailwind) |
| React Router DOM | `src/lib/router.jsx` (hash routing) |
| Recharts | `src/components/charts/Charts.jsx` (SVG) |
| React Hook Form | `src/lib/form.js` with Zod |
| date-fns | `src/utils/date.js` |
| lucide-react | `react-icons/lu` (the same Lucide icons) |

React, Tailwind CSS and Zod are used as requested. The bundled Inter font is under the SIL Open Font License.
