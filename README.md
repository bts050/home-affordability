# home-affordability

A one-page calculator that shows two numbers side by side:

- **Lender max**: what a lender would likely approve under the standard 28/36 debt-to-income rule.
- **Fits your budget**: what your *take-home* pay can carry after living expenses, debts, savings and a cushion, including maintenance (which lenders ignore), with a check that closing costs and an emergency reserve still fit in your savings.

Plain HTML, CSS and JavaScript. No framework, no build step, no server. All math runs in the browser; nothing is stored or sent.

## Run it

Open `index.html` in a browser. That's it.

## Publish

The hosted copy is built, not served from the repo root: `npm ci && npm run build` writes `dist/` with minified JS and CSS,
HTML comments stripped, and only the files the page needs (no README, tests, tools or raw data).
GitHub Pages: `.github/workflows/deploy.yml` builds and publishes `dist/` on every push to `main` and after each weekly rate
run (Settings > Pages > Source must be "GitHub Actions"). Live at https://homebearing.app/ (custom domain set in Settings > Pages; the old github.io address redirects there). The readable sources in `js/` and `css/` are what you edit and what the tests run against.

The build also writes `robots.txt` and `sitemap.xml`. Visitor counts come from Cloudflare Web Analytics (no cookies, no
tracking of individuals, no query strings logged): set the repo variable `CF_BEACON_TOKEN` (Settings > Secrets and variables > Actions > Variables)
to the site token and the next deploy adds the beacon. Without it, no analytics script is included.

Add `?embed=1` to the URL to hide the page header for iframe embeds (the disclaimer stays).

**Partner branding.** The page has one look. To match a partner's brand, add URL parameters:
`?brand=Acme%20Home%20Advisors` puts the firm's name in the top bar in place of Home Bearing (with "Powered by Home Bearing"), `&accent=1f5fa8` sets the brand colour
(the Fits your budget card, buttons, tabs and the Fits your budget marks in charts; lighter and darker shades are mixed from it),
and `&bar=16202c` sets the top bar colour (default: a dark shade of the accent). Combine with `&embed=1` for an iframe. For a permanent copy, change `--comfy`
and `--brandbar` at the top of `css/theme.css` instead. Pick an accent dark enough for white text (4.5:1 contrast).
Wordmark options: `&sub=Wealth%20Group` adds a small spaced-caps second line under the name (and drops the letter tile), `&font=serif` sets the name
in Playfair Display, `&hi=38bcd4` colours that second line and a thin rule under the top bar, and `&logo=https://...` shows the partner's own logo image
(hosted on their site, never in this repo) in place of the tile and name. Partner logos and names stay out of this public repo.
Chart series colours and the gold "Limit" marks stay fixed because they carry meaning. Fonts are self-hosted in `fonts/`,
so the page makes no outside requests.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `tools/build.js` | Builds the minified `dist/` that gets hosted |
| `css/styles.css` | Base layout and styling |
| `css/theme.css` | The page's look, brand colour variables, font declarations |
| `fonts/` | Geist variable font (SIL Open Font License, license included) |
| `js/data.js` | State property tax, insurance and 2026 state income tax brackets, 2026 federal brackets, ZIP→state. Every figure has a source comment and is an estimate. |
| `js/rate.js` | Default mortgage rate and its "as of" date. Rewritten weekly by `.github/workflows/update-rate.yml` (runs `tools/update-rate.js`, Freddie Mac 30-yr average via FRED). Run it by hand from the Actions tab: "Update mortgage rate" > Run workflow. |
| `js/calc.js` | The math. Pure functions, no DOM. |
| `js/app.js` | Reads the form, fills defaults, renders the headline numbers and notes, input tabs |
| `js/county-tax.js` | Generated ZIP → county property tax table, loaded only when a ZIP is typed (rebuild: `python3 tools/build-county-tax.py` from `data-src/`) |
| `js/charts.js` | The four result cards: SVG charts (stacked bars, two waterfalls, Lender max vs Fits your budget by rate) and their table views |
| `tests/calc.test.js` | Unit checks for the math |

## Tests

```
node --test tests/*.test.js
```

Needs Node 18+. No packages to install.

## How the price is solved

All-in monthly cost at price `P` with down payment `D`:

```
cost = (P − D)·f  +  P·(tax + insurance + maintenance)/12  +  PMI  +  HOA
```

where `f` is the monthly P&I payment per $1 of loan. Setting cost equal to the budget and solving for `P` gives a closed form. PMI turns on below 20% down, which creates a jump in cost at `P = D / 0.20`; `solvePrice` in `js/calc.js` solves both branches and picks the right one (sometimes exactly 20% down). The comfortable price is then capped by cash on hand (if savings are entered) and by the bank max.

## Deploy (GitHub Pages)

Settings → Pages → Source: "Deploy from a branch", Branch: `main`, folder `/ (root)`.

## Before launch

- Re-verify every figure in `js/data.js` (marked `TODO(verify)` where weakest). State income tax is a flat approximation, not real brackets.
- Default mortgage rate (7.2%) is from Freddie Mac's weekly survey for Dec 3, 2026. Update it.
- Default spending split (50% living / 10% savings / 5% cushion of take-home) is a rule of thumb, not data.
