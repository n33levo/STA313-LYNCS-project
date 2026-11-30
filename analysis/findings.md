# Findings

Rebuild from `web/` with `Rscript analysis/run.R`. Requires ggplot2, jsonlite and sp.

## What the comparisons show

- **Different histories:** ODSP cases rose by 3,589 in London and 310 in Brantford between March 2015 and March 2025. Single cases without children account for 2,993 and 492 of those changes.
- **Different age patterns:** OW cases fell by 1,330 in London over the same period. Cases with applicants aged 24 or younger fell by 1,434, while those aged 55 or older rose by 205. These are changes between snapshots, not movements of individual people.
- **Population matters:** Toronto has 117,149 ODSP cases in June 2025, the largest count. Using July 1 population, its exploratory ratio is 16.5 cases per 1,000 residents, the lowest of the 15 areas. Thunder Bay has 4,913 cases and 36.7 per 1,000, the highest ratio. This comparison assumes the assistance areas match the population areas; that assumption remains unconfirmed.
- **Income context:** in 2023, the low-income percentage is 19.2% in London and 19.6% in Brantford. Their single-parent shares of the average quarterly ODSP caseload are 8.9% and 11.9%. Similar area income figures can accompany different case compositions.
- **Disability uncertainty:** the 2022 estimates are 29% in London (95% interval 25–35%) and 33% in Brantford (24–44%, flagged for caution). The intervals overlap; the point estimates alone do not establish an area difference.

- **Unemployment and assistance:** from June 2019 to June 2020, London's unemployment rate rose from 5.0% to 11.6%, while OW cases fell from 12,467 to 11,469. Brantford's rate rose from 5.2% to 13.7%, while cases fell from 2,047 to 2,001. The files show that these measures can move differently, but do not explain why.

## Data and checks

| Source | Extract and checks |
| --- | --- |
| Course school file | 138 selected school-year entries; 2024–2025 has 16 entries at five reported coordinates. |
| Course OW and ODSP files | 2,790 rows; 15 areas × 93 quarters × two programmes. Four complete partitions: family type, family size, applicant age and consecutive months on assistance. |
| Population, 17-10-0148-01 | 375 area-years, 2001–2025. All ages and genders; Ottawa uses its Ontario portion. |
| Low income, 11-10-0018-01 | 360 area-years, 2000–2023. After-tax Census Family Low Income Measure; all persons, all family types. |
| Disability, 13-10-0750-01 | 30 estimates, 2017/2022, with confidence limits and flags. 14 matched areas plus Belleville. Ottawa's combined Ontario/Quebec estimate is excluded. |
| Unemployment, 14-10-0459-01 | 2,850 area-months, January 2011–October 2026. Seasonally adjusted three-month moving averages, with standard errors. The webpage stops at March 2026 to match assistance coverage. |

- Duplicate keys, non-negative counts, percentage ranges and category totals are checked in R. All four case partitions sum exactly to their area/programme/quarter total.
- School coordinates are assigned with full 2021 polygons, including holes. Only the displayed map is simplified. London, Brantford and Toronto each have four latest-year school entries; Belleville's four are outside assistance coverage. Ten earlier entries lack coordinates and remain available in the list.
- Independent Python calculations compared every exported case row, external estimate, confidence limit, standard error, flag, population ratio and rank with the original files. A separate spatial test checked all 138 school entries.
- Annual income comparisons divide the mean of four category counts by the mean of four total counts. They use the same calendar year and require all four quarters. Counts are not annual unique recipients.
- The 690 exploratory population ratios pair June 30 cases with July 1 population of the same year. They are cases per 1,000 residents, not the percentage of residents receiving assistance. Population uses 2021 boundaries; the assistance boundary vintage is unknown.

## What changed in the design

- **Connected comparisons:** choose two areas and a case category. The area list, equal-sized 100-case grids, histories and category changes follow the same selection. School filters remain separate because there is no pupil-to-case link.
- **Visible controls:** programme, date, both places and reset are labelled. School filters sit beside the map. Income, disability and unemployment show their own dates and definitions.
- **A new comparison:** the population view connects each area's count ranking to its exploratory population-adjusted ranking. Equal-sized case grids then show whether the composition differs as well as the scale.
- **Why these marks:** aligned bars and positions support comparisons; identical grids prevent large caseloads dominating composition. History lines share axes, with colour and line style distinguishing places. Disability intervals keep uncertainty visible. Rank lines show ordering, so exact values are printed beside them.
- **Trade-offs:** grids need labels for precise differences. Rank positions hide distance between values. Historical boundaries and different survey populations limit comparisons. A shared map does not establish a link between school provision and assistance.

## Figures

1. School entries and reported locations.
2. March 2025 caseloads on shared count scales.
3. All-area histories, March 2003 = 100.
4. Family composition in March 2025.
5. Applicant-age contributions to the 2015–2025 change.
6. June 2025 ODSP rankings by count and exploratory population ratio.
7. Disability estimates with confidence intervals, 2022.
8. Income and single-parent case shares, 2023.
9. OW and unemployment histories on aligned dates.

## Before release

- Ask Tengyuan and Zeyu to review the calculations and geography. Confirm the assistance boundary definition before presenting population ratios as established comparisons.
- Ask Han and Shaurya to try selecting two areas, changing a category and reading the resulting history without the report. Check whether each view answers its stated question.
- Review the local webpage and PR description before opening the PR. Deployment follows the agreed review.
- The course final product, demo and individual reflections are due 7 December. The detailed final-submission instructions are not in the local parts folder; check them before packaging the submission.

## Sources

- [Course snapshot](https://github.com/mjmoon/sta313-project-datasets/tree/064cf60c13e7ddfbd20c5cbfd1ec220bec200d92)
- [2021 CMA boundaries](https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/6/query?where=PRUID%3D%2735%27%20AND%20CMAUID%20IN%20%28%27505%27,%27521%27,%27529%27,%27532%27,%27535%27,%27537%27,%27539%27,%27541%27,%27543%27,%27550%27,%27555%27,%27559%27,%27568%27,%27580%27,%27595%27%29&outFields=CMAUID,CMANAME,PRUID&outSR=4326&f=geojson&geometryPrecision=6)
- [Ontario outline](https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/0/query?where=PRUID%3D%2735%27&outFields=PRUID,PRNAME&outSR=4326&f=geojson&maxAllowableOffset=0.01&geometryPrecision=5)
- [Population](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710014801)
- [Low income](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1110001801)
- [Disability](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1310075001)
- [Unemployment](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410045901)

Source fingerprints (MD5):

```
scratch/ont-school-demo-info.csv 17d2d65d2e2d400d61ca866264cd9997
scratch/ont-sa-characteristic-ow-cma.csv d17181a60dc6b39de54c2f941b9e9158
scratch/ont-sa-characteristic-odsp-cma.csv c7457733802ca352197704c3299069fb
scratch/cma-boundaries.geojson d3476b403c638651a34e2e93c158a0b9
scratch/ontario-outline.geojson 4d4513eb26f430dbf1b501c2fb0561fb
scratch/17100148-eng.zip 42fd2efbc34e053500f0e87cb351ec68
scratch/11100018-eng.zip 33f39bb220ff7d639c45c24b54ea19c0
scratch/13100750-eng.zip e95b81efb9b4ef4e654a08e02d0f9114
scratch/14100459-eng.zip c4f27d7400eb84f70bc79bc74db7bc16
```

Run with R version 4.6.2 (2026-10-29) and ggplot2 4.0.3
