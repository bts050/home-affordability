# CLAUDE.md

Home Bearing: a one-page home affordability calculator, live at https://homebearing.app (GitHub Pages).
It shows "Lender max" (28/36 debt-to-income) next to "Fits your budget" (what take-home pay can carry after
spending, debts, savings, a cushion and maintenance). Plain HTML, CSS and vanilla JavaScript: no framework, no server.
This repo is public. Keep notes and commits to code; no business plans, customer names or secrets.

## Commands

- Tests: `node --test tests/*.test.js` (or `npm test`). Node 18+, no install needed.
- Build: `npm ci && npm run build` writes the minified hosted copy to `dist/` (esbuild, via `tools/build.js`).
  Run it before opening a PR that touches `index.html`, `css/`, `js/` or `tools/build.js`; CI runs it too.
- Run locally: open `index.html` in a browser. Edit the readable sources; never edit `dist/` (git-ignored).
- Rate updater dry run: `node tools/update-rate.js --dry-run`.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The page. Loads `css/styles.css`, `theme.css`, `redesign.css`, `modern-pro.css` in that order, then `js/rate.js`, `data.js`, `calc.js`, `charts.js`, `app.js`. |
| `css/theme.css` | Brand color variables (`--comfy`, `--brandbar` and shades mixed from them), fonts |
| `css/modern-pro.css` | The current "modern professional" look, layered last |
| `js/calc.js` | The math. Pure functions, no DOM; `solvePrice` solves the price in closed form (two PMI branches). Covered by `tests/calc.test.js`. |
| `js/data.js` | Dated reference data: state property tax, insurance, 2026 federal and state income tax brackets, ZIP to state. Every figure has a source comment. |
| `js/rate.js` | Default mortgage rate and "as of" date. Rewritten by the weekly job; don't hand-edit except to fix it. |
| `js/county-tax.js` | Generated ZIP to county property tax table, loaded only when a ZIP is typed. Do not edit by hand. |
| `js/app.js` | Form, defaults, URL params, headline numbers, notes, tabs |
| `js/charts.js` | Result cards: SVG charts and their table views |
| `tools/build.js` | Builds `dist/`: minifies, adds `?v=` cache stamps, writes `robots.txt` and `sitemap.xml`, adds the analytics beacon only if `CF_BEACON_TOKEN` is set |
| `tools/update-rate.js` | Fetches the Freddie Mac 30-yr rate (FRED `MORTGAGE30US`, fallback Freddie's PMMS CSV) |
| `tools/build-county-tax.py` | Rebuilds `js/county-tax.js` from `data-src/` (`python3 tools/build-county-tax.py`) |
| `data-src/` | Raw inputs for the county table (Census ACS county rates, GeoNames ZIPs; both CC BY 4.0) |
| `fonts/` | Self-hosted Geist (OFL) |
| `.github/workflows/deploy.yml` | On push to `main` (and after the rate job): tests, build, publish `dist/` to Pages |
| `.github/workflows/update-rate.yml` | Weekly rate update and commit (Thursday, Friday catch-up); on PRs it runs tests, build and a dry run |

## Rules

- **Privacy:** all math runs in the browser. User inputs never leave it: no cookies, no storage of inputs, no
  requests carrying user data, no outside requests at all (fonts are self-hosted). The only third-party script is the
  cookieless Cloudflare Web Analytics beacon, added at build time only when repo variable `CF_BEACON_TOKEN` is set.
  No location detection.
- **No ads**, and nothing (affiliate links etc.) that could influence the numbers.
- **Partner branding is runtime only:** URL params `?brand`, `sub`, `font=serif`, `accent`, `bar`, `hi`, `logo`, plus
  `embed=1` to hide the header. Never commit a partner's name, logo, colors or demo link. Use generic examples
  like `Acme Home Advisors`.
- **Look:** Geist font, modern-pro styling. Chart palette: loan costs (P&I, PMI, down payment, closing) in shades of
  the brand accent; property tax and insurance in fixed teals; maintenance brown; gold only for the "Limit" marks.
  Series colors and gold carry meaning, so branding must not change them.
- **Data:** every figure in `js/data.js` keeps a source and date comment. Mortgage rate refreshes weekly by the job.
  Property tax (county table and state fallback) is refreshed by hand once a year when the new ACS 5-year release is out.
- Don't add a copyright line or a Terms of Use page (declined by the owner).
- Keep `README.md` in step when commands, files or URL params change.
- Don't merge PRs without the owner's OK.
