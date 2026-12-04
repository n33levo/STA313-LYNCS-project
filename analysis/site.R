# From the repository root: Rscript analysis/site.R
library(jsonlite)
options(stringsAsFactors = FALSE, scipen = 99)

read_export <- function(path) {
  text <- paste(readLines(path, warn = FALSE), collapse = "\n")
  fromJSON(sub(";\\s*$", "", sub("^window\\.[A-Z]+\\s*=\\s*", "", text)))
}
d <- read_export("site/data/data.js")
ctx <- read_export("site/data/context.js")
a <- d$cases
p <- ctx$population

# Check the website's case values against the unchanged course files.
course_file <- function(name, folder) {
  paths <- c(file.path("scratch", name),
             file.path("../Files/sta313-project-datasets", folder, name))
  found <- paths[file.exists(paths)]
  if (length(found)) return(read.csv(found[1], colClasses = "character"))
  url <- sub("github.com", "raw.githubusercontent.com", d$sources$course)
  url <- sub("/tree/", "/", url, fixed = TRUE)
  read.csv(paste(url, folder, name, sep = "/"), colClasses = "character")
}
for (programme in c("OW", "ODSP")) {
  name <- paste0("ont-sa-characteristic-", tolower(programme), "-cma.csv")
  raw <- course_file(name, "ONT-SA")
  first <- as.Date(sprintf("%s-%02d-01", raw$year, as.integer(raw$month)))
  raw$date <- as.character(as.Date(format(first + 31, "%Y-%m-01")) - 1)
  x <- a[a$programme == programme, ]
  idx <- match(paste(x$area, x$date), paste(raw$cma_code, raw$date))
  stopifnot(!anyNA(idx), nrow(x) == nrow(raw), !anyDuplicated(idx))
  fields <- intersect(c("cases", "fts", "ftsp", "ftc", "age24", "age2554", "age55",
                        "fs1", "fs2", "fs3", grep("^moa", names(x), value = TRUE)), names(raw))
  for (key in fields) stopifnot(identical(as.numeric(x[[key]]), as.numeric(raw[[key]][idx])))
}

# Re-read the cached Statistics Canada tables in R, without rebuilding the figures.
sources <- new.env()
sources$a <- transform(a, date = as.Date(date))
source("analysis/external.R", local = sources)
for (key in names(ctx)) {
  stopifnot(isTRUE(all.equal(ctx[[key]], sources$external[[key]],
                            tolerance = 1e-6, check.attributes = FALSE)))
}

# Institution names: https://www.pdsbnet.ca/schools
# W. Ross Macdonald's Blind and Deaf/Blind rows belong to one school.
ids <- list(
  "Ernest C. Drury" = c("417580", "909190"),
  "Trillium" = c("554596", "909203"),
  "Robarts" = c("480452", "947202"),
  "Amethyst" = c("487210", "947229"),
  "Sir James Whitney" = c("417572", "941840"),
  "Sagonaska" = c("554600", "941859"),
  "W. Ross Macdonald" = c("135470", "932310", "417564", "932302"),
  "Centre Jules-Léger, provincial" = c("099082", "099090", "900540"),
  "Centre Jules-Léger, demonstration" = c("099074", "900559")
)
schools <- setNames(rep(names(ids), lengths(ids)), unlist(ids, use.names = FALSE))
s <- d$schools
raw <- course_file("ont-school-demo-info.csv", "ONT-SCHOOL")
idx <- match(paste(s$year, s$id), paste(raw$year, raw$school_number))
stopifnot(!anyNA(idx), all(s$name == raw$school_name[idx]),
          all(s$code == raw$school_special_condition_code[idx]),
          all(s$stage == raw$school_level[idx]), all(s$city == raw$city[idx]),
          sum(raw$school_special_condition_code %in% unique(s$code)) == nrow(s),
          !anyNA(schools[s$id]))
stopifnot(isTRUE(all.equal(s$lon, as.numeric(raw$longitude[idx]))),
          isTRUE(all.equal(s$lat, as.numeric(raw$latitude[idx]))),
          identical(s$enrolment, raw$enrolment[idx]))
latest <- s[s$year == "2024-2025", ]
stopifnot(length(unique(schools[latest$id])) == 7,
          length(unique(latest$city)) == 4, nrow(latest) == 16)
# Schools in each municipality share an assistance area; markers retain source coordinates.
city_areas <- split(s$area, paste(s$year, s$city))
stopifnot(all(vapply(city_areas, function(x) length(unique(x)) == 1, logical(1))))
stopifnot(sum(latest$enrolment == "SP") == 13, sum(s$enrolment == "SP") == 112,
          all(grepl("^[0-9]+$|^SP$", s$enrolment)),
          identical(latest$enrolment[match(c("417580", "909190", "932302"), latest$id)],
                    c("65", "75", "80")))

case_row <- function(programme, area, date) {
  a[a$programme == programme & a$area == area & a$date == date, ]
}
comparison <- function(programme, area, key, earlier, later) {
  x <- case_row(programme, area, earlier)
  y <- case_row(programme, area, later)
  stopifnot(nrow(x) == 1, nrow(y) == 1)
  start <- x[[key]]
  end <- y[[key]]
  data.frame(programme, area, key, earlier, later, start, end,
             change = end - start, change_pct = if (start > 0) 100 * (end / start - 1) else NA,
             share_start = 100 * start / x$cases, share_end = 100 * end / y$cases)
}
population_ranks <- function(programme, key, year) {
  rows <- a[a$programme == programme & a$date == paste0(year, "-06-30"), ]
  rows$population <- p$population[match(paste(rows$area, year), paste(p$area, p$year))]
  stopifnot(nrow(rows) == 15, !anyNA(rows$population))
  rows$value <- rows[[key]]
  rows$rate <- 1000 * rows$value / rows$population
  rows$count_rank <- rank(-rows$value)
  rows$rate_rank <- rank(-rows$rate)
  rows[c("area", "value", "population", "rate", "count_rank", "rate_rank")]
}
annual_shares <- function(programme, key, year) {
  rows <- a[a$programme == programme & substr(a$date, 1, 4) == year, ]
  stopifnot(all(table(rows$area) == 4))
  out <- aggregate(rows[c(key, "cases")], list(area = rows$area), sum)
  out$share <- 100 * out[[key]] / out$cases
  merge(out, ctx$income[ctx$income$year == year, ], by = "area")
}
disability_check <- function(year) {
  rows <- merge(population_ranks("ODSP", "cases", year),
                ctx$disability[ctx$disability$year == year, ], by = "area",
                suffixes = c("_cases", "_survey"))
  rows <- rows[!is.na(rows$value_survey) & !is.na(rows$rate), ]
  data.frame(year, n = nrow(rows), r = cor(rows$value_survey, rows$rate),
             caution = sum(rows$flag == "E", na.rm = TRUE))
}

earlier <- "2015-06-30"
later <- "2025-06-30"
x <- population_ranks("ODSP", "cases", 2015)
y <- population_ranks("ODSP", "cases", 2025)
y <- y[match(x$area, y$area), ]
opening <- list(earlier = earlier, later = later, areas = nrow(x),
                counts_up = sum(y$value > x$value), rates_down = sum(y$rate < x$rate))
stopifnot(opening$counts_up == 14, opening$rates_down == 13)

start <- a[a$programme == "ODSP" & a$date == earlier, ]
end <- a[a$programme == "ODSP" & a$date == later, ]
end <- end[match(start$area, end$area), ]
duration <- list(earlier = earlier, later = later,
  start = 100 * sum(start$moa60) / sum(start$cases),
  end = 100 * sum(end$moa60) / sum(end$cases),
  areas_up = sum(end$moa60 / end$cases > start$moa60 / start$cases))
stopifnot(duration$areas_up == 15, round(duration$start, 1) == 63.7,
          round(duration$end, 1) == 72.2)
disability <- do.call(rbind, lapply(c(2017, 2022), disability_check))
stopifnot(disability$r[disability$year == 2022] > .806,
          disability$r[disability$year == 2022] < .808,
          disability$caution[disability$year == 2022] == 7)

example <- do.call(rbind, lapply(c("555", "543"), function(area)
  comparison("ODSP", area, "ftsp", earlier, later)))
stopifnot(identical(example$end, c(1680L, 659L)),
          all(example$change == c(493, 30)))
print(example, row.names = FALSE)
print(population_ranks("ODSP", "ftsp", 2025)[c(9, 11), ], row.names = FALSE)
print(disability, row.names = FALSE)

# These values feed the opening and conditional duration finding.
# Other views use the same formulas in comparison(), population_ranks() and annual_shares().
guide <- list(schools = as.list(schools), opening = opening,
              duration = duration, disability = disability,
              release = paste0("Cases through ", format(as.Date(max(a$date)), "%B %Y"),
                               " · population: ", max(p$year), " · schools: ",
                               sub("-", "–", max(s$year), fixed = TRUE)))
writeLines(paste0("window.GUIDE = ", toJSON(guide, auto_unbox = TRUE,
           na = "null", digits = 10), ";"), "site/data/guide.js")

# Browser checks compare the page with these R results; no extra public data file.
dir.create("scratch", showWarnings = FALSE)
checks <- list()
for (programme in c("OW", "ODSP")) {
  keys <- c("cases", "fts", "ftsp", "ftc", "age24", "age2554", "age55", "fs1", "fs2", "fs3",
            if (programme == "OW") c("moa04", "moa512", "moa1318", "moa19") else
              c("moa035", "moa3659", "moa60"))
  for (year in c(2003, 2015, 2025)) for (key in keys) {
    id <- paste(programme, key, year, sep = "-")
    checks[[id]] <- population_ranks(programme, key, year)
  }
}
income <- annual_shares("ODSP", "ftsp", 2023)
employment <- lapply(c("555", "543"), function(area) {
  ow <- comparison("OW", area, "cases", "2019-06-30", "2020-06-30")
  labour <- ctx$employment[ctx$employment$area == area &
                            ctx$employment$month %in% c("2019-06", "2020-06"), ]
  list(area = area, cases = ow, unemployment = labour)
})
write_json(list(ranks = checks, example = example, income = income,
                employment = employment), "scratch/site-checks.json",
           auto_unbox = TRUE, digits = 10, na = "null")
cat("Course values, school counts and website comparisons checked.\n")
