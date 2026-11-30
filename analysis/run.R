# From web/: Rscript analysis/run.R
library(jsonlite)
library(sp)
library(ggplot2)
options(stringsAsFactors = FALSE, scipen = 99)
dir.create("scratch", showWarnings = FALSE)
dir.create("analysis/figures", recursive = TRUE, showWarnings = FALSE)
dir.create("site/data", recursive = TRUE, showWarnings = FALSE)

# Keep unchanged source files in scratch.
commit <- "064cf60c13e7ddfbd20c5cbfd1ec220bec200d92"
repo <- paste0("https://raw.githubusercontent.com/mjmoon/sta313-project-datasets/", commit, "/")
input <- function(name, local, url) {
  f <- file.path("scratch", name)
  if (!file.exists(f)) {
    if (file.exists(local)) file.copy(local, f) else download.file(url, f, mode = "wb")
  }
  f
}
files <- c(schools = "ONT-SCHOOL/ont-school-demo-info.csv",
           OW = "ONT-SA/ont-sa-characteristic-ow-cma.csv",
           ODSP = "ONT-SA/ont-sa-characteristic-odsp-cma.csv")
paths <- sapply(files, function(f) input(basename(f),
  file.path("../Files/sta313-project-datasets", f), paste0(repo, f)))
geo_url <- paste0("https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/6/query?",
  "where=PRUID%3D%2735%27%20AND%20CMAUID%20IN%20%28%27505%27,%27521%27,%27529%27,%27532%27,%27535%27,%27537%27,%27539%27,%27541%27,%27543%27,%27550%27,%27555%27,%27559%27,%27568%27,%27580%27,%27595%27%29",
  "&outFields=CMAUID,CMANAME,PRUID&outSR=4326&f=geojson&geometryPrecision=6")
outline_url <- paste0("https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/0/query?",
  "where=PRUID%3D%2735%27&outFields=PRUID,PRNAME&outSR=4326&f=geojson&maxAllowableOffset=0.01&geometryPrecision=5")
geo_file <- input("cma-boundaries.geojson", "../Project/project/data/cma-boundaries.geojson", geo_url)
outline_file <- input("ontario-outline.geojson", "../Project/project/data/ontario-outline.geojson", outline_url)
geo <- fromJSON(geo_file, simplifyVector = FALSE)
outline <- fromJSON(outline_file, simplifyVector = FALSE)

school <- read.csv(paths['schools'], colClasses = "character", na.strings = "NA")
stopifnot(ncol(school) == 36, !anyDuplicated(school[c("year", "school_number")]))
codes <- c("Deaf", "Blind", "Deaf/Blind", "Demonstration")
school <- school[school$school_special_condition_code %in% codes, ]
s <- data.frame(year = school$year, id = school$school_number, name = school$school_name,
                code = school$school_special_condition_code, stage = school$school_level,
                city = school$city, lon = as.numeric(school$longitude),
                lat = as.numeric(school$latitude), enrolment = school$enrolment)
s$location <- ifelse(is.na(s$lon) | is.na(s$lat), NA,
                     sprintf("%.6f,%.6f", s$lon, s$lat))

# Assign coordinates with complete polygons, including holes.
polygons <- function(g) if (g$type == "Polygon") list(g$coordinates) else g$coordinates
ring <- function(x) do.call(rbind, lapply(x, unlist))
inside <- function(x, y, g) {
  found <- rep(FALSE, length(x))
  for (p in polygons(g)) {
    r <- ring(p[[1]])
    hit <- point.in.polygon(x, y, r[, 1], r[, 2]) > 0
    if (length(p) > 1) for (h in p[-1]) {
      r <- ring(h)
      hit <- hit & point.in.polygon(x, y, r[, 1], r[, 2]) != 1
    }
    found <- found | hit
  }
  found
}
loc <- unique(s[!is.na(s$location), c("location", "lon", "lat")])
match_area <- sapply(geo$features, function(f) inside(loc$lon, loc$lat, f$geometry))
area_codes <- sapply(geo$features, function(f) f$properties$CMAUID)
stopifnot(length(unique(area_codes)) == 15, all(rowSums(match_area) <= 1))
loc$area <- apply(match_area, 1, function(x) if (any(x)) area_codes[which(x)] else NA)
s$area <- loc$area[match(s$location, loc$location)]
s$status <- ifelse(is.na(s$location), "Coordinates unavailable",
                   ifelse(is.na(s$area), "Outside assistance coverage", "Matched"))

read_cases <- function(programme) {
  x <- read.csv(paths[programme])
  x$programme <- programme
  x$area <- as.character(x$cma_code)
  x$name <- sub("^[0-9]+ - ", "", x$cma)
  x$name[x$area == "505"] <- "Ottawa-Gatineau (Ontario)"
  x$name <- gsub("--", "-", x$name)
  # Snapshots refer to the end of the quarter's final month.
  d <- as.Date(sprintf("%d-%02d-01", x$year, x$month))
  x$date <- as.Date(format(d + 31, "%Y-%m-01")) - 1
  x$single_parent <- 100 * x$ftsp / x$cases
  x
}
ow <- read_cases("OW")
odsp <- read_cases("ODSP")
keep <- c("programme", "area", "name", "date", "cases", "fts", "ftsp", "ftc",
          "age24", "age2554", "age55", "fs1", "fs2", "fs3", "single_parent",
          "moa04", "moa512", "moa1318", "moa19", "moa035", "moa3659", "moa60")
for (v in setdiff(keep, names(ow))) ow[[v]] <- NA_real_
for (v in setdiff(keep, names(odsp))) odsp[[v]] <- NA_real_
a <- rbind(ow[keep], odsp[keep])
a <- a[order(a$programme, a$area, a$date), ]
stopifnot(!anyDuplicated(a[c("programme", "area", "date")]),
          all(table(a$programme, a$area) == 93), !anyNA(a$cases), all(a$cases > 0),
          setequal(a$area, area_codes), all(a$fts + a$ftsp + a$ftc == a$cases),
          all(a$age24 + a$age2554 + a$age55 == a$cases))
for (x in split(a, interaction(a$programme, a$area)))
  stopifnot(identical(x$date, sort(unique(a$date))))
for (v in setdiff(keep, c("programme", "area", "name", "date", "single_parent")))
  stopifnot(all(a[[v]] >= 0 & a[[v]] == floor(a[[v]]), na.rm = TRUE))
latest <- s[s$year == max(s$year), ]
now <- a[a$date == as.Date("2025-03-31"), ]
stopifnot(nrow(latest) == 16, length(unique(latest$location)) == 5,
          sum(latest$status == "Matched") == 12,
          all(table(latest$area) == 4))
stopifnot(all(a$fs1 + a$fs2 + a$fs3 == a$cases),
          all(ow$moa04 + ow$moa512 + ow$moa1318 + ow$moa19 == ow$cases),
          all(odsp$moa035 + odsp$moa3659 + odsp$moa60 == odsp$cases))
source("analysis/external.R")
source("analysis/figures.R")

# Simplify only the display copy; spatial assignment above uses the originals.
simplify_line <- function(m, tolerance = 0.006) {
  if (nrow(m) <= 3) return(m)
  v <- m[nrow(m), ] - m[1, ]
  t <- if (sum(v^2) == 0) rep(0, nrow(m)) else
    pmax(0, pmin(1, as.vector(sweep(m, 2, m[1, ]) %*% v) / sum(v^2)))
  d <- sqrt(rowSums((m - (matrix(m[1, ], nrow(m), 2, byrow = TRUE) + t %o% v))^2))
  k <- which.max(d)
  if (d[k] <= tolerance) return(m[c(1, nrow(m)), , drop = FALSE])
  rbind(simplify_line(m[1:k, , drop = FALSE], tolerance),
        simplify_line(m[k:nrow(m), , drop = FALSE], tolerance)[-1, , drop = FALSE])
}
simple_ring <- function(r) {
  m <- ring(r)
  z <- simplify_line(m)
  if (nrow(z) < 4) z <- m
  lapply(seq_len(nrow(z)), function(i) unname(z[i, ]))
}
simple_feature <- function(f) {
  p <- lapply(polygons(f$geometry), function(p) lapply(p, simple_ring))
  f$geometry$coordinates <- if (f$geometry$type == "Polygon") p[[1]] else p
  f
}
geo$features <- lapply(geo$features, simple_feature)
outline$features <- lapply(outline$features, simple_feature)
export <- function(x, file, name) writeLines(paste0("window.", name, " = ",
  toJSON(x, auto_unbox = TRUE, na = "null", digits = 6), ";"), file)
export(list(schools = s, cases = a, years = sort(unique(s$year)),
            sources = list(course = paste0("https://github.com/mjmoon/sta313-project-datasets/tree/", commit),
                           boundaries = geo_url, outline = outline_url)), "site/data/data.js", "DATA")
export(external, "site/data/context.js", "CONTEXT")
export(list(areas = geo, outline = outline), "site/data/geography.js", "GEOGRAPHY")

# Findings use the same values as the figures and webpage.
fmt <- function(x) format(x, big.mark = ",", scientific = FALSE, trim = TRUE)
change <- function(programme, area, key = "cases") {
  x <- a[a$programme == programme & a$area == area, ]
  x[[key]][x$date == as.Date("2025-03-31")] - x[[key]][x$date == as.Date("2015-03-31")]
}
rate25 <- rates[rates$programme == "ODSP" & rates$year == 2025, ]
get_rate <- function(area, key) rate25[[key]][rate25$area == area]
hashes <- tools::md5sum(c(paths, geo_file, outline_file,
  paste0("scratch/", c("17100148", "11100018", "13100750", "14100459"), "-eng.zip")))
lines <- c("# Findings", "",
  "Rebuild from `web/` with `Rscript analysis/run.R`. Requires ggplot2, jsonlite and sp.", "",
  "## What the comparisons show", "",
  sprintf("- **Different histories:** ODSP cases rose by %s in London and %s in Brantford between March 2015 and March 2025. Single cases without children account for %s and %s of those changes.",
    fmt(change("ODSP", "555")), fmt(change("ODSP", "543")), fmt(change("ODSP", "555", "fts")), fmt(change("ODSP", "543", "fts"))),
  sprintf("- **Different age patterns:** OW cases fell by %s in London over the same period. Cases with applicants aged 24 or younger fell by %s, while those aged 55 or older rose by %s. These are changes between snapshots, not movements of individual people.",
    fmt(-change("OW", "555")), fmt(-change("OW", "555", "age24")), fmt(change("OW", "555", "age55"))),
  sprintf("- **Population matters:** Toronto has %s ODSP cases in June 2025, the largest count. Using July 1 population, its exploratory ratio is %.1f cases per 1,000 residents, the lowest of the 15 areas. Thunder Bay has %s cases and %.1f per 1,000, the highest ratio. This comparison assumes the assistance areas match the population areas; that assumption remains unconfirmed.",
    fmt(get_rate("535", "cases")), get_rate("535", "rate"), fmt(get_rate("595", "cases")), get_rate("595", "rate")),
  "- **Income context:** in 2023, the low-income percentage is 19.2% in London and 19.6% in Brantford. Their single-parent shares of the average quarterly ODSP caseload are 8.9% and 11.9%. Similar area income figures can accompany different case compositions.",
  "- **Disability uncertainty:** the 2022 estimates are 29% in London (95% interval 25–35%) and 33% in Brantford (24–44%, flagged for caution). The intervals overlap; the point estimates alone do not establish an area difference.", "",
  "- **Unemployment and assistance:** from June 2019 to June 2020, London's unemployment rate rose from 5.0% to 11.6%, while OW cases fell from 12,467 to 11,469. Brantford's rate rose from 5.2% to 13.7%, while cases fell from 2,047 to 2,001. The files show that these measures can move differently, but do not explain why.", "",
  "## Data and checks", "",
  "| Source | Extract and checks |", "| --- | --- |",
  sprintf("| Course school file | %s selected school-year entries; 2024–2025 has 16 entries at five reported coordinates. |", fmt(nrow(s))),
  "| Course OW and ODSP files | 2,790 rows; 15 areas × 93 quarters × two programmes. Four complete partitions: family type, family size, applicant age and consecutive months on assistance. |",
  sprintf("| Population, 17-10-0148-01 | %d area-years, 2001–2025. All ages and genders; Ottawa uses its Ontario portion. |", nrow(population)),
  sprintf("| Low income, 11-10-0018-01 | %d area-years, 2000–2023. After-tax Census Family Low Income Measure; all persons, all family types. |", nrow(income)),
  sprintf("| Disability, 13-10-0750-01 | %d estimates, 2017/2022, with confidence limits and flags. 14 matched areas plus Belleville. Ottawa's combined Ontario/Quebec estimate is excluded. |", nrow(disability)),
  sprintf("| Unemployment, 14-10-0459-01 | %s area-months, January 2011–October 2026. Seasonally adjusted three-month moving averages, with standard errors. The webpage stops at March 2026 to match assistance coverage. |", fmt(nrow(employment))), "",
  "- Duplicate keys, non-negative counts, percentage ranges and category totals are checked in R. All four case partitions sum exactly to their area/programme/quarter total.",
  "- School coordinates are assigned with full 2021 polygons, including holes. Only the displayed map is simplified. London, Brantford and Toronto each have four latest-year school entries; Belleville's four are outside assistance coverage. Ten earlier entries lack coordinates and remain available in the list.",
  "- Independent Python calculations compared every exported case row, external estimate, confidence limit, standard error, flag, population ratio and rank with the original files. A separate spatial test checked all 138 school entries.",
  "- Annual income comparisons divide the mean of four category counts by the mean of four total counts. They use the same calendar year and require all four quarters. Counts are not annual unique recipients.",
  "- The 690 exploratory population ratios pair June 30 cases with July 1 population of the same year. They are cases per 1,000 residents, not the percentage of residents receiving assistance. Population uses 2021 boundaries; the assistance boundary vintage is unknown.", "",
  "## What changed in the design", "",
  "- **Connected comparisons:** choose two areas and a case category. The area list, equal-sized 100-case grids, histories and category changes follow the same selection. School filters remain separate because there is no pupil-to-case link.",
  "- **Visible controls:** programme, date, both places and reset are labelled. School filters sit beside the map. Income, disability and unemployment show their own dates and definitions.",
  "- **A new comparison:** the population view connects each area's count ranking to its exploratory population-adjusted ranking. Equal-sized case grids then show whether the composition differs as well as the scale.",
  "- **Why these marks:** aligned bars and positions support comparisons; identical grids prevent large caseloads dominating composition. History lines share axes, with colour and line style distinguishing places. Disability intervals keep uncertainty visible. Rank lines show ordering, so exact values are printed beside them.",
  "- **Trade-offs:** grids need labels for precise differences. Rank positions hide distance between values. Historical boundaries and different survey populations limit comparisons. A shared map does not establish a link between school provision and assistance.", "",
  "## Figures", "",
  "1. School entries and reported locations.",
  "2. March 2025 caseloads on shared count scales.",
  "3. All-area histories, March 2003 = 100.",
  "4. Family composition in March 2025.",
  "5. Applicant-age contributions to the 2015–2025 change.",
  "6. June 2025 ODSP rankings by count and exploratory population ratio.",
  "7. Disability estimates with confidence intervals, 2022.",
  "8. Income and single-parent case shares, 2023.",
  "9. OW and unemployment histories on aligned dates.", "",
  "## Before release", "",
  "- Ask Tengyuan and Zeyu to review the calculations and geography. Confirm the assistance boundary definition before presenting population ratios as established comparisons.",
  "- Ask Han and Shaurya to try selecting two areas, changing a category and reading the resulting history without the report. Check whether each view answers its stated question.",
  "- Review the local webpage and PR description before opening the PR. Deployment follows the agreed review.",
  "- The course final product, demo and individual reflections are due 7 December. The detailed final-submission instructions are not in the local parts folder; check them before packaging the submission.", "",
  "## Sources", "", paste0("- [Course snapshot](https://github.com/mjmoon/sta313-project-datasets/tree/", commit, ")"),
  paste0("- [2021 CMA boundaries](", geo_url, ")"), paste0("- [Ontario outline](", outline_url, ")"),
  "- [Population](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710014801)",
  "- [Low income](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1110001801)",
  "- [Disability](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1310075001)",
  "- [Unemployment](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410045901)", "",
  "Source fingerprints (MD5):", "", "```",
  paste(names(hashes), hashes), "```", "",
  paste("Run with", R.version.string, "and ggplot2", packageVersion("ggplot2")))
writeLines(lines, "analysis/findings.md")
writeLines(capture.output(sessionInfo()), "scratch/session.txt")
cat("Checked data, nine figures and webpage data saved.\n")
