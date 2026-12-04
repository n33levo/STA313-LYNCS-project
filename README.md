# LYNCS

**Special schools and social assistance across Ontario**

Where are the selected specialised schools, and how do OW and ODSP caseloads vary across Ontario's covered metropolitan areas?

Choose two places, compare their caseloads and follow a category through the history. School locations provide geographical context; the files do not link pupils to assistance cases.

## Run

[Open the PR #3 preview](https://n33levo.github.io/STA313-LYNCS-project/preview/pr-3/) to review the changes in your browser. No local setup is needed. Site changes pushed to `han/edit-narrative` refresh the preview; the main site stays at its usual address.

From the repository folder, run:

```sh
python3 -m http.server 8000 --directory site
```

Open [localhost:8000](http://localhost:8000). The data exports are included; no R rebuild is needed to preview the site.

To rebuild the data, run `analysis/run.R`, `analysis/site.R`, `analysis/research.R` and `analysis/schools.R` with Rscript, in that order. They need **ggplot2, jsonlite and sp**. Downloads and rough work stay in `scratch/`.

[Published page](https://n33levo.github.io/STA313-LYNCS-project/) · [Findings and remaining checks](analysis/findings.md)

## Views

- **Schools:** map and directory for the selected areas. The latest location view automatically includes 17 separately dated hearing-support sites across seven boards. A side panel explains the school–household policy connection.
- **Schools & cases:** ODSP or OW cases per 1,000 residents in all 15 areas beside the number of named specialised schools, using the June that ends the chosen school year. An area-level pairing; pupils are not linked to cases.
- **Cases:** programme and quarter controls, paired proportion grids and optional comparisons across all 15 areas.
- **Change:** quarterly histories, one chart of category changes and population rankings. Population uses separate June controls.
- **Context:** income, disability, OW/unemployment and provincial spending, including a ten-year history.
- **Ask next:** a comparison summary, evidence to request and a link that saves the selection.

Figures animate once and stop at their final values. The history has pause, speed and quarter controls; Replay starts another run. Expand opens a larger figure with its labels and sources. Tables open as snapshots. Escape returns to the page, and reduced-motion preferences are respected.

## Data

[Course files](https://github.com/mjmoon/sta313-project-datasets): school information and OW/ODSP case characteristics, including provincial totals for the spending check. School years run from 2017–2018 to 2024–2025; assistance snapshots run from March 2003 to March 2026.

The [Ministry authority registry](https://data.ontario.ca/dataset/school-board-and-school-authority-contact-information) identifies six hospital-board schools alongside the provincial/demonstration group. Course coordinates are unchanged. CCJL's two institutions supplement the latest view with labelled external records and a 2023 geocoded point. This is not a complete inventory of special education provision. [Public Accounts](https://data.ontario.ca/dataset/public-accounts-ministry-statements-and-schedules) and [ODSP policy rules](https://www.ontario.ca/document/ontario-disability-support-program-policy-directives-income-support/22-who-eligible) supply the spending and household examples; [research.md](analysis/research.md) records their limits.

Statistics Canada sources now used:

| Source | Use |
| --- | --- |
| [2021 CMA boundaries](https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/6) and [Ontario outline](https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/0) | Assign school coordinates to areas and draw the map. |
| [Population, 17-10-0148-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710014801) | June cases divided by July 1 population, 2003–2025. |
| [Low income, 11-10-0018-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1110001801) | Compare annual low-income percentages with case composition, 2003–2023. |
| [Disability, 13-10-0750-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1310075001) | 2017/2022 survey estimates, confidence intervals and caution flags. |
| [Unemployment, 14-10-0459-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410045901) | Monthly three-month moving averages alongside OW histories from 2011. |

A case represents one person or a family unit. School entries can share a location. Population ratios depend on compatible boundaries; disability estimates cover people aged 15 and over in private dwellings. Ottawa's combined Ontario/Quebec disability estimate is excluded. These comparisons cannot establish service adequacy or unmet need.

## Files

```text
web/
├── analysis/              R scripts and findings.md
│   └── figures/           Nine analysis figures
├── site/                  HTML, CSS and JavaScript
│   ├── data/              R exports for the webpage
│   └── vendor/            Local D3 and Leaflet libraries
├── development-plan.md    Earlier report draft
├── .github/workflows/     Manual GitHub Pages deployment
└── scratch/               Source downloads and rough work; ignored
```

Review changes through a PR. The Pages workflow publishes `main` at the root and the open PR #2 at `preview/pr-2/`. It runs on site changes to either branch, or manually. Once PR #2 closes, the next deployment removes its preview.
