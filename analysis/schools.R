# From web/: Rscript analysis/schools.R
library(jsonlite)
library(sp)
options(stringsAsFactors = FALSE)

registry_url <- "https://data.ontario.ca/dataset/9831236f-6e01-447a-9e28-b9c6b3348631/resource/74aa6226-7798-4130-ba44-8546e3198186/download/school_board_contact_list_november2026_en_csv.csv"
registry_file <- file.path("scratch", basename(registry_url))
dir.create("scratch", showWarnings = FALSE)
if (!file.exists(registry_file)) download.file(registry_url, registry_file, mode = "wb", quiet = TRUE)
registry <- read.csv(registry_file, check.names = FALSE, fileEncoding = "latin1")
# The Ministry's complete hospital-board group; duplicated contact addresses are not schools.
boards <- unique(registry$`Board Number`[registry$`Board Type` == "Provincial/Hospital" &
  registry$`Board Number` != "B76686"])
stopifnot(length(boards) == 6)

course_file <- "../Files/sta313-project-datasets/ONT-SCHOOL/ont-school-demo-info.csv"
if (!file.exists(course_file)) {
  course_file <- "scratch/ont-school-demo-info.csv"
  if (!file.exists(course_file)) {
    text <- paste(readLines("site/data/data.js", warn = FALSE), collapse = "\n")
    original <- fromJSON(sub(";\\s*$", "", sub("^window\\.DATA\\s*=\\s*", "", text)))$sources$course
    root <- sub("/tree/", "/", sub("github.com", "raw.githubusercontent.com", original), fixed = TRUE)
    download.file(paste0(root, "/ONT-SCHOOL/ont-school-demo-info.csv"), course_file, mode = "wb", quiet = TRUE)
  }
}
raw <- read.csv(course_file, colClasses = "character", na.strings = "NA")
h <- raw[raw$board_number %in% boards, ]
stopifnot(nrow(h) == 48, !anyDuplicated(h[c("year", "school_number")]),
          all(table(h$year) == 6), all(h$board_type == "Provincial/Hospital"))
s <- data.frame(year = h$year, id = h$school_number, name = h$school_name,
  code = h$school_special_condition_code, stage = h$school_level, city = h$city,
  lon = as.numeric(h$longitude), lat = as.numeric(h$latitude), enrolment = h$enrolment,
  kind = "hospital", board = h$board_number)
s$institution <- s$name
s$external <- FALSE
s$location_source <- NA_character_
s$role_source <- NA_character_

# The course omits CCJL after 2018–19. Keep the 2023 location source distinct from the school year.
ccjl_layer <- "https://services1.arcgis.com/B6yKvIZqzuOr0jBR/ArcGIS/rest/services/ON_Publicly_Funded_Schools/FeatureServer/27"
where <- "USER_Board_Name = 'Consortium Centre Jules-Léger'"
fields <- paste(c("USER_School_Number", "USER_School_Name", "USER_School_Level",
  "USER_School_Special_Conditions", "USER_Board_Number", "USER_Street", "USER_City", "Status", "Score"),
  collapse = ",")
url <- paste0(ccjl_layer, "/query?f=json&outSR=4326&where=", URLencode(where, reserved = TRUE),
              "&outFields=", fields)
ccjl_file <- "scratch/ccjl-location-2023.json"
if (!file.exists(ccjl_file)) download.file(url, ccjl_file, mode = "wb", quiet = TRUE)
ccjl <- fromJSON(ccjl_file)$features
v <- ccjl$attributes
stopifnot(nrow(v) == 8, !anyDuplicated(v$USER_School_Number), all(v$USER_City == "Ottawa"), all(v$Score == 100),
          all(v$Status == "M"), all(grepl("281", v$USER_Street)),
          all(v$USER_School_Special_Conditions %in% c("Deaf", "Blind", "Deaf/Blind", "Demonstration")))
# 2024–25 operating status: CCJL annual report; no pupil outcomes or enrolment are imported.
role_source <- "https://ccjl.ca/wp-content/uploads/2026/02/CCJL-rapport-annuel-2025-vf-janv2026.pdf"
extra <- data.frame(year = "2024-2025", id = v$USER_School_Number, name = v$USER_School_Name,
  code = v$USER_School_Special_Conditions, stage = v$USER_School_Level, city = v$USER_City,
  lon = ccjl$geometry$x, lat = ccjl$geometry$y, enrolment = NA_character_,
  kind = "provincial", board = v$USER_Board_Number,
  institution = ifelse(v$USER_School_Special_Conditions == "Demonstration",
    "Centre Jules-Léger, demonstration", "Centre Jules-Léger, provincial"),
  external = TRUE, location_source = ccjl_layer, role_source)
stopifnot(!any(paste(extra$year, extra$id) %in% paste(raw$year, raw$school_number)))
s <- rbind(s, extra)
s$location <- ifelse(is.na(s$lon) | is.na(s$lat), NA, sprintf("%.6f,%.6f", s$lon, s$lat))

text <- paste(readLines("site/data/geography.js", warn = FALSE), collapse = "\n")
geo <- fromJSON(sub(";\\s*$", "", sub("^window\\.GEOGRAPHY\\s*=\\s*", "", text)),
                simplifyVector = FALSE)$areas
ring <- function(x) do.call(rbind, lapply(x, unlist))
inside <- function(x, y, geometry) {
  polygons <- if (geometry$type == "Polygon") list(geometry$coordinates) else geometry$coordinates
  found <- rep(FALSE, length(x))
  for (p in polygons) {
    r <- ring(p[[1]])
    hit <- point.in.polygon(x, y, r[, 1], r[, 2]) > 0
    if (length(p) > 1) for (hole in p[-1]) {
      r <- ring(hole)
      hit <- hit & point.in.polygon(x, y, r[, 1], r[, 2]) != 1
    }
    found <- found | hit
  }
  found
}
matches <- sapply(geo$features, function(f) inside(s$lon, s$lat, f$geometry))
codes <- sapply(geo$features, function(f) f$properties$CMAUID)
stopifnot(!anyNA(s$lon), !anyNA(s$lat), all(rowSums(matches) <= 1))
s$area <- apply(matches, 1, function(x) if (any(x)) codes[which(x)] else NA_character_)
s$status <- ifelse(is.na(s$area), "Outside assistance coverage", "Matched")
stopifnot(all(s$area[s$external] == "505"), length(unique(s$institution[s$external])) == 2,
          !anyDuplicated(s[c("year", "id")]))
latest <- s[s$year == "2024-2025" & s$kind == "hospital", ]
stopifnot(nrow(latest) == 6, all(latest$status == "Matched"),
          setequal(latest$area, c("535", "505", "559", "541", "539")),
          latest$area[latest$id == "425729"] == "535")
# Reported locations change from Oshawa to Ajax; they do not establish the move date.
stopifnot(s$area[s$id == "425729" & s$year == "2017-2018"] == "532")

# The complete dated TDSB DHH programme list is a separate layer, not Ministry school codes.
programme_url <- "https://www.google.com/maps/d/kml?mid=1zWAJDsEKmZF8Mx5h0Ip4_-pZTnNebvs&forcekml=1"
programme_file <- "scratch/tdsb-dhh-programmes-2026-27.kml"
if (!file.exists(programme_file)) download.file(programme_url, programme_file, mode = "wb", quiet = TRUE)
kml <- paste(readLines(programme_file, warn = FALSE), collapse = "\n")
stopifnot(grepl("ISP DHH Programs TDSB 2026-27", kml, fixed = TRUE))
blocks <- regmatches(kml, gregexpr("(?s)<Placemark>.*?</Placemark>", kml, perl = TRUE))[[1]]
tag <- function(x, name) sub(paste0("(?s).*?<", name, ">(.*?)</", name, ">.*"), "\\1", x, perl = TRUE)
programme_names <- vapply(blocks, tag, character(1), name = "name")
postal <- vapply(blocks, function(x) tag(sub('(?s).*?<Data name="Postal Code">(.*?)</Data>.*',
  "\\1", x, perl = TRUE), "value"), character(1))
street <- vapply(blocks, function(x) tag(sub('(?s).*?<Data name="Address">(.*?)</Data>.*',
  "\\1", x, perl = TRUE), "value"), character(1))
normal <- function(x) tolower(gsub("[^[:alnum:]]", "", x))
latest_tdsb <- raw[raw$year == "2024-2025" & raw$board_number == "B66052", ]
idx <- match(normal(programme_names), normal(latest_tdsb$school_name))
stopifnot(length(blocks) == 6, !anyNA(idx), !anyDuplicated(idx),
  all(normal(postal) == normal(latest_tdsb$postal_code[idx])),
  all(sub(" .*", "", street) == sub(" .*", "", latest_tdsb$street[idx])))
t <- latest_tdsb[idx, ]
programmes <- data.frame(year = t$year, id = t$school_number, name = t$school_name,
  code = t$school_special_condition_code, stage = t$school_level, city = t$city,
  lon = as.numeric(t$longitude), lat = as.numeric(t$latitude), enrolment = NA_character_,
  kind = "programme", board = t$board_number, institution = t$school_name, external = FALSE,
  programme_period = "2026-2027", role_source = "https://sites.google.com/tdsb.on.ca/tdsb-deaf-hard-of-hearing/programs/school-age-programs")
programmes$provision <- "Deaf/hard-of-hearing programme"
programmes$source_label <- "TDSB programme map, 2026–27"
# Named services only. Board-wide visiting teachers do not identify individual programme hosts.
peel <- "https://sites.google.com/pdsb.net/hearing-department/support"
tcdsb <- "https://www.tcdsb.org/o/specialservices/page/deaf-and-hard-of-hearing-intensive-support-program"
ocdsb <- "https://woodroffehs.ocdsb.ca/student-services/student-information"
tvdsb <- "https://media-002-ca.cdn.govstack.com/tvdsb-014-ca/media/bw0msesm/working-2026-27-spec-ed.pdf#page=94"
listed <- data.frame(
  id = c("063550", "252530", "229647", "781118", "784435", "702935", "577405",
         "954420", "413658", "927430", "920495"),
  board = c(rep("B66125", 3), rep("B67059", 3), rep("B66184", 2),
            "B66095", "B66044", "B66176"),
  postal = c("L5V1C2", "L6W2T7", "L6Y6B1", "M6G3X6", "M6B3L3", "M9R1V8", "K1G1N9",
             "K2B7M8", "L4E2P7", "N5Y1B5", "N2G1E3"),
  role_source = c(rep(peel, 3), rep(tcdsb, 2),
    "https://www.tcdsb.org/o/dantealighieri/page/academics",
    "https://vincentmasseyps.ocdsb.ca/our-school-landing/about-us", ocdsb,
    "https://oakridges-ps.yrdsb.ca/our-programs", tvdsb,
    "https://kci.wrdsb.ca/specialty-programs/special-education/"),
  provision = c(rep("Deaf/hard-of-hearing Learning Hub", 3),
    rep("Deaf/hard-of-hearing intensive support programme", 2),
    rep("Deaf/hard-of-hearing programme", 3), "Regional hearing classes",
    "Deaf/hard-of-hearing secondary class", "Hearing Services; placement model unspecified"),
  source_label = c(rep("Peel programme page", 3), rep("TCDSB programme page", 2),
    "School academics page", "School programme page", "School DHH counselling and staff listings",
    "School programme page", "TVDSB plan, 2026–27, p. 92", "School Learning Services page"))
latest_raw <- raw[raw$year == "2024-2025", ]
idx <- match(listed$id, latest_raw$school_number)
expected <- c("Britannia Public School", "Helen Wilson Public School", "Whaley's Corners Public School",
  "St Bruno/St. Raymond Catholic School", "Sts Cosmas and Damian Catholic School",
  "Dante Alighieri Academy", "Vincent Massey Public School", "Woodroffe High School",
  "Oak Ridges Public School", "Montcalm Secondary School",
  "Kitchener Waterloo Collegiate and Vocational School")
stopifnot(!anyNA(idx), !anyDuplicated(idx),
  all(listed$board == latest_raw$board_number[idx]),
  all(normal(expected) == normal(latest_raw$school_name[idx])),
  all(normal(listed$postal) == normal(latest_raw$postal_code[idx])))
u <- latest_raw[idx, ]
added <- data.frame(year = u$year, id = u$school_number, name = u$school_name,
  code = u$school_special_condition_code, stage = u$school_level, city = u$city,
  lon = as.numeric(u$longitude), lat = as.numeric(u$latitude), enrolment = NA_character_,
  kind = "programme", board = u$board_number, institution = u$school_name, external = FALSE,
  programme_period = ifelse(listed$id == "927430", "2026-2027", "Undated listing"),
  role_source = listed$role_source, provision = listed$provision, source_label = listed$source_label)
programmes <- rbind(programmes, added)
programmes$checked <- "2026-12-03"
programmes$street <- latest_raw$street[match(programmes$id, latest_raw$school_number)]
pm <- sapply(geo$features, function(f) inside(programmes$lon, programmes$lat, f$geometry))
stopifnot(all(rowSums(pm) == 1))
programmes$area <- apply(pm, 1, function(x) codes[which(x)])
programmes$location <- sprintf("%.6f,%.6f", programmes$lon, programmes$lat)
programmes$status <- "Matched"
stopifnot(nrow(programmes) == 17, !anyDuplicated(programmes$id),
  setequal(programmes$area, c("535", "505", "555", "541")),
  !any(programmes$code %in% c("Deaf", "Blind", "Deaf/Blind", "Demonstration")))
out <- list(schools = s, source = registry_url,
  definition = "https://www.ontario.ca/document/special-education-ontario-policy-and-resource-guide-kindergarten-grade-12/hospital-boards",
  registry_date = "November 2026", ccjl_location_source = ccjl_layer,
  ccjl_location_period = "2023 geocoded location", ccjl_role_source = role_source,
  programmes = programmes, programme_source = programme_url)
writeLines(paste0("window.SCHOOLSUPPORT = ", toJSON(out, auto_unbox = TRUE, na = "null", digits = 8), ";"),
           "site/data/schools.js")
print(latest[c("id", "name", "city", "area")], row.names = FALSE)
print(programmes[c("id", "name", "area", "provision")], row.names = FALSE)
