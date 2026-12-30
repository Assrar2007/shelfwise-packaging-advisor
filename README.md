# Shelfwise — SIH problem statement 26236

A static, evidence-aware packaging decision-support prototype for the Ministry of Food Processing Industries. It runs locally without paid services, API keys, a database, or installed dependencies.

## Run locally

Requires Node.js 18 or newer.

```powershell
npm start
```

Open <http://127.0.0.1:4173>. To run checks:

```powershell
npm test
npm run check
```

The local server serves files from this directory only. Saved scenarios live in the browser's local storage and do not sync to a server.

## SIH demonstration path

1. Choose **Start a recommendation**, then **Load explicit demo profile**. The fresh-fruit example includes a respiration-rate input; every demo assumption remains editable.
2. Review the profile and generate the shortlist. Compare the preselected three materials, inspect each explanation and data gap, and open the provisional MAP panel.
3. Confirm that missing moisture/fat/pH readings, illustrative material data, absent OTR/WVTR test conditions, and lack of supplier evidence are called out. No equilibrium gas range is fabricated.
4. Save the scenario on this device and export a JSON or print-ready HTML report containing the profile, ranked options, selected comparison, evidence status, warnings, and validation requirements.

## Data, scoring, and limitations

The bundled catalog is a small **illustrative demo dataset**, not verified supplier or public-standard data. Its qualitative demo tendencies exist only so the deterministic ranking flow can be exercised. Thickness, OTR, WVTR, test conditions, costs, source dates, food-contact status, sealability, mechanical-property evidence, local availability, and sustainability claims are not supplied. No material performance, compliance, recyclability, compostability, price, or availability is asserted.

Application-scope tags provide a coarse shortlist filter, not a tested compatibility finding. Ranking points and reasons compare prototype tendencies against profile cues; they are not probabilities, validated suitability scores, or measured performance. Cost, local availability, and end-of-life priorities are surfaced as data gaps instead of scored.

There is no labeled shelf-life dataset or validated respiration/permeability model. Scenario views compare assumptions without estimating shelf-life days, spoilage, or safety. Fresh-produce MAP guidance is provisional and displays no gas setpoint. Actual equilibrium depends on cultivar, maturity, product/package mass, package geometry and film area, measured respiration, permeability, temperature history, and sealing conditions.

Before commercial use, replace demo records with dated primary technical or supplier sources for the exact material grade and finished structure; include property units and test conditions, regional cost/availability evidence, food-contact references, and specific end-of-life evidence. Require package trials and qualified packaging, food-safety, and regulatory review.

Typography uses Google Fonts when online (`DM Sans` and `Playfair Display`); system sans-serif and Georgia fallbacks work offline. The core workflow makes no network requests for data or inference.

## Deployment

No hosting configuration existed in the empty starter workspace. The app is a static site: publish the repository root (`index.html`, `styles.css`, `src/`) to any static host that serves modules over HTTPS. No build step or secrets are required. The included Node server is for local development only; do not treat it as a production deployment service.
