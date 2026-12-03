# Schools, families and public spending

The connection is that a family can receive household assistance while a child attends a publicly funded specialised school. ODSP's dependent-child rule explicitly covers government-funded boarding schools, including schools for the deaf. The child remains in the benefit unit while away. School provision and household support can therefore run alongside one another.

This supplies a documented policy connection. It does not identify which pupils belong to the families in the caseload files. The area comparisons describe caseloads; the family example explains a rule; the spending view records expenditure. They answer different parts of the question without treating one as evidence for another.

## What the site shows

Keep the existing map and linked comparisons. Introduce the school–household connection before the example, then let the reader choose an area, programme, category and period. Single parents are useful for explaining the sole-parent supplement, but other categories remain available.

The main page remains `site/index.html`, with its Ontario map, proportion grids, histories, population rankings and context charts. The research now feeds that same five-step guide:

| View | What it answers | Visual |
| --- | --- | --- |
| Step 2: case composition | Is the pair's difference unusual across the covered areas? | The original grids and an expandable 15-area heatmap, using the same 0–100% scale across categories. |
| Step 3: change | Do counts, shares and population ratios tell the same story? | Histories and the rank bridge, with downward direction arrows and a selected-area explanation. Rankings compare measures at one date; the table below compares dates. Other breakdowns offer their largest share change on demand. |
| Step 4: school and household support | How can school attendance and household assistance coexist? | A policy diagram and an adjustable monthly example. |
| Step 4: public spending | How did provincial expenditure change? | One contribution strip shows the dollar components, with additions right of zero and offsets left. Numbered labels connect each segment to its observed before/after figures; a diamond marks the net change. Hovering or focusing a segment highlights its explanation. Actual expense totals, original estimates and the ten-year history remain available. |
| Step 4: context checks | Which area relationships deserve investigation? | The existing income/disability scatterplots and OW/unemployment histories. Income correlations use every matched area, independently of the selected pair. |

Only one guided step is open at a time; the wider heatmap and household illustration expand on demand. The map preserves the course coordinates and labels the external CCJL point separately. Hover names, pinch and wheel zoom, light area labels, and a reset that fits both selected areas remain. The research prototype at `site/evidence.html` is separate from the main site; it is not its replacement. Spending is explicitly Ontario-wide. The household example explicitly uses July 2026 rules. Neither inherits a historical date merely because that date is selected for the case comparison.

The map now includes the complete group of six Ministry-listed hospital-board schools, separately from provincial and demonstration schools. `analysis/schools.R` matches their authority identifiers to the unchanged course file, retaining all 48 school-year entries and their original coordinates. The six are Bloorview, CHEO, Grandview, John McGivney, KidsAbility and Niagara Peninsula Children's Centre. The registry repeats Grandview's authority identifier at two contact addresses; this is one authority, not two schools. School points use the course location for each year, not registry mailing addresses.

The six hospital-board additions supply points in Toronto, Ajax, Ottawa, Waterloo, Windsor and St Catharines. Ajax belongs to the Toronto CMA. Earlier Grandview records report Oshawa coordinates; the course file reports Ajax already in 2023–2024, while the official relocation material describes 2024. These are reported school-year locations, not a verified chronology of campus moves.

Centre Jules-Léger's provincial and demonstration schools qualify for the existing circle category but are absent from the latest course file. The 2024–2025 annual report confirms both institutions at 281 Lanark Avenue. Esri Canada's Ontario publicly funded school layer, based on Ministry contact data, supplies eight 2023 source entries at that address, all with matched geocodes and a match score of 100. They represent two institutions at one shared point, not eight schools. Their entries retain the source's Deaf, Blind, Deaf/Blind and Demonstration classifications. No enrolment or outcome figures are imported.

These two institutions appear only in the 2024–2025 view, where operating status is verified. Their source records and geocoded location are explicitly labelled 2023; they are not presented as course records or exact surveyed coordinates. Older missing course coordinates remain missing. The latest view now has 15 named schools: seven English-language provincial/demonstration institutions, the two CCJL institutions and six hospital-board schools. The [official directory](https://www.pdsbnet.ca/schools) and [Ministry contact list](https://www.ontario.ca/document/special-education-ontario-policy-and-resource-guide-kindergarten-grade-12/appendix-f-2) were checked for further institutions in this category. Board-run dedicated schools are a different group and have not been relabelled as provincial schools to increase the circle count.

School markers and the detail list follow the selected areas and school filters; reset frames that pair. Showing all Ontario changes the map extent while retaining the school selection. The map does not claim to inventory all board-run dedicated schools or special classes in regular schools. Their identification requires a different, consistently verified layer. An empty area still does not establish absent special education provision.

## Additional programmes: what the larger school count means

In the latest course year, 4,555 records with the school code `Not applicable` report a positive special-education percentage. These are general school records, not 4,555 Deaf, Blind or Deaf/Blind schools. The percentage contains no breakdown by disability. A school providing a programme also need not have the Ministry's institutional code for that condition. Demonstration is a particular institutional designation, not a synonym for any learning-disability support.

The optional programme layer uses TDSB's complete named DHH intensive-support site list for 2026–2027. It is linked from the [board's school-age DHH page](https://sites.google.com/tdsb.on.ca/tdsb-deaf-hard-of-hearing/programs/school-age-programs); the [downloadable KML](https://www.google.com/maps/d/kml?mid=1zWAJDsEKmZF8Mx5h0Ip4_-pZTnNebvs&forcekml=1) explicitly carries that year in its title. `analysis/schools.R` reads all six entries and matches each uniquely to the course school identifier, postal code and address number. Coordinates retain the matching 2024–2025 course values. The KML's DHH class figures are not imported as pupil counts.

| Verified DHH programme host | Course school ID | Original Ministry code |
| --- | --- | --- |
| Bridlewood Junior Public School | 061956 | Not applicable |
| Dublin Heights Elementary and Middle School | 612634 | Not applicable |
| Faywood Arts-based Curriculum School | 193518 | Not applicable |
| McMurrich Junior Public School | 354716 | Not applicable |
| Northern Secondary School | 930768 | Not applicable |
| York Humber High School | 954640 | Vocational/Occupational |

The layer now includes eleven further sites, each linked to a school or board source checked on 3 December 2026:

| Board | Added sites | School IDs | Evidence |
| --- | --- | --- | --- |
| Peel | Britannia; Helen Wilson; Whaley’s Corners | 063550; 252530; 229647 | [The hearing team's current page](https://sites.google.com/pdsb.net/hearing-department/support) names these three Learning Hubs. |
| Toronto Catholic | St Bruno/St. Raymond; Sts Cosmas and Damian; Dante Alighieri | 781118; 784435; 702935 | [The board's ISP locations](https://www.tcdsb.org/o/specialservices/page/deaf-and-hard-of-hearing-intensive-support-program) name the two elementary hosts; [Dante's academics page](https://www.tcdsb.org/o/dantealighieri/page/academics) lists its DHH department. |
| Ottawa-Carleton | Vincent Massey; Woodroffe | 577405; 954420 | [Vincent Massey's page](https://vincentmasseyps.ocdsb.ca/our-school-landing/about-us) names its DHH programme. [Woodroffe's student services](https://woodroffehs.ocdsb.ca/student-services/student-information) lists DHH counselling; its [staff page](https://woodroffehs.ocdsb.ca/our-school-landing/staff) confirms a DHH teacher and ASL/English interpreter. |
| York Region | Oak Ridges | 413658 | [The school's programme page](https://oakridges-ps.yrdsb.ca/our-programs) lists regional hearing and signing classes. |
| Thames Valley | Montcalm | 927430 | [The 2026–27 plan, printed p. 92 / PDF p. 94](https://media-002-ca.cdn.govstack.com/tvdsb-014-ca/media/bw0msesm/working-2026-27-spec-ed.pdf#page=94) lists the secondary DHH class at Montcalm. |
| Waterloo Region | Kitchener Waterloo Collegiate and Vocational School | 920495 | [The school's Learning Services page](https://kci.wrdsb.ca/specialty-programs/special-education/) explicitly lists Hearing Services. The placement model is not specified, so it is labelled a hearing support service, not a self-contained DHH class. |

That makes **17 additional named sites across seven boards**, separate from the 15 provincial/demonstration and hospital-board institutions. These are a partial directory of named programmes and support services. They are not comparable counts of dedicated Deaf schools. All seventeen retain the exact course coordinates, school IDs and Ministry codes for 2024–2025. The R script checks names, board identifiers and postal codes. It assigns their points to the CMA polygons: thirteen Toronto, two Ottawa, one London and one Kitchener–Cambridge–Waterloo.

The layer is on in the latest location view and can be switched off under **School details and filters**. Open circles follow the selected regions, even at the full Ontario extent. Sources carry their own periods: TDSB and Thames Valley explicitly say 2026–27; the other current pages are undated and labelled as such, with a check date. They do not establish when the programmes opened. The layer is disabled for earlier school-year locations and is never folded into the historical institution total.

York Humber is a useful check on the selection rule: it hosts a named DHH programme but has the course code `Vocational/Occupational`. Restricting the search to the 4,555 `Not applicable` records would miss it. Conversely, a positive special-education percentage alone would wrongly label thousands of schools by an unreported disability.

Other official sources show why a complete map needs more than a school percentage:

| Source checked | What it establishes | What can be mapped |
| --- | --- | --- |
| [Ontario exceptionality dataset](https://data.ontario.ca/dataset/special-education-enrolment-by-exceptionality) | Provincial enrolment by condition; it excludes provincial/demonstration schools and school authorities. | No individual schools or programme locations. |
| [TDSB school-age services](https://sites.google.com/tdsb.on.ca/tdsb-deaf-hard-of-hearing/programs/school-age-programs) | Some pupils receive visiting-teacher support in regular schools; others attend the named programmes above. | The six designated programme sites; not every school with a supported pupil. |
| [Thames Valley 2026–27 plan](https://media-002-ca.cdn.govstack.com/tvdsb-014-ca/media/bw0msesm/working-2026-27-spec-ed.pdf#page=94) | Visiting teachers support regular-school placements; its location table also names Montcalm. | Montcalm is included; the visiting-teacher service cannot identify further host schools. |
| [Hamilton-Wentworth services](https://insight2.hwdsb.on.ca/special-education) | DHH and vision support can be provided in a pupil's classroom by specialist staff. | A service model, not a list of dedicated campuses. |
| [Limestone February 2026 report, p. 57](https://www.limestone.on.ca/documents/9a954768-a282-4f40-a2fc-4d0155875ba9/LDSB-Regular-Board-Meeting-Agenda-February-18-2026.pdf#page=57) | Hearing and vision teams support pupils across ordinary schools. | It does not identify every supported school by name. |
| [Niagara support team](https://www.dsbn.org/learning-programs/special-education/our-team/) | Visiting Blind/Low Vision and DHH teachers support classroom programmes. | No fixed host-school inventory on this page. |

I did not find a complete province-wide school-by-condition directory in these public sources. Blind/Low Vision or DHH support delivered through visiting teachers cannot be converted into campus points without school-specific evidence. Offering hearing and vision support separately is also not proof of a Deafblind programme. These gaps remain explicit rather than classifying every positive special-education record by a guessed condition.

Further checks included [Halton](https://www.hdsb.ca/media/0u5l1hmy/special-education-plan.pdf), [Dufferin-Peel](https://www.dpcdsb.org/download/532592), [Lakehead](https://www.lakeheadschools.ca/wp-content/uploads/2026/02/Special-Education-Plan.pdf), Rainbow, Greater Essex and Lambton Kent. Their hearing/vision service descriptions did not supply further current, named host-school lists in the reviewed material. [Ottawa's Blind/Low Vision page](https://www.ocdsb.ca/programs-learning/special-education/special-education-elementary/elementary-special-education/integrated-program) explicitly describes visiting teachers at pupils' schools. Old Smithson/Stanley Park hearing references and the 2017 Toronto Catholic brochure were not used as current evidence.

The previous OCDSB report was insufficient on its own because its date was unverified. Current school pages now independently support the two Ottawa additions. No additional institution was relabelled Blind, Deaf/Blind or Demonstration on the basis of general special-education percentages.

The inclusion rule is consistency: the same definition, reference period and reporting basis must support the comparison. Institution-specific outcome figures are excluded because equivalent measures are unavailable for all selected schools. The family illustration uses province-wide policy rules; it is not an individual school's result. A named school-funding total is also excluded where the source does not isolate the selected schools on a common basis.

## Short visual readouts

The income sentence is replaced by one card per selected area, with two labelled 0–100% bars. Low income concerns tax filers and dependants; the other percentage concerns assistance cases. Neither is treated as a time change. Histories and OW/unemployment checks instead show signed differences, before/after values and units. A green upward arrow means a numerical rise; a red downward arrow means a fall, not a judgement about outcomes. A brief highlight runs once when a value enters view, with no flashing; reduced-motion settings disable it. The R values and denominators are unchanged.

`site/motion.js` reveals bars, points, grids and lines once on entering view. History playback uses the existing recorded quarters and fixed axes, with source values beside its date control; it stops at the last quarter. It does not generate observations between quarters. Pause, scrubbing, speed and manual replay remain available. Resizing or enlarging a figure preserves the timeline position. `site/viewer.js` enlarges the original figure with its controls and source notes; source tables open as read-only snapshots. No analysis or source values change.

## Findings worth showing

All regional changes below compare June 2015 with June 2025. Counts and shares come from the course files. Population ratios pair June cases with July population and remain exploratory until assistance boundaries are confirmed.

| Finding | What it adds |
| --- | --- |
| In Brantford, ODSP cases lasting five years or more increased from 3,563 to 4,225. Their share rose from 66.7% to 75.0%, while cases per resident fell 4.3%. | A larger long-duration share need not mean more such cases per resident. |
| In London, the same ODSP category increased from 9,536 to 12,638. Its share rose from 65.3% to 69.7%, and its population ratio rose 5.0%. | The two areas have different changes even within the same programme and duration band. |
| OW cases lasting 19 months or more fell 7.1% in London but rose 44.9% in Brantford. Their shares increased in both areas. | Counts, composition and the choice of programme change the interpretation. OW and ODSP have different published duration bands. |
| The ODSP share with applicants aged 55 or older increased in all 15 areas. The share aged 24 or younger fell in all 15. | Ageing of the recorded caseload is broader than the London–Brantford example. It does not track individuals ageing through the programme. |
| London’s ODSP applicant count aged 24 or younger rose 19.7%, but its population ratio fell 5.1%. | An increase in young applicants alone is not evidence of a worsening school-to-adult transition. The denominator here is all residents, not young residents or school leavers. |
| OW applicants aged 24 or younger decreased in all 15 areas. | This deserves investigation alongside eligibility, applications and employment; it does not establish improved outcomes. |

For a school–family example, the July 2026 rules give an eligible lone parent with one child under 18, no deductible income, no additional allowances and $1,200 in allowable shelter costs a calculated $968 basic-needs amount, including the $143 sole-parent supplement, plus $959 shelter. The illustrative total is $1,927 before and during the child's qualifying boarding-school attendance. This is a rule-based example, not an observed local payment, and cannot be multiplied by all single-parent cases to estimate spending.

## Spending and outcomes

The Public Accounts files contain ten fiscal years, 2016–17 to 2025–26. Original estimates are also checked for 2024–25 and 2025–26.

| Operating account | Original estimate, 2024–25 | Actual, 2024–25 | Difference |
| --- | ---: | ---: | ---: |
| ODSP financial assistance | $6,274,525,200 | $6,227,086,582 | −$47,438,618; −0.8% |
| OW financial assistance | $2,652,049,000 | $3,275,912,485 | +$623,863,485; +23.5% |

The Education accounts were checked and excluded from the website comparison. Educational Operations includes TVO, TFO and other operations; it does not isolate the mapped schools. The separately named Student Enhancement Program and the Provincial Schools Authority's administrative budget are also not the schools' operating budget. They cannot supply comparable school-funding totals.

From 2023–24 to 2024–25, OW financial-assistance expenditure rose $384.5 million. Using four provincial case snapshots per fiscal year, the accounting decomposition associates approximately $405.1 million with a larger average caseload and −$20.6 million with expenditure per average case. For ODSP, the $361.1 million increase separates into approximately $65.9 million and $295.2 million. The calculation reconciles exactly before rounding:

`change in expenditure = change in cases × mean expenditure per case + change in expenditure per case × mean cases`

These are accounting components, not estimates of what caused spending. Expenditure per average case uses quarterly snapshots rather than a complete monthly average. Ontario Works' provincial series includes First Nations estimates. Actual expense is reported on an accrual basis; it is not a cash-payment ledger. Provincial amounts are never distributed to CMAs using their caseload shares.

School annual reports were also checked. Individual institutions report some learning measures, but equivalent definitions, denominators and periods are unavailable across the selected schools. These isolated results are excluded from both the website and its exported data. There is no comparative school-success measure in this build.

A lower caseload is not a success measure by itself. A useful evaluation would also need applications, refusals, processing times, household circumstances, service use and comparable pupil outcomes. Spending above the original estimate can reflect demand or revised appropriations; it does not establish inefficiency. Spending below it does not establish success.

## Reproduce and extend

From `web/`, run:

```sh
Rscript analysis/research.R
Rscript analysis/schools.R
```

This checks the unchanged course values, downloads each external source once into ignored `scratch/`, and writes the precomputed `site/data/research.js`. Existing source exports and figures are not rebuilt.

The school script writes only `site/data/schools.js`; it reads the Ministry registry, the original course school file, the small external CCJL location extract the dated TDSB programme KML, and the explicitly sourced named-site crosswalk in `analysis/schools.R`. Hospital-board inclusion follows the authority group, not a school name, city or percentage threshold. Bloorview, for example, reports a zero special-education percentage in the course file but is officially a hospital-board school. A positive-percentage rule would wrongly omit it.

The cache holds 37,665 area/programme/category/quarter profiles, 2,430 area changes, 17,010 pair comparisons across six periods, and 1,551 matched-area context checks. All 105 pairs are retained. The build checks the arithmetic for all 1,732,590 earlier/later intervals across the 405 available series. These arithmetic checks do not establish statistical significance or causal interpretation.

For another period or a single area in R:

```r
source("analysis/research.R")
compare_areas("555", "ODSP", "age24", "2019-06-30", "2025-06-30")
compare_areas(c("555", "543"), "OW", "moa19", "2015-06-30", "2025-06-30")
```

The main site accepts any two available quarters and one or two covered areas. Six common periods also have cached change and pair tables; other date selections subtract the precomputed R profiles. The research prototype offers those six periods directly. Neither page needs a server-side R session. The four case breakdowns are separate marginal tables: combinations such as single parents aged under 25 with disabled children are not present and cannot be generated from them.

Correlation checks cover every available category against same-year low income, disability and unemployment, with matched reference periods and area counts. They are descriptive sensitivity checks across many overlapping comparisons. Weak results remain in the cache; the interface does not select results by significance. The disability view retains caution flags and uncertainty intervals. The inherited population and context extracts remain unchanged and retain their existing source checks in `analysis/site.R`.

## Course basis

- **L5, page 26:** multiple linked views. Reuse one area selection and state each view's population and period.
- **L6, part 2, pages 2–5:** guidance followed by exploration. Keep one question visible, with detailed checks inside expandable sections.
- **L7, pages 51–53:** small multiples and value-flow diagrams. Show a funding flow only for documented accounts. The school–household diagram uses unweighted arrows because family-level flows are unobserved.
- **L8, pages 23–24 and 40–44:** heatmaps and scatterplot matrices. Calculate the combinations in R; show a readable subset rather than placing every correlation on the page.
- **L4-2, pages 17–18:** diverging colour scales. The change matrix uses zero as the midpoint, separate units and scales, and printed values.

## Interface revision

The category view replaces the repeated “other changes” links and separate bar panels with a paired dot plot. Both areas share each row and axis, with exact changes alongside. Counts and percentage-point changes have separate scales. The course's L8c page 13 uses aligned marks and numerical columns; [Datawrapper's dot-plot example](https://www.datawrapper.de/docs/how-to-create-a-dot-plot) illustrates comparing groups within rows. [GOV.UK's tab guidance](https://design-system.service.gov.uk/components/tabs/) supports separate task views, while warning against hiding comparisons across tabs; both areas therefore stay together. The history's measure and scale menus become one mutually exclusive measure choice.

The two original assistance CSVs contain 1,395 rows each. Their `fts` and `fs1` counts match throughout, as do the website's 2,790 exported rows. The category chart shows those totals once and labels the equivalence; `analysis/run.R` checks it. No new joint groups or individual transitions are inferred.

- Controls sit beside the view they change. Only areas stay shared. The [GOV.UK conditional-question guidance](https://design-system.service.gov.uk/components/radios/) supports showing related choices when relevant; its [details pattern](https://design-system.service.gov.uk/components/details/) keeps secondary source notes available without interrupting the task.
- The school policy opens beside the map, using a contextual adaptation of [Carbon's right-panel pattern](https://www.carbondesignsystem.com/building-blocks/core/components/ui-shell-right-panel/guidelines). It does not replace the regional context charts. Narrow screens use a dismissible overlay.
- The supplied L8c slides, pages 10 and 13, use aligned values and direct labels. The comparison summaries follow that approach. [Film Flowers](https://sxywu.github.io/filmflowers/) makes each visual encoding explicit; [Song Decay](https://pudding.cool/2020/07/song-decay/) introduces each comparison beside its explanation. The school legend and local controls follow those principles without adding decorative glyphs.
- Population comparisons have separate annual controls and retain genuine June snapshots. A March history start no longer suppresses the ranking at a later June date. No quarterly population values are estimated.

## External sources

- [ODSP dependent children, including government-funded boarding schools](https://www.ontario.ca/document/ontario-disability-support-program-policy-directives-income-support/22-who-eligible).
- [ODSP basic needs, July 2026](https://www.ontario.ca/document/ontario-disability-support-program-policy-directives-income-support/61-basic-needs) and [shelter](https://www.ontario.ca/document/ontario-disability-support-program-policy-directives-income-support/62-shelter-calculation).
- [ODSP employment-support eligibility and verification](https://www.ontario.ca/document/ontario-disability-support-program-policy-directives-employment-supports/21-program). School documentation can verify disability for this programme; it does not establish income-support eligibility.
- [Public Accounts: Ministry Statements and Schedules](https://data.ontario.ca/dataset/public-accounts-ministry-statements-and-schedules). The R export retains each original CSV's URL.
- [Education estimates 2024–25](https://www.ontario.ca/page/expenditure-estimates-ministry-education-2024-25) and [2025–26](https://www.ontario.ca/page/expenditure-estimates-ministry-education-2025-26).
- [MCCSS estimates 2024–25](https://www.ontario.ca/page/expenditure-estimates-ministry-children-community-and-social-services-2024-25) and [2025–26](https://www.ontario.ca/page/expenditure-estimates-ministry-children-community-and-social-services-2025-26).
- [School annual-report example checked for coverage](https://ccjl.ca/le-ccjl/rapports-et-publications-strategiques/rapports-annuels/). Institution-specific outcomes were excluded because comparable measures were unavailable across schools.
- [Ministry hospital-board definition](https://www.ontario.ca/document/special-education-ontario-policy-and-resource-guide-kindergarten-grade-12/hospital-boards) and [school-authority registry](https://data.ontario.ca/dataset/school-board-and-school-authority-contact-information).
- [Grandview relocation](https://grandviewkids.ca/location/grandview-school/), published December 2024. Historical points retain the locations reported in the course file.
- [CCJL annual report, 2024–2025](https://ccjl.ca/wp-content/uploads/2026/02/CCJL-rapport-annuel-2025-vf-janv2026.pdf): operating status of the two institutions and their common address. [Esri Canada school locations](https://services1.arcgis.com/B6yKvIZqzuOr0jBR/ArcGIS/rest/services/ON_Publicly_Funded_Schools/FeatureServer/27): Ministry-derived school records and the geocoded point, 2023.
