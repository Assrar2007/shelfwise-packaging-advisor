# Shelfwise — SIH problem statement 26236

A local-first, evidence-aware packaging decision workspace for food processors, farmers, startups, and researchers. Record a product and its storage conditions, compare packaging structures, see what evidence is missing, and plan what must be validated.

It is a static JavaScript app with no runtime dependencies, API keys, accounts, or server-side storage.

> **Decision support only.** Shelfwise does not confirm compatibility, food safety, regulatory status, or shelf life. Expert review and package trials are required before real-world use.

## Run locally

Requires Node.js 20 or newer.

```powershell
npm start
```

Open <http://127.0.0.1:4173>. Set `PORT` to use another port.

```powershell
npm test
npm run check
```

`npm test` runs the Node test suite. `npm run check` syntax-checks every file in `src`, `tests`, and `scripts`.

## Pages

| Page | What it does |
| --- | --- |
| **Overview** | Counts from saved data, scenarios to continue, recent activity, data status, and labeled example inputs |
| **New recommendation** | Product form, review step, and an explained demo shortlist |
| **Material library** | Search, filter, sort, material details, selection for comparison, and user-entered records |
| **Compare lab** | Two to four structures side by side, with ranking reasons, trade-offs, caveats, gaps, and “what would change this comparison?” |
| **Scenarios** | Search and filter saved work; open, edit, rename, duplicate, delete, and export; what-if ranking |
| **Validation planner** | Checklist generated from missing product and material data, with status and notes per scenario |
| **Evidence & data** | Field-by-field catalog quality, provenance filters, and a source register |
| **Insights** | Charts computed only from saved scenarios and catalog fields |

Every page and saved record has its own URL hash, so back, forward, refresh, and bookmarks work in the same browser.

## Demo walkthrough

1. On **Overview**, choose **Fresh produce** under “Try an example”. The inputs are made up and editable. Choose **Review profile**, then **Generate shortlist**.
2. Read the limits and ranking reasons, then choose **Compare selected**.
3. In **Compare lab**, change the materials, read what would change the comparison, and choose **Save comparison**.
4. Choose **Plan validation** on an option. Set a status and add a note. Try changing the scenario's temperature later: affected steps ask you to check them again.
5. In **Evidence & data**, choose **Add source** and cite a document. The material stays “Illustrative · unverified”.
6. In **Material library**, add a record, select it with another material, and open both in **Compare lab**.
7. Open the scenario in **Scenarios** and download the JSON or HTML report. Then see **Insights**.

## Data integrity rules

- **The bundled catalog is illustrative.** Its seven records have no measured thickness, OTR, WVTR, cost, food-contact, sealability, mechanical, or end-of-life data. Their qualitative tendencies are made up so the ranking can run.
- **Ranking points are heuristic.** They are not probabilities, performance, or suitability scores. Temperature, pH, cost, recyclability, and local availability are recorded but not scored.
- **What would change** re-runs the same heuristic with placeholder moisture and fat readings to test whether the order moves. The readings are not estimates.
- **User-entered records are never ranked**, because they have no prototype tendencies. Numeric values need a unit and an origin note; OTR and WVTR also need test conditions.
- **Citations never verify a record.** A verified state needs an exact grade, a dated source, values with units and test conditions, and a named review. No record qualifies, and the app has no screen for granting that state.
- **Checklist status is user-entered.** Exports mark every item as not independently verified. Progress is stored per material, so work on one structure does not count for another.
- **No predictions.** There is no shelf-life, spoilage, safety, or gas-setpoint output, and no machine-learning model.

## Local data

| Key | Storage | Contents |
| --- | --- | --- |
| `shelfwise-scenarios-v1` | `localStorage` | Profiles, comparison choices, validation plans, and copies of any user-entered materials used |
| `shelfwise-user-materials-v1` | `localStorage` | User-entered material records |
| `shelfwise-sources-v1` | `localStorage` | Source citations |
| `…-recovery` | `localStorage` | Unreadable data set aside before a save |
| `shelfwise-session-v1` | `sessionStorage` | The unsaved shortlist and selections, until the tab closes |

- Scenarios saved by the earlier version still open, and are upgraded the next time data is saved.
- Damaged records are skipped, reported in a banner, and copied to the recovery key before anything overwrites them. You can download or remove them.
- A scenario keeps the version of a user-entered material it was saved with. If the library record is edited or deleted, the comparison says so.
- Duplicating a scenario copies its profile and comparison, but not its validation progress.
- Reports are built when you export them, using the saved scenario and the citations currently on the device.
- Clearing site data deletes everything. There is no sync, backup, or import.

## Code layout

```text
src/app.js          State, routing, events, and workflows
src/router.js       Page list and URL parsing
src/views/          One module per page; each returns HTML
src/ui/             Shared HTML helpers and dialogs
src/lib/            Ranking, comparison, evidence, planning, insights, storage, reports
src/data/           Bundled illustrative catalog
tests/              Logic, persistence, export, and page-rendering tests
```

Views and exports escape all user-provided text.

## Prototype limitations

- There is no verified material data, so results cannot support a real packaging specification.
- There is no reviewer sign-in or approval workflow. Citations are not opened or checked, only validated for format and required metadata.
- User-entered values can be compared but do not affect the ranking.
- JSON exports cannot be imported.
- Reports are HTML or JSON. Use the browser's print dialog for PDF.
- Browser workflows are checked manually; the automated tests do not drive a browser.

Before commercial use, replace the demo records with dated primary sources for each exact grade and finished structure, and complete package trials with qualified packaging, food-safety, and regulatory review.

## Offline use and deployment

The app makes no data requests. Typography loads from Google Fonts when online and falls back to system fonts offline. There is no service worker, so the files must be served locally or already loaded.

Publish `index.html`, `styles.css`, and `src/` to any static host over HTTPS; paths are relative, so a subfolder works. The included Node server is for local development only.
