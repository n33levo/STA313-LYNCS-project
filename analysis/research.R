# From web/: Rscript analysis/research.R
library(jsonlite)
options(stringsAsFactors = FALSE, scipen = 99)

read_export <- function(path) {
  x <- paste(readLines(path, warn = FALSE), collapse = "\n")
  fromJSON(sub(";\\s*$", "", sub("^window\\.[A-Z]+\\s*=\\s*", "", x)))
}
cached <- function(url, name = basename(url)) {
  dir.create("scratch", showWarnings = FALSE)
  path <- file.path("scratch", name)
  if (!file.exists(path)) {
    download.file(url, path, mode = "wb", quiet = TRUE, method = "libcurl")
  }
  path
}
clean <- function(x) {
  x <- gsub("<[^>]+>", " ", x)
  x <- gsub("&nbsp;|&#160;|\u00a0", " ", x)
  x <- gsub("&mdash;|&ndash;|&#8211;|&#8212;", "-", x)
  x <- gsub("&amp;", "&", x, fixed = TRUE)
  trimws(gsub("\\s+", " ", x))
}
html_rows <- function(url, name) {
  x <- paste(readLines(cached(url, name), warn = FALSE), collapse = " ")
  rows <- regmatches(x, gregexpr("(?is)<tr\\b[^>]*>.*?</tr>", x, perl = TRUE))[[1]]
  lapply(rows, function(row) clean(regmatches(row,
    gregexpr("(?is)<t[dh]\\b[^>]*>.*?</t[dh]>", row, perl = TRUE))[[1]]))
}
normal <- function(x) tolower(gsub("[^[:alnum:]]", "", x))
pct_change <- function(x, y) ifelse(x > 0, 100 * (y / x - 1), NA_real_)

d <- read_export("site/data/data.js")
ctx <- read_export("site/data/context.js")
guide <- read_export("site/data/guide.js")
course_input <- function(name) {
  local <- file.path("../Files/sta313-project-datasets/ONT-SA", name)
  if (file.exists(local)) return(local)
  root <- sub("/tree/", "/", sub("github.com", "raw.githubusercontent.com", d$sources$course), fixed = TRUE)
  cached(paste(root, "ONT-SA", name, sep = "/"), name)
}
a <- d$cases
area_names <- unique(a[c("area", "name")])
area_names <- area_names[order(area_names$area), ]
school_ids <- unlist(guide$schools)

categories <- data.frame(
  key = c("all", "fts", "ftsp", "ftc", "age24", "age2554", "age55", "fs1", "fs2", "fs3",
          "moa035", "moa3659", "moa60", "moa04", "moa512", "moa1318", "moa19"),
  label = c("All cases", "Single, without children", "Single parent", "Couple",
            "Age 24 or younger", "Age 25–54", "Age 55 or older", "One person", "Two people",
            "Three or more people", "Up to 35 months", "36–59 months", "60 months or more",
            "Up to 4 months", "5–12 months", "13–18 months", "19 months or more"),
  breakdown = c("all", rep("family", 3), rep("age", 3), rep("size", 3), rep("duration", 7)),
  programme = c(rep("both", 10), rep("ODSP", 3), rep("OW", 4)))

# Check the complete marginal partitions. They cannot identify joint groups or people moving.
for (programme in c("OW", "ODSP")) {
  raw_path <- course_input(paste0("ont-sa-characteristic-", tolower(programme), "-cma.csv"))
  raw <- read.csv(raw_path)
  x <- a[a$programme == programme, ]
  ids <- match(paste(x$area, substr(x$date, 1, 4), substr(x$date, 6, 7)),
               paste(raw$cma_code, raw$year, sprintf("%02d", raw$month)))
  stopifnot(!anyNA(ids), length(ids) == nrow(raw))
  keys <- categories$key[categories$programme %in% c("both", programme)]
  for (key in keys) {
    field <- if (key == "all") "cases" else key
    stopifnot(all(x[[field]] == raw[[field]][ids]))
  }
  for (part in c("family", "age", "size", "duration")) {
    fields <- categories$key[categories$breakdown == part &
                               categories$programme %in% c("both", programme)]
    stopifnot(all(rowSums(x[fields]) == x$cases))
  }
}

# All areas, programmes, quarters and available categories, calculated once in R.
profiles <- list()
for (programme in c("OW", "ODSP")) {
  x <- a[a$programme == programme, ]
  year <- as.integer(substr(x$date, 1, 4))
  population <- ctx$population$population[match(paste(x$area, year),
                                                paste(ctx$population$area, ctx$population$year))]
  population[substr(x$date, 6, 7) != "06"] <- NA_real_
  keys <- categories$key[categories$programme %in% c("both", programme)]
  for (key in keys) {
    count <- x[[if (key == "all") "cases" else key]]
    p <- data.frame(area = x$area, programme, date = x$date, key,
                    count, total = x$cases, share = 100 * count / x$cases,
                    population, rate = 1000 * count / population)
    p$count_rank <- ave(-p$count, p$date, FUN = rank)
    p$rate_rank <- ave(-p$rate, p$date, FUN = function(v) rank(v, na.last = "keep"))
    profiles[[paste(programme, key)]] <- p
  }
}
profiles <- do.call(rbind, profiles)
rownames(profiles) <- NULL
stopifnot(nrow(profiles) == 37665, !anyDuplicated(profiles[c("area", "programme", "date", "key")]))

compare_areas <- function(areas, programme = "ODSP", key = "all",
                          earlier = "2015-06-30", later = "2025-06-30") {
  stopifnot(length(areas) %in% 1:2, !anyDuplicated(areas), earlier <= later,
            all(areas %in% area_names$area))
  x <- profiles[profiles$area %in% areas & profiles$programme == programme &
                  profiles$key == key & profiles$date == earlier, ]
  y <- profiles[profiles$area %in% areas & profiles$programme == programme &
                  profiles$key == key & profiles$date == later, ]
  stopifnot(nrow(x) == length(areas), nrow(y) == length(areas))
  x <- x[match(areas, x$area), ]; y <- y[match(areas, y$area), ]
  data.frame(area = areas, programme, key, earlier, later,
    start = x$count, end = y$count, delta = y$count - x$count,
    growth = pct_change(x$count, y$count),
    share_start = x$share, share_end = y$share, share_change = y$share - x$share,
    rate_start = x$rate, rate_end = y$rate, rate_growth = pct_change(x$rate, y$rate),
    population_growth = pct_change(x$population, y$population),
    contribution = ifelse(y$total != x$total, 100 * (y$count - x$count) / (y$total - x$total), NA))
}

windows <- data.frame(id = c("decade", "since2019", "pandemic", "recovery", "latest", "full"),
  label = c("June 2015–June 2025", "June 2019–June 2025", "June 2019–June 2020",
            "June 2020–June 2025", "March 2025–March 2026", "March 2003–March 2026"),
  earlier = c("2015-06-30", "2019-06-30", "2019-06-30", "2020-06-30", "2025-03-31", "2003-03-31"),
  later = c(rep("2025-06-30", 2), "2020-06-30", "2025-06-30", rep("2026-03-31", 2)))
changes <- list()
for (i in seq_len(nrow(windows))) for (programme in c("OW", "ODSP")) {
  for (key in categories$key[categories$programme %in% c("both", programme)]) {
    changes[[length(changes) + 1]] <- cbind(window = windows$id[i],
      do.call(rbind, lapply(area_names$area, function(area)
        compare_areas(area, programme, key, windows$earlier[i], windows$later[i]))))
  }
}
changes <- do.call(rbind, changes)
rownames(changes) <- NULL

# Every pair is retained. No ranking by statistical significance or favourable results.
pairs <- list()
for (id in windows$id) for (programme in c("OW", "ODSP")) {
  for (key in categories$key[categories$programme %in% c("both", programme)]) {
    x <- changes[changes$window == id & changes$programme == programme & changes$key == key, ]
    ij <- combn(seq_len(nrow(x)), 2)
    pairs[[length(pairs) + 1]] <- data.frame(window = id, programme, key,
      a = x$area[ij[1, ]], b = x$area[ij[2, ]],
      count_gap = x$end[ij[1, ]] - x$end[ij[2, ]],
      share_gap = x$share_end[ij[1, ]] - x$share_end[ij[2, ]],
      growth_gap = x$growth[ij[1, ]] - x$growth[ij[2, ]],
      rate_gap = x$rate_end[ij[1, ]] - x$rate_end[ij[2, ]],
      rate_growth_gap = x$rate_growth[ij[1, ]] - x$rate_growth[ij[2, ]])
  }
}
pairs <- do.call(rbind, pairs)
rownames(pairs) <- NULL
stopifnot(nrow(changes) == 2430, nrow(pairs) == 17010)

# Context uses matched areas and reference periods, not a correlation between two points.
correlations <- list()
cor_row <- function(x, y, context_name, programme, key, year, measure) {
  ok <- is.finite(x) & is.finite(y)
  if (sum(ok) < 10 || sd(x[ok]) == 0 || sd(y[ok]) == 0) return(NULL)
  data.frame(context = context_name, programme, key, year, measure,
             n = sum(ok), r = cor(x[ok], y[ok]))
}
for (programme in c("OW", "ODSP")) {
  for (key in categories$key[categories$programme %in% c("both", programme)]) {
    x <- profiles[profiles$programme == programme & profiles$key == key, ]
    for (year in 2003:2023) {
      p <- x[substr(x$date, 1, 4) == year, ]
      annual <- aggregate(p[c("count", "total")], list(area = p$area), sum)
      n <- table(p$area)
      annual <- annual[annual$area %in% names(n[n == 4]), ]
      annual$share <- 100 * annual$count / annual$total
      inc <- ctx$income[ctx$income$year == year, ]
      income <- inc$low_income[match(annual$area, inc$area)]
      if (key != "all") correlations[[length(correlations) + 1]] <-
        cor_row(income, annual$share, "income", programme, key, year, "share")
      june <- x[x$date == paste0(year, "-06-30"), ]
      correlations[[length(correlations) + 1]] <- cor_row(
        inc$low_income[match(june$area, inc$area)], june$rate,
        "income", programme, key, year, "cases per 1000")
    }
    for (year in c(2017, 2022)) {
      june <- x[x$date == paste0(year, "-06-30"), ]
      survey <- ctx$disability[ctx$disability$year == year, ]
      correlations[[length(correlations) + 1]] <- cor_row(
        survey$value[match(june$area, survey$area)], june$rate,
        "disability", programme, key, year, "cases per 1000")
    }
    for (year in 2011:2025) {
      june <- x[x$date == paste0(year, "-06-30"), ]
      labour <- ctx$employment[ctx$employment$month == paste0(year, "-06"), ]
      correlations[[length(correlations) + 1]] <- cor_row(
        labour$value[match(june$area, labour$area)], june$rate,
        "unemployment", programme, key, year, "cases per 1000")
    }
  }
}
correlations <- do.call(rbind, correlations)
rownames(correlations) <- NULL

funding <- function() {
  catalog_url <- paste0("https://data.ontario.ca/api/3/action/package_show?id=",
                        "public-accounts-ministry-statements-and-schedules")
  catalog <- fromJSON(cached(catalog_url, "public-accounts-resources.json"))$result$resources
  selected <- grepl("^Spending:", catalog$name) & grepl("201[6-9]|202[0-5]", catalog$name) &
    grepl("-en|_en", catalog$url)
  catalog <- catalog[selected, ]
  stopifnot(nrow(catalog) == 10)
  out <- list()
  for (i in seq_len(nrow(catalog))) {
    raw <- read.csv(cached(catalog$url[i]), check.names = FALSE)
    fields <- c("Year", "Ministry Name", "Expenditure Category (Operating / Capital)",
                "Activity / Item", "Standard Account (Expense/Asset Name)",
                "Account Details (Expense/Asset Details)")
    for (field in fields) {
      column <- which(startsWith(normal(names(raw)), normal(field)))
      stopifnot(length(column) == 1)
      names(raw)[column] <- field
    }
    amount <- names(raw)[grepl("^Amount", names(raw))]
    stopifnot(length(amount) == 1)
    raw$amount <- as.numeric(gsub(",", "", raw[[amount]]))
    stopifnot(!anyNA(raw$amount))
    detail <- normal(raw[["Account Details (Expense/Asset Details)"]])
    standard <- normal(raw[["Standard Account (Expense/Asset Name)"]])
    year <- unique(raw$Year)
    stopifnot(length(year) == 1)
    for (programme in c("ODSP", "OW")) {
      target <- if (programme == "ODSP") "Ontario Disability Support Program - Financial Assistance" else
        "Ontario Works - Financial Assistance"
      hit <- detail == normal(target) & standard == "transferpayments"
      stopifnot(sum(hit) == 1)
      out[[length(out) + 1]] <- data.frame(year, programme, component = "Financial assistance",
        actual = raw$amount[hit], source = catalog$url[i])
    }
    edu <- raw[normal(raw[["Ministry Name"]]) %in% c("education", "ministryofeducation") &
                 normal(raw[["Activity / Item"]]) == "educationaloperations" &
                 grepl("Operating", raw[["Expenditure Category (Operating / Capital)"]]), ]
    # Keep the whole published item, with broadcasters visible. It is not a school-only total.
    if (nrow(edu)) {
      detail <- normal(edu[["Account Details (Expense/Asset Details)"]])
      group <- ifelse(grepl("ontarioeducation(al)?communicationsauthority", detail), "TVO",
        ifelse(grepl("^officedes", detail), "TFO",
        ifelse(grepl("jules", detail), "Centre Jules-Léger",
        ifelse(grepl("studentenhancement", detail), "Provincial Schools Student Enhancement Program",
        "Other educational operations"))))
      amounts <- aggregate(edu$amount, list(component = group), sum)
      stopifnot(abs(sum(amounts$x) - sum(edu$amount)) < .001,
                sum(group == "TVO") == 1, sum(group == "TFO") == 1)
      for (j in seq_len(nrow(amounts))) out[[length(out) + 1]] <- data.frame(
        year, programme = "Education", component = amounts$component[j],
        actual = amounts$x[j], source = catalog$url[i])
    }
  }
  out <- do.call(rbind, out)
  out <- out[order(out$year, out$programme, out$component), ]
  rownames(out) <- NULL
  estimates <- list()
  for (year in c("2024-25", "2025-26")) {
    for (ministry in c("education", "children-community-and-social-services")) {
      url <- paste0("https://www.ontario.ca/page/expenditure-estimates-ministry-", ministry, "-", year)
      rows <- html_rows(url, paste0("estimates-", ministry, "-", year, ".html"))
      if (ministry == "education") {
        hit <- rows[vapply(rows, function(r) length(r) >= 6 && r[1] == "2" &&
          normal(r[2]) == "educationaloperations", logical(1))]
        stopifnot(length(hit) == 1)
        value <- as.numeric(gsub(",", "", hit[[1]][3]))
        estimates[[length(estimates) + 1]] <- data.frame(year, programme = "Education", estimate = value, source = url)
      } else for (programme in c("ODSP", "OW")) {
        target <- if (programme == "ODSP") "Ontario Disability Support Program Financial Assistance" else
          "Ontario Works Financial Assistance"
        # The five-column operating-expense table; asset advances appear separately.
        hit <- rows[vapply(rows, function(r) length(r) == 5 && normal(r[2]) == normal(target) &&
          nzchar(r[4]) && !nzchar(r[3]), logical(1))]
        stopifnot(length(hit) == 1)
        numbers <- suppressWarnings(as.numeric(gsub(",", "", hit[[1]])))
        value <- numbers[is.finite(numbers) & numbers > 0]
        stopifnot(length(value) == 1)
        estimates[[length(estimates) + 1]] <- data.frame(year, programme, estimate = value, source = url)
      }
    }
  }
  estimates <- do.call(rbind, estimates)
  totals <- aggregate(out$actual, out[c("year", "programme")], sum)
  names(totals)[3] <- "actual"
  execution <- merge(estimates, totals, by = c("year", "programme"))
  execution$variance <- execution$actual - execution$estimate
  execution$variance_pct <- 100 * execution$variance / execution$estimate
  stopifnot(execution$estimate[execution$year == "2024-25" & execution$programme == "ODSP"] == 6274525200,
            execution$actual[execution$year == "2024-25" & execution$programme == "ODSP"] == 6227086582)
  caseloads <- list()
  for (programme in c("OW", "ODSP")) {
    raw <- read.csv(course_input(paste0("ont-sa-characteristic-", tolower(programme), "-ont.csv")))
    for (year in 2016:2025) {
      rows <- raw[(raw$year == year & raw$month %in% c(6, 9, 12)) |
                    (raw$year == year + 1 & raw$month == 3), ]
      stopifnot(nrow(rows) == 4)
      fiscal <- paste0(year, "-", substr(year + 1, 3, 4))
      spend <- totals$actual[totals$year == fiscal & totals$programme == programme]
      stopifnot(length(spend) == 1)
      caseloads[[length(caseloads) + 1]] <- data.frame(year = fiscal, programme,
        average_cases = mean(rows$cases), expense = spend,
        annual_per_case = spend / mean(rows$cases))
    }
  }
  caseloads <- do.call(rbind, caseloads)
  # A symmetric accounting decomposition; it does not identify policy effects.
  decomposition <- list()
  for (programme in c("OW", "ODSP")) {
    x <- caseloads[caseloads$programme == programme, ]
    for (i in 2:nrow(x)) {
      before <- x[i - 1, ]; after <- x[i, ]
      volume <- (after$average_cases - before$average_cases) *
        (after$annual_per_case + before$annual_per_case) / 2
      intensity <- (after$annual_per_case - before$annual_per_case) *
        (after$average_cases + before$average_cases) / 2
      delta <- after$expense - before$expense
      stopifnot(abs(volume + intensity - delta) < .001)
      decomposition[[length(decomposition) + 1]] <- data.frame(programme,
        earlier = before$year, later = after$year, delta, volume, intensity)
    }
  }
  # The broader Education item is audited above, but excluded from the comparable spending view.
  list(rows = out[out$programme %in% c("OW", "ODSP"), ],
       execution = execution[execution$programme %in% c("OW", "ODSP"), ], caseloads = caseloads,
       decomposition = do.call(rbind, decomposition))
}

household_rules <- function() {
  root <- "https://www.ontario.ca/document/ontario-disability-support-program-policy-directives-income-support/"
  basic_url <- paste0(root, "61-basic-needs")
  shelter_url <- paste0(root, "62-shelter-calculation")
  child_url <- paste0(root, "22-who-eligible")
  basic <- html_rows(basic_url, "odsp-basic-needs.html")
  shelter <- html_rows(shelter_url, "odsp-shelter.html")
  child_text <- clean(paste(readLines(cached(child_url, "odsp-dependent-children.html"), warn = FALSE), collapse = " "))
  stopifnot(grepl("school for the deaf", child_text, fixed = TRUE),
            grepl("no reduction in the benefit unit", child_text, fixed = TRUE))
  basic_row <- basic[vapply(basic, function(r) length(r) == 6 && identical(r[1:3], c("1", "0", "1")), logical(1))]
  stopifnot(length(basic_row) == 1)
  basic_amount <- as.numeric(gsub("[^0-9]", "", basic_row[[1]][4]))
  sizes <- 1:6
  cap <- sapply(sizes, function(size) {
    hit <- shelter[vapply(shelter, function(r) length(r) == 2 && startsWith(r[1], as.character(size)), logical(1))]
    stopifnot(length(hit) == 1)
    as.numeric(gsub("[^0-9]", "", hit[[1]][2]))
  })
  basic_text <- clean(paste(readLines("scratch/odsp-basic-needs.html", warn = FALSE), collapse = " "))
  stopifnot(grepl("supplement of \\$143", basic_text), basic_amount == 825,
            cap[2] == 959, grepl("July 2026", basic_text, fixed = TRUE))
  list(effective = "July 2026", basic = basic_amount, sole_parent = 143,
       shelter = as.list(setNames(cap, sizes)), basic_source = basic_url,
       shelter_source = shelter_url, child_source = child_url,
       employment_source = "https://www.ontario.ca/document/ontario-disability-support-program-policy-directives-employment-supports/21-program")
}

family_example <- function(children = 1, shelter_cost = 1200, rules = household_rules()) {
  stopifnot(children %in% 1:4, length(shelter_cost) == 1, is.finite(shelter_cost), shelter_cost >= 0)
  # One eligible disabled parent, all children under 18, no deductible income or other allowances.
  basic <- rules$basic + rules$sole_parent
  shelter <- min(shelter_cost, rules$shelter[[as.character(children + 1)]])
  data.frame(children, basic, shelter, before_boarding = basic + shelter,
             while_boarding = basic + shelter)
}

build_research <- function() {
  finance <- funding()
  rules <- household_rules()
  # Inspect every possible interval in each of the 405 area/category series.
  intervals <- 0L
  for (x in split(profiles, interaction(profiles$area, profiles$programme, profiles$key, drop = TRUE))) {
    x <- x[order(x$date), ]
    ij <- which(upper.tri(matrix(0, nrow(x), nrow(x))), arr.ind = TRUE)
    delta <- x$count[ij[, 2]] - x$count[ij[, 1]]
    growth <- pct_change(x$count[ij[, 1]], x$count[ij[, 2]])
    stopifnot(all(is.finite(delta)), !any(is.infinite(growth)))
    intervals <- intervals + nrow(ij)
  }
  metadata <- list(profiles = nrow(profiles), area_pairs = choose(nrow(area_names), 2),
                   cached_comparisons = nrow(pairs), intervals_checked = intervals,
                   context_checks = nrow(correlations))
  for (key in names(finance)) finance[[paste0(key, "_fields")]] <- names(finance[[key]])
  exported <- list(areas = area_names, categories = categories, windows = windows,
    profile_fields = names(profiles), profiles = profiles,
    change_fields = names(changes), changes = changes,
    pair_fields = names(pairs), pairs = pairs, correlations = correlations,
    finance = finance, household = rules, metadata = metadata)
  writeLines(paste0("window.RESEARCH = ", toJSON(exported, auto_unbox = TRUE, dataframe = "values",
    digits = 6, na = "null"), ";"), "site/data/research.js")
  london <- compare_areas(c("555", "543"), "ODSP", "moa60")
  ow <- compare_areas(c("555", "543"), "OW", "moa19")
  print(london, row.names = FALSE); print(ow, row.names = FALSE)
  print(finance$execution, row.names = FALSE)
  print(family_example(rules = rules), row.names = FALSE)
  print(metadata)
  invisible(exported)
}

if (sys.nframe() == 0) build_research()
