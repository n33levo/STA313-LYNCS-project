# LYNCS

**Special schools and social assistance across Ontario**

Where are the selected specialised schools, and how do OW and ODSP caseloads vary across Ontario's covered metropolitan areas?

Choose two places, compare their caseloads and follow a category through the history. School locations provide geographical context; the files do not link pupils to assistance cases.

## Run

Open `site/index.html`, or serve `site/` locally. No build step or server-side R is needed.

```sh
Rscript analysis/run.R
python3 -m http.server 8000 --directory site
```

The R script needs **ggplot2, jsonlite and sp**. It checks the source data, saves nine figures and exports the values used by the webpage. Downloads and rough work stay in `scratch/`.

[Published page](https://n33levo.github.io/STA313-LYNCS-project/) · [Findings and remaining checks](analysis/findings.md)

## Views

- **Places:** drag or zoom the school map; compare caseloads across 15 areas. Empty school selections explain the filters and offer matching entries elsewhere.
- **Cases:** paired 100-case grids for family type, age, family size or time on assistance.
- **Change:** linked histories and the categories behind a change in total cases.
- **Population:** how area rankings change when counts are divided by population. Exploratory until assistance boundaries are confirmed.
- **Context:** income comparisons, disability estimates with confidence intervals, and OW/unemployment histories.

## Data

Three [course files](https://github.com/mjmoon/sta313-project-datasets/tree/064cf60c13e7ddfbd20c5cbfd1ec220bec200d92): school information, Ontario Works (OW) and Ontario Disability Support Program (ODSP) case characteristics. School years run from 2017–2018 to 2024–2025; assistance snapshots run from March 2003 to March 2026.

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
│   └── vendor/            Local D3 library
├── development-plan.md    Earlier report draft
├── .github/workflows/     Manual GitHub Pages deployment
└── scratch/               Source downloads and rough work; ignored
```

Review changes through a PR. After merging, run the Pages workflow to publish `site/`.
