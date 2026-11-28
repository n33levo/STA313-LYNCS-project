ink <- "#252525"
blue <- "#2166ac"
grey <- "#777777"
paper <- "#faf9f6"
colours <- c(OW = grey, ODSP = blue)
theme_set(theme_minimal(base_size = 12, base_family = "sans") +
  theme(panel.grid.minor = element_blank(), panel.grid.major.y = element_blank(),
        panel.grid.major.x = element_line(colour = "#dedbd5", linewidth = 0.3),
        plot.title = element_text(family = "serif", size = 21, colour = ink),
        plot.subtitle = element_text(colour = grey, margin = margin(b = 16)),
        plot.caption = element_text(hjust = 0, colour = grey, margin = margin(t = 15)),
        axis.title = element_text(size = 11), axis.text = element_text(colour = ink),
        legend.position = "top", legend.title = element_blank(),
        plot.margin = margin(18, 24, 18, 18), strip.text = element_text(face = "bold")))
save_fig <- function(p, name, w = 10, h = 6) {
  ggsave(file.path("analysis/figures", paste0(name, ".png")), p, width = w, height = h,
         dpi = 220, bg = paper)
}

# A record-to-location comparison, rather than sixteen campus symbols.
x <- aggregate(id ~ city, latest, length)
names(x)[2] <- "records"
y <- aggregate(location ~ city, unique(latest[c("city", "location")]), length)
x <- merge(x, y, by = "city")
x$label <- c(Belleville = "Belleville\nOutside coverage", Brantford = "Brantford CMA",
              London = "London CMA", Milton = "Milton\nToronto CMA")[x$city]
x$label <- factor(x$label, levels = rev(x$label))
p <- ggplot(x, aes(y = label)) +
  geom_segment(aes(x = location, xend = records, yend = label), colour = "#bababa", linewidth = 1) +
  geom_point(aes(x = records, colour = "School records", shape = "School records"), size = 4) +
  geom_point(aes(x = location, colour = "Reported locations", shape = "Reported locations"), size = 4) +
  scale_colour_manual(name = NULL, breaks = c("School records", "Reported locations"),
                      values = c("School records" = blue, "Reported locations" = ink)) +
  scale_shape_manual(name = NULL, breaks = c("School records", "Reported locations"),
                     values = c("School records" = 16, "Reported locations" = 1)) +
  scale_x_continuous(breaks = 0:5, limits = c(0, 5)) +
  labs(title = "Sixteen records, five reported locations", subtitle = "Selected school codes, 2024-2025",
       x = "Count", y = NULL,
       caption = "Shared coordinates are counted once. Locations are not verified campus boundaries.\nSource: course school file; 2021 CMA reference geography.")
save_fig(p, "01-school-locations", h = 4.8)

# Two aligned count scales; the school selection does not remove other areas.
order <- now$name[now$programme == "ODSP"][order(now$cases[now$programme == "ODSP"])]
x <- now
x$name <- factor(x$name, levels = order)
p <- ggplot(x, aes(cases / 1000, name, colour = programme)) +
  geom_segment(aes(x = 0, xend = cases / 1000, yend = name), linewidth = 0.6) +
  geom_point(size = 2.6) +
  geom_text(aes(label = format(cases, big.mark = ",", trim = TRUE)), hjust = -0.25, size = 3) +
  facet_grid(. ~ programme) + scale_colour_manual(values = colours) +
  scale_x_continuous(limits = c(0, max(x$cases) / 1000 * 1.2), breaks = c(0, 50, 100)) +
  labs(title = "Compare caseloads on the same scale", subtitle = "All 15 covered areas, March 2025",
       x = "Cases (thousands)", y = NULL,
       caption = "A case is one person or a family unit. Totals are not adjusted for area population.\nSource: course OW and ODSP CMA files.") + theme(legend.position = "none")
save_fig(p, "02-area-comparison", h = 7)

x <- a
x$index <- ave(x$cases, interaction(x$programme, x$area), FUN = function(v) 100 * v / v[1])
x$name <- factor(x$name, levels = sort(unique(x$name)))
p <- ggplot(x, aes(date, index, colour = programme, linetype = programme)) +
  geom_hline(yintercept = 100, colour = "#bdbdbd", linewidth = 0.35) +
  geom_vline(xintercept = as.Date("2025-03-31"), colour = "#bdbdbd", linetype = "dotted") +
  geom_line(linewidth = 0.55) + facet_wrap(~ name, ncol = 3) +
  scale_colour_manual(values = colours) + scale_linetype_manual(values = c(OW = "dashed", ODSP = "solid")) +
  scale_x_date(breaks = as.Date(paste0(c(2003, 2014, 2026), "-03-31")), date_labels = "%Y") +
  labs(title = "A different history in each area", subtitle = "March 2003 = 100; shared scale across all panels",
       x = NULL, y = "Caseload index",
       caption = "Dotted line: March 2025, paired with the latest school year. Index lines compare change, not caseload size.\nSource: course OW and ODSP CMA files. Historical boundary equivalence is unconfirmed.") +
  theme(panel.grid.major.x = element_blank(), panel.grid.major.y = element_line(colour = "#e5e2dc", linewidth = .25))
save_fig(p, "03-caseload-histories", h = 10)

x <- do.call(rbind, lapply(c("fts", "ftsp", "ftc"), function(v)
  data.frame(name = now$name, programme = now$programme, type = v, pct = 100 * now[[v]] / now$cases)))
x$name <- factor(x$name, levels = order)
x$type <- factor(x$type, levels = c("fts", "ftsp", "ftc"),
                  labels = c("Single, without children", "Single parent", "Couple, with or without children"))
p <- ggplot(x, aes(pct, name, colour = programme, shape = programme)) +
  geom_point(size = 2.7, position = position_dodge(width = 0.45)) + facet_grid(. ~ type) +
  scale_colour_manual(values = colours) + scale_shape_manual(values = c(OW = 1, ODSP = 16)) +
  scale_x_continuous(limits = c(0, 100), breaks = c(0, 50, 100)) +
  labs(title = "Who makes up the caseload?", subtitle = "Family type, March 2025",
       x = "Percentage of cases within each area and programme", y = NULL,
       caption = "Each programme's three family categories sum to 100%. These are family units, not individual recipients.\nSource: course OW and ODSP CMA files.")
save_fig(p, "04-family-composition", w = 12, h = 7)

# Category changes add to the change in total cases.
rust <- "#a34b2d"
pair_colours <- c(London = blue, Brantford = rust)
start <- a[a$date == as.Date("2015-03-31") & a$area %in% c("543", "555"), ]
end <- a[a$date == as.Date("2025-03-31") & a$area %in% c("543", "555"), ]
start <- start[match(paste(end$programme, end$area), paste(start$programme, start$area)), ]
age_keys <- c("age24", "age2554", "age55")
changes <- do.call(rbind, lapply(age_keys, function(key) data.frame(
  programme = end$programme, name = end$name, age = key, change = end[[key]] - start[[key]])))
changes$age <- factor(changes$age, levels = rev(age_keys),
                      labels = rev(c("24 or younger", "25–54", "55 or older")))
stopifnot(all(aggregate(change ~ programme + name, changes, sum)$change ==
  (end$cases - start$cases)[match(paste(aggregate(change ~ programme + name, changes, sum)$programme,
  aggregate(change ~ programme + name, changes, sum)$name), paste(end$programme, end$name))]))
p <- ggplot(changes, aes(change, age, colour = name)) +
  geom_vline(xintercept = 0, colour = grey, linewidth = .4) +
  geom_segment(aes(x = 0, xend = change, yend = age), linewidth = 3) +
  geom_text(aes(label = sprintf("%+d", change), hjust = ifelse(change >= 0, -.25, 1.25)), size = 3.4) +
  facet_grid(name ~ programme) + scale_colour_manual(values = pair_colours) +
  scale_x_continuous(limits = c(-2200, 2400), breaks = c(-2000, -1000, 0, 1000, 2000)) +
  labs(title = "Which age groups account for the change?", subtitle = "March 2015 to March 2025 · primary applicant's age",
       x = "Change in cases", y = NULL,
       caption = "The three categories add to each area's total change. They do not track people as they age.\nSource: course OW and ODSP files. Historical boundary equivalence is unconfirmed.") +
  theme(legend.position = "none")
save_fig(p, "05-age-changes", w = 11, h = 6.5)

x <- rates[rates$programme == "ODSP" & rates$year == 2025, ]
x$highlight <- ifelse(x$name %in% names(pair_colours), x$name, "Other")
x <- x[order(x$highlight != "Other"), ]
p <- ggplot(x) +
  geom_segment(aes(x = 0, xend = 1, y = count_rank, yend = rate_rank, colour = highlight), linewidth = .7) +
  geom_point(aes(x = 0, y = count_rank, colour = highlight), size = 2) +
  geom_point(aes(x = 1, y = rate_rank, colour = highlight), size = 2) +
  geom_text(aes(x = -.03, y = count_rank, label = paste(name, format(cases, big.mark = ",", trim = TRUE)),
                colour = highlight), hjust = 1, size = 3.1) +
  geom_text(aes(x = 1.03, y = rate_rank, label = paste(sprintf("%.1f", rate), name), colour = highlight),
            hjust = 0, size = 3.1) +
  annotate("text", x = c(0, 1), y = .1, label = c("Total cases", "Cases per 1,000 residents"), size = 3.6) +
  scale_colour_manual(values = c(pair_colours, Other = "#999999")) +
  scale_x_continuous(limits = c(-1.25, 2.25)) + scale_y_reverse(limits = c(15.5, -.2)) +
  labs(title = "Area population changes the comparison", subtitle = "ODSP · June 2025 · exploratory rankings, highest first",
       caption = "June 30 cases / July 1 population × 1,000. Cases may represent families.\nPopulation uses 2021 boundaries; the assistance boundary vintage is unknown.\nSources: course ODSP file; Statistics Canada, Table 17-10-0148-01.") +
  theme(legend.position = "none", axis.title = element_blank(), axis.text = element_blank(),
        panel.grid = element_blank(), panel.grid.major.x = element_blank())
save_fig(p, "06-population-rankings", w = 12, h = 8)

x <- disability[disability$year == 2022, ]
x$name <- area_key$name[match(x$area, area_key$area)]
x$name[x$area == "outside"] <- "Belleville (outside assistance coverage)"
x$highlight <- ifelse(x$name %in% names(pair_colours), x$name, "Other")
x$label <- paste0(x$name, ifelse(x$flag == "E", "*", ""))
x$label <- factor(x$label, levels = x$label[order(x$value)])
p <- ggplot(x, aes(value, label, colour = highlight)) +
  geom_segment(aes(x = lower, xend = upper, yend = label), linewidth = .9) +
  geom_point(size = 2.5) + scale_colour_manual(values = c(pair_colours, Other = "#85898b")) +
  scale_x_continuous(limits = c(0, 60), breaks = seq(0, 60, 10)) +
  labs(title = "Disability estimates have different levels of precision", subtitle = "2022 · people aged 15 and over in private dwellings",
       x = "Percentage with a disability · published 95% confidence interval", y = NULL,
       caption = "* Use with caution. Ottawa-Gatineau is omitted because its published estimate includes Quebec.\nThese estimates do not measure eligibility for ODSP or unmet need.\nSource: Statistics Canada, Table 13-10-0750-01.") + theme(legend.position = "none")
save_fig(p, "07-disability-context", w = 11, h = 7)

annual <- aggregate(cbind(cases, ftsp) ~ programme + area, a[format(a$date, "%Y") == "2023", ], mean)
annual$share <- 100 * annual$ftsp / annual$cases
x <- merge(annual, income[income$year == 2023, ], by = "area")
x$name <- area_key$name[match(x$area, area_key$area)]
x$highlight <- ifelse(x$name %in% names(pair_colours), x$name, "Other")
stopifnot(nrow(x) == 30)
p <- ggplot(x, aes(low_income, share, colour = highlight)) +
  geom_point(size = 2.5) +
  geom_text(data = x[x$highlight != "Other", ], aes(label = name), vjust = -1.1, size = 3) +
  facet_grid(. ~ programme) + scale_colour_manual(values = c(pair_colours, Other = "#b2b6b7")) +
  scale_x_continuous(limits = c(0, 25), breaks = seq(0, 25, 5)) +
  scale_y_continuous(limits = c(0, 50), breaks = seq(0, 50, 10)) +
  labs(title = "Similar income context, different caseload composition", subtitle = "2023 · 15 metropolitan areas",
       x = "Tax filers and dependants in low income (%)", y = "Single-parent cases (% of average quarterly cases)",
       caption = "Shares divide the mean of four single-parent counts by the mean of four total counts.\nIncome uses the after-tax Census Family Low Income Measure. Area definitions can differ between sources.\nSources: course OW/ODSP files; Statistics Canada, Table 11-10-0018-01.") +
  theme(legend.position = "none", panel.grid.major.x = element_blank(),
        panel.grid.major.y = element_line(colour = "#dedbd5", linewidth = .3))
save_fig(p, "08-income-context", w = 11, h = 6)

labour <- employment[employment$area %in% c("543", "555") & employment$month <= "2026-03", ]
first <- as.Date(paste0(labour$month, "-01"))
labour$date <- as.Date(format(first + 31, "%Y-%m-01")) - 1
labour$name <- area_key$name[match(labour$area, area_key$area)]
ow_history <- a[a$programme == "OW" & a$area %in% c("543", "555") & a$date >= as.Date("2011-01-01"), ]
x <- rbind(data.frame(name = labour$name, date = labour$date, value = labour$value, measure = "Unemployment (%)"),
           data.frame(name = ow_history$name, date = ow_history$date, value = ow_history$cases, measure = "OW cases"))
x$measure <- factor(x$measure, levels = c("OW cases", "Unemployment (%)"))
p <- ggplot(x, aes(date, value, colour = name)) +
  annotate("rect", xmin = as.Date("2019-06-30"), xmax = as.Date("2020-06-30"),
           ymin = -Inf, ymax = Inf, fill = "#e7e4de", alpha = .6) +
  geom_line(linewidth = .65) + geom_blank(aes(y = 0)) +
  facet_grid(measure ~ name, scales = "free_y") + scale_colour_manual(values = pair_colours) +
  scale_x_date(breaks = as.Date(paste0(c(2011, 2015, 2020, 2025), "-01-01")), date_labels = "%Y") +
  labs(title = "Unemployment and assistance can move differently", subtitle = "London and Brantford · January 2011 to March 2026",
       x = NULL, y = NULL,
       caption = "Shading: June 2019 to June 2020. Unemployment rose in both areas while OW cases fell.\nUnemployment is a seasonally adjusted three-month moving average; OW counts are quarterly snapshots.\nSources: course OW file; Statistics Canada, Table 14-10-0459-01. The series do not explain the cause.") +
  theme(legend.position = "none", panel.grid.major.x = element_blank(),
        panel.grid.major.y = element_line(colour = "#dedbd5", linewidth = .3))
save_fig(p, "09-labour-market-context", w = 11, h = 6.5)
