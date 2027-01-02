# Shelfwise

A packaging decision workspace for food processors, farmers, startups and researchers: describe a product, get a shortlist of packaging structures, compare them, and plan what still has to be tested.

Built for Smart India Hackathon, problem statement 26236.

**Live demo:** https://assrar2007.github.io/shelfwise-packaging-advisor/

> **Decision support only.** Shelfwise does not confirm compatibility, food safety, regulatory status or shelf life. Expert review and package trials are needed before real use.

## Why

Choosing packaging for a food product means weighing moisture, fat, storage, transport and shelf life against barrier, strength and cost. Small producers rarely have verified material data to hand, and guesses get treated as facts. Shelfwise keeps the reasoning visible: why an option ranked where it did, which data is missing, and what has to be validated before anyone relies on it.

## What you can do

- **New recommendation:** enter a product profile (commodity, category, storage temperature and humidity, transport, target shelf life, and optional moisture, fat and pH), review it, and get an explained shortlist.
- **Compare lab:** put two to four structures side by side with ranking reasons, trade-offs, caveats, gaps, and "what would change this comparison?".
- **Validation planner:** get a checklist built from the missing product and material data; set a status and notes per step. Change the scenario later and affected steps ask to be rechecked.
- **Material library and Evidence & data:** browse the catalog, add your own material records, cite sources, and see field-by-field data quality.
- **Scenarios:** save, rename, duplicate, delete and export your work as JSON or an HTML report.
- **Overview and Insights:** counts, recent activity, example inputs to start from, and charts built only from saved scenarios.

Every page and saved record has its own URL hash, so back, refresh and bookmarks work.

## How it works

- `src/lib/recommendation.js` turns the profile into needs (moisture barrier, gas exchange, strength, oil and light barrier) and scores each material's tendencies against them. The points are heuristic, not probabilities or suitability scores.
- The bundled catalog (`src/data/materials.js`) has seven illustrative structures, from LDPE film to aluminium foil laminate. They have no measured thickness, OTR, WVTR, cost or food-contact data; their tendencies are made up so the ranking can run.
- User-entered materials can be compared but are never ranked. Citations never mark a record as verified, and the app has no screen that grants that state.
- No predictions: no shelf-life, spoilage or safety output, and no machine-learning model.
- Everything is stored in the browser (`localStorage`, plus `sessionStorage` for the unsaved shortlist). Damaged records are set aside under a recovery key, not overwritten.

## Tech stack

Plain JavaScript (ES modules) · HTML · CSS · localStorage · a small Node static server. No runtime dependencies.

## Run locally

Needs Node.js 20 or newer.

```bash
npm start        # serves on http://127.0.0.1:4173 (set PORT to change)
npm test         # Node test suite
npm run check    # syntax-checks src, tests and scripts
```

To deploy, publish `index.html`, `styles.css` and `src/` to any static host over HTTPS. Paths are relative, so a subfolder works. The Node server is for local use only.

## Project layout

```
src/app.js      state, routing, events and workflows
src/router.js   page list and URL parsing
src/views/      one module per page
src/lib/        ranking, comparison, evidence, planning, insights, storage, reports
src/data/       bundled illustrative catalog
tests/          logic, persistence, export and page-rendering tests
```

## Status and limits

This is an SIH prototype.

- No verified material data, so results cannot support a real packaging specification.
- Temperature, pH, cost, recyclability and local availability are recorded but not scored.
- No sign-in or reviewer approval. Citations are checked for format only, not opened.
- JSON exports cannot be imported back, and there is no sync or backup. Clearing site data deletes everything.
- Fonts load from Google Fonts when online and fall back to system fonts offline. There is no service worker.
- Browser flows are tested by hand; the automated tests do not drive a browser.

Before commercial use, the demo records would need replacing with dated primary sources for each exact grade, plus package trials with packaging, food-safety and regulatory review.

## Author

Mohammed Assrarullah ([@Assrar2007](https://github.com/Assrar2007)), B.Tech AI & Data Science, BSA Crescent Institute, Chennai.
