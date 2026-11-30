# Read the original tables in chunks and retain only the required series.
table_rows <- function(id, pattern) {
  file <- paste0("scratch/", id, "-eng.zip")
  if (!file.exists(file)) {
    url <- paste0("https://www150.statcan.gc.ca/n1/tbl/csv/", id, "-eng.zip")
    download.file(url, paste0(file, ".part"), mode = "wb", method = "libcurl",
                  headers = c("User-Agent" = "Mozilla/5.0"))
    stopifnot(file.rename(paste0(file, ".part"), file))
  }
  con <- unz(file, paste0(id, ".csv"), encoding = "UTF-8")
  open(con)
  on.exit(close(con))
  header <- sub("^\ufeff", "", readLines(con, n = 1))
  selected <- character()
  repeat {
    chunk <- readLines(con, n = 100000)
    if (!length(chunk)) break
    selected <- c(selected, chunk[grepl(pattern, chunk)])
  }
  x <- read.csv(text = c(header, selected), check.names = FALSE)
  # Suppressed or unreliable values remain missing; retain caution flags.
  x$VALUE[x$STATUS %in% c("F", "x", "..", "...", "E/F")] <- NA_real_
  x
}

area_key <- unique(a[c("area", "name")])
area_key$tax <- paste0(area_key$name, ", Ontario")
area_key$tax[area_key$area == "505"] <- "Ottawa-Gatineau, Ontario part"
area_key$population <- paste0(gsub("-", " - ", area_key$name), " (CMA), Ontario")
area_key$population[area_key$area == "505"] <- "Ottawa - Gatineau (CMA), Ontario part, Ontario"
area_key$employment <- area_key$tax
area_key$employment[area_key$area == "505"] <- "Ottawa-Gatineau, Ontario part, Ontario/Quebec"

x <- table_rows("17100148", '\\(CMA\\).*Ontario.*"Total - gender","All ages"')
x <- x[x$GEO %in% area_key$population, ]
stopifnot(all(x$UOM == "Persons"), all(x$SCALAR_FACTOR == "units"))
population <- data.frame(area = area_key$area[match(x$GEO, area_key$population)],
  year = as.integer(x$REF_DATE), population = x$VALUE, flag = x$STATUS)
stopifnot(!anyDuplicated(population[c("area", "year")]), all(population$population > 0),
          length(unique(population$area)) == 15)

x <- table_rows("11100018", '"All family units in low income","Family types with or without children","All persons","Percentage of persons in low income"')
x <- x[x$GEO %in% area_key$tax, ]
stopifnot(all(x$UOM == "Percent"), all(x$SCALAR_FACTOR == "units"))
income <- data.frame(area = area_key$area[match(x$GEO, area_key$tax)],
  year = as.integer(x$REF_DATE), low_income = x$VALUE, flag = x$STATUS)
stopifnot(!anyDuplicated(income[c("area", "year")]), length(unique(income$area)) == 15,
          all(income$low_income >= 0 & income$low_income <= 100, na.rm = TRUE))

x <- table_rows("13100750", '"Persons with disabilities"')
disability_names <- c(area_key$tax[area_key$area != "505"], "Belleville, Ontario")
x <- x[x$GEO %in% disability_names, ]
stopifnot(all(x$`Age group` == "Total, 15 years and over"))
x$area <- c(area_key$area[area_key$area != "505"], "outside")[match(x$GEO, disability_names)]
disability <- data.frame()
for (year in sort(unique(x$REF_DATE))) {
  get <- function(label) x[x$REF_DATE == year & x$Estimates == label, ]
  p <- get("Percentage of persons")
  lo <- get("Low 95% confidence interval, percentage of persons")
  hi <- get("High 95% confidence interval, percentage of persons")
  disability <- rbind(disability, data.frame(area = p$area, year = as.integer(year),
    value = p$VALUE, lower = lo$VALUE[match(p$area, lo$area)],
    upper = hi$VALUE[match(p$area, hi$area)], flag = p$STATUS))
}
stopifnot(!anyDuplicated(disability[c("area", "year")]),
          all(disability$lower <= disability$value & disability$value <= disability$upper, na.rm = TRUE))

x <- table_rows("14100459", '"Unemployment rate","(Estimate|Standard error of estimate)","Seasonally adjusted"')
x <- x[x$GEO %in% area_key$employment, ]
stopifnot(all(x$UOM == "Percent"), all(x$SCALAR_FACTOR == "units"))
v <- x[x$Statistics == "Estimate", ]
se <- x[x$Statistics == "Standard error of estimate", ]
employment <- data.frame(area = area_key$area[match(v$GEO, area_key$employment)],
  month = v$REF_DATE, value = v$VALUE, flag = v$STATUS,
  se = se$VALUE[match(paste(v$GEO, v$REF_DATE), paste(se$GEO, se$REF_DATE))])
stopifnot(!anyDuplicated(employment[c("area", "month")]), length(unique(employment$area)) == 15,
          all(employment$value >= 0 & employment$value <= 100, na.rm = TRUE))

# June 30 case counts use the July 1 population of the same year.
# Area codes match, but the assistance file does not identify its boundary vintage.
june <- a[format(a$date, "%m") == "06", ]
june$year <- as.integer(format(june$date, "%Y"))
rates <- merge(june, population, by = c("area", "year"))
rates$rate <- 1000 * rates$cases / rates$population
rates$count_rank <- ave(-rates$cases, interaction(rates$programme, rates$year), FUN = rank)
rates$rate_rank <- ave(-rates$rate, interaction(rates$programme, rates$year), FUN = rank)
stopifnot(!anyDuplicated(rates[c("area", "programme", "year")]),
          all(table(rates$programme, rates$year) == 15))

external <- list(population = population, income = income, disability = disability,
                 employment = employment, rates = rates[c("area", "programme", "year", "cases", "population", "rate", "count_rank", "rate_rank")])
