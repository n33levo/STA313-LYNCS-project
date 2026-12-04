const data = window.DATA;
const context = window.CONTEXT;
const geography = window.GEOGRAPHY;
const schoolSupport = window.SCHOOLSUPPORT;
const schoolEntries = [...data.schools.map(d => ({...d, kind: 'provincial'})), ...schoolSupport.schools];
const $ = id => document.getElementById(id);
const number = d3.format(',');
const percent = d3.format('.1f');
const month = d3.utcFormat('%B %Y');
const dateOf = value => new Date(value + 'T00:00:00Z');
// Area colours live in areas.js. Category hues are a separate set; labels carry the values.
const palette = ['#18734a', '#713f97', '#555555', '#a52a70'];
const names = new Map(data.cases.map(d => [d.area, d.name]));
const areas = [...names].sort((a, b) => a[1].localeCompare(b[1]));
const dates = [...new Set(data.cases.map(d => d.date))].sort();
const populationYears = [...new Set(context.population.map(d => String(d.year)))]
  .filter(year => dates.includes(year + '-06-30')).sort();
const defaults = {year: '2024-2025', programme: 'ODSP', date: '2025-06-30', baseline: '2015-06-30',
  area: '555', compare: '543', code: 'all', stage: 'all', full: false,
  measure: 'cases', breakdown: 'family', group: 'all', historyScale: 'level',
  contextView: 'income', contextYear: 2023, step: 1, mode: 'guide',
  changeView: 'history', employmentPeriod: 'pandemic',
  spendingYear: '2024-25', supportChildren: '1', supportRent: '1200',
  populationStart: '', populationEnd: '', categoryMeasure: 'cases'};
const state = {...defaults};
let mapView = null;
let schoolMap, areaLayer, schoolLayer;
let schoolMarkers = [];
const tooltip = $('tooltip');
const groups = {
  family: [['fts', 'Single, without children'], ['ftsp', 'Single parent'], ['ftc', 'Couple, with or without children']],
  age: [['age24', 'Age 24 or younger'], ['age2554', 'Age 25–54'], ['age55', 'Age 55 or older']],
  size: [['fs1', 'One person'], ['fs2', 'Two people'], ['fs3', 'Three or more people']],
  OW: [['moa04', 'Up to 4 months'], ['moa512', '5–12 months'], ['moa1318', '13–18 months'], ['moa19', '19 months or more']],
  ODSP: [['moa035', 'Up to 35 months'], ['moa3659', '36–59 months'], ['moa60', '60 months or more']]
};
function categories() {
  return groups[state.breakdown === 'duration' ? state.programme : state.breakdown];
}
function groupName() {
  return state.group === 'all' ? 'All cases' : categories().find(d => d[0] === state.group)[1];
}
function areaName(id = state.area) { return id === 'outside' ? 'Belleville' : names.get(id); }
function shortName(id) {
  return areaName(id).replace('Kitchener-Cambridge-Waterloo', 'Kitchener–Cambridge–Waterloo')
    .replace('Ottawa-Gatineau (Ontario)', 'Ottawa-Gatineau (Ont.)');
}
function chosenAreas() { return [...new Set([state.area, state.compare].filter(Boolean))]; }
function areaColour(id) { return chosenAreas().includes(id) ? areaHue(id) : '#b4b9b8'; }
// Direction describes a numerical change, not whether an outcome is good or bad.
const revealedSignals = new Set();
const revealSignals = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {
    const el = entry.target;
    const key = [el.closest('[id]')?.id, el.closest('article')?.querySelector('h4')?.textContent,
      el.previousElementSibling?.textContent, el.textContent, el.dataset.direction].join('|');
    if (!revealedSignals.has(key)) {
      el.classList.add('revealed'); revealedSignals.add(key);
      const bar = el.parentElement.querySelector('.signal-track i');
      if (bar && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        bar.style.transformOrigin = 'left center';
        bar.animate([{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}],
          {duration: 650, easing: 'cubic-bezier(.22,.7,.3,1)', iterations: 1});
      }
    }
    if (revealedSignals.size > 800) revealedSignals.delete(revealedSignals.values().next().value);
    revealSignals.unobserve(el);
  }
}, {threshold: .4});
function signalNumber(value, delta = null) {
  const span = document.createElement('strong'); span.className = 'signal-number';
  span.dataset.direction = delta === null ? 'level' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  span.textContent = (delta === null ? '' : delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : '↔ ') + value;
  revealSignals.observe(span); return span;
}
function changeLabel(value, digits = 1) {
  const unit = 10 ** -digits;
  return value !== 0 && Math.abs(value) < unit ? '<' + unit : d3.format('+.' + digits + 'f')(value);
}
function signalSummary(host, rows) {
  host.querySelectorAll('.signal-number').forEach(el => revealSignals.unobserve(el));
  host.replaceChildren(); host.classList.add('signal-summary');
  for (const row of rows) {
    const card = document.createElement('article'); card.className = 'signal-card';
    if (row.area) card.style.setProperty('--area-colour', areaColour(row.area));
    const heading = document.createElement('h4'); heading.textContent = row.title || areaName(row.area);
    card.append(heading);
    for (const metric of row.metrics) {
      const line = document.createElement('div'); line.className = 'signal-metric';
      const label = document.createElement('span'); label.textContent = metric.label;
      line.append(label, signalNumber(metric.value, metric.delta));
      if (metric.detail) {
        const detail = document.createElement('small'); detail.textContent = metric.detail; line.append(detail);
      }
      if (metric.bar !== undefined) {
        const track = document.createElement('span'); track.className = 'signal-track';
        track.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('i'); fill.style.width = metric.bar + '%';
        fill.style.background = metric.colour; track.append(fill); line.append(track);
      }
      card.append(line);
    }
    host.append(card);
  }
}
function schoolRows() {
  const rows = schoolEntries.filter(d => d.year === state.year &&
    (state.code === 'all' || d.kind === state.code || d.code === state.code) &&
    (state.stage === 'all' || d.stage === state.stage));
  // Rscript analysis/schools.R: current programmes stay distinct from historical Ministry codes.
  if (state.year === '2024-2025' && ['all', 'Deaf'].includes(state.code)) {
    rows.push(...schoolSupport.programmes.filter(d => state.stage === 'all' || d.stage === state.stage));
  }
  return rows;
}
function programmeLabel(rows) { return rows.length + ' hearing support ' + (rows.length === 1 ? 'site' : 'sites'); }
function shownSchools() {
  return schoolRows().filter(d => chosenAreas().some(area => schoolInArea(d, area)));
}
function casesNow() { return data.cases.filter(d => d.programme === state.programme && d.date === state.date); }
function selectedCount(row) { return row ? row[state.group === 'all' ? 'cases' : state.group] : null; }
function valueOf(row) {
  if (!row) return null;
  return state.measure === 'cases' ? selectedCount(row) : 100 * selectedCount(row) / row.cases;
}
function valueLabel(value) {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  return state.measure === 'cases' ? number(value) : percent(value) + '%';
}
function showTip(event, text) {
  tooltip.textContent = text;
  tooltip.hidden = false;
  const r = event.currentTarget.getBoundingClientRect();
  tooltip.style.left = Math.max(8, Math.min(innerWidth - tooltip.offsetWidth - 8, (event.clientX || r.x) + 12)) + 'px';
  tooltip.style.top = Math.max(8, Math.min(innerHeight - tooltip.offsetHeight - 8, (event.clientY || r.y) + 14)) + 'px';
}
function hideTip() { tooltip.hidden = true; }
function keyboardClick(event, callback) {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); callback(); }
}
function choose(area, keepView = false) {
  if (area !== state.area) {
    state.full = false;
    if (!keepView) mapView = null;
  }
  if (area === state.compare) state.compare = state.area === 'outside' ? '' : state.area;
  state.area = area;
  hideTip();
  render();
}
function selectGroup(key) {
  state.group = state.group === key ? 'all' : key;
  render();
}
function setDate(date) {
  state.date = date;
  if (state.baseline > date) state.baseline = date;
  render();
}
function chart(hostId, height, title, minWidth = 0) {
  const host = $(hostId);
  host.replaceChildren();
  const width = Math.max(minWidth, host.clientWidth, 300);
  const svg = d3.select(host).append('svg').attr('viewBox', '0 0 ' + width + ' ' + height)
    .attr('class', 'chart').attr('role', 'group').attr('aria-label', title);
  if (minWidth) svg.style('min-width', minWidth + 'px');
  svg.append('title').text(title);
  return {svg, width, height};
}
function empty(id, message) {
  $(id).replaceChildren();
  const p = document.createElement('p');
  p.className = 'empty';
  p.textContent = message;
  $(id).append(p);
}
function optionList(id, rows) {
  $(id).replaceChildren();
  for (const [value, label] of rows) $(id).add(new Option(label, value));
}
// Rscript analysis/site.R exports the fixed examples and checks the live formulas.
const guide = window.GUIDE;
const stageIds = ['explore', 'link', 'profiles', 'history-section', 'context', 'next-steps'];
function schoolName(row) { return row.institution || guide.schools[row.id] || row.name; }
function schoolNames(rows) { return [...new Set(rows.map(schoolName))].sort(); }
function schoolCount(rows) { return schoolNames(rows).length; }
function schoolLabel(rows) { const n = schoolCount(rows); return n + ' named ' + (n === 1 ? 'school' : 'schools'); }
function schoolLocation(row) {
  if (row.status === 'Coordinates unavailable') return row.city + ' · Coordinates not reported';
  if (!row.area) return row.city + ' · Outside caseload coverage';
  return (row.city === areaName(row.area) ? row.city : row.city + ' · ' + areaName(row.area)) + ' CMA';
}
function openSchoolLocation(place) {
  choose(place.area || 'outside', true);
  const names = schoolNames(place.records);
  const entries = [...($('school-rows')?.querySelectorAll('.school-entry') ?? [])]
    .filter(el => names.includes(el.dataset.school));
  entries.forEach(el => { el.open = true; });
  entries[0]?.querySelector('summary').focus();
}
function schoolInArea(row, area) {
  if (area === 'outside') return row.status === 'Outside assistance coverage';
  // Earlier Ottawa entries have no coordinates; list them without placing a map point.
  return row.area === area || (area === '505' && schoolName(row).startsWith('Centre Jules-Léger'));
}
function signed(value) { return d3.format('+.1f')(value); }
function changePercent(start, end) { return start > 0 ? 100 * (end / start - 1) : null; }
function sourceRow(area, date, programme = state.programme) {
  return data.cases.find(d => d.area === area && d.date === date && d.programme === programme);
}
function rateRows(date = state.date, programme = state.programme, key = state.group) {
  if (!date.endsWith('-06-30')) return [];
  const year = +date.slice(0, 4);
  const rows = data.cases.filter(d => d.programme === programme && d.date === date).map(d => {
    const pop = context.population.find(p => p.area === d.area && p.year === year);
    const value = d[key === 'all' ? 'cases' : key];
    return {...d, value, population: pop?.population, rate: pop?.population > 0 ? 1000 * value / pop.population : null};
  }).filter(d => d.rate !== null);
  // R: population_ranks() uses average ranks for ties, before rounding.
  for (const row of rows) for (const [value, rank] of [['value', 'count_rank'], ['rate', 'rate_rank']]) {
    row[rank] = 1 + rows.filter(d => d[value] > row[value]).length +
      (rows.filter(d => d[value] === row[value]).length - 1) / 2;
  }
  return rows;
}
function populationPairs() {
  const period = populationWindow();
  const earlier = rateRows(period.start), later = rateRows(period.end);
  return chosenAreas().map(area => ({area, start: earlier.find(d => d.area === area),
    end: later.find(d => d.area === area)})).filter(d => d.start && d.end);
}
// Annual population matches June cases only. Keep the quarterly history selection separate.
function populationWindow() {
  const nearest = date => populationYears.filter(y => y <= date.slice(0, 4)).at(-1) || populationYears[0];
  const end = state.populationEnd || nearest(state.date);
  const start = state.populationStart || nearest(state.baseline);
  return {start: (start > end ? end : start) + '-06-30', end: end + '-06-30'};
}
function restoreSelection() {
  const params = new URLSearchParams(location.search);
  const allowed = {
    year: data.years, programme: ['OW', 'ODSP'], date: dates, baseline: dates,
    area: [...names.keys(), 'outside'], compare: ['', ...names.keys()],
    code: ['all', 'provincial', 'hospital', 'Deaf', 'Blind', 'Deaf/Blind', 'Demonstration'], stage: ['all', 'Elementary', 'Secondary'],
    breakdown: ['family', 'age', 'size', 'duration'], measure: ['cases', 'share'],
    historyScale: ['level', 'index'], contextView: ['none', 'income', 'disability', 'employment', 'support', 'spending'],
    mode: ['guide', 'explore'], step: ['1', '2', '3', '4', '5', '6'], changeView: ['history', 'categories', 'population'],
    categoryMeasure: ['cases', 'share'],
    full: ['true', 'false'], employmentPeriod: ['pandemic', 'selection'],
    populationStart: ['', ...populationYears], populationEnd: ['', ...populationYears],
    spendingYear: ['2024-25', '2025-26'], supportChildren: ['1', '2', '3', '4']
  };
  let invalid = false;
  for (const [key, values] of Object.entries(allowed)) if (params.has(key)) {
    const value = params.get(key);
    if (values.includes(value)) state[key] = key === 'step' ? +value :
      key === 'full' ? value === 'true' : value;
    else invalid = true;
  }
  if (params.has('group')) {
    const value = params.get('group');
    if (value === 'all' || categories().some(d => d[0] === value)) state.group = value;
    else invalid = true;
  }
  if (params.has('contextYear')) {
    const year = +params.get('contextYear');
    const valid = state.contextView === 'disability' ? context.disability.some(d => d.year === year) :
      state.contextView === 'income' ? context.income.some(d => d.year === year) && dates.filter(d => d.startsWith(String(year))).length === 4 :
        context.income.some(d => d.year === year) || context.disability.some(d => d.year === year);
    if (valid) state.contextYear = year;
    else invalid = true;
  }
  if (params.has('supportRent')) {
    const value = params.get('supportRent');
    if (value.trim() !== '' && Number.isFinite(+value) && +value >= 0) state.supportRent = value;
    else invalid = true;
  }
  if (state.baseline > state.date) { state.baseline = state.date; invalid = true; }
  if (state.area === state.compare) { state.compare = ''; invalid = true; }
  const legacySupport = state.contextView === 'support';
  const legacy = stageIds.indexOf(location.hash.slice(1));
  if (!params.has('step') && legacy >= 0) state.step = legacy + 1;
  if (!params.has('step') && location.hash === '#population-section') { state.step = 4; state.changeView = 'population'; }
  // Older links opened this explanation as step 4; it now sits beside the school map.
  if (legacySupport) { state.contextView = defaults.contextView; state.step = 1; }
  // Older links could save 'no check chosen'; the context step now always opens on a default.
  if (state.contextView === 'none') state.contextView = defaults.contextView;
  $('restore-note').hidden = !invalid;
  $('restore-note').textContent = invalid ? 'Some saved settings were unavailable. The selection above shows the values used instead.' : '';
}
function selectionURL() {
  const url = new URL(location.href);
  url.searchParams.delete('allSchools');
  url.searchParams.delete('boardProgrammes');
  for (const key of Object.keys(defaults)) url.searchParams.set(key, String(state[key]));
  url.hash = stageIds[state.step - 1];
  return url;
}
function syncURL() { history.replaceState(null, '', selectionURL()); }
// The income check needs a case category: default to single parents where the breakdown has
// them, else the first category. Applied on entering the context step, not on every render,
// so earlier steps keep "all cases" until the reader gets here.
function contextDefaults() {
  if (state.contextView === 'income' && !categories().some(d => d[0] === state.group)) {
    state.group = categories().some(d => d[0] === 'ftsp') ? 'ftsp' : categories()[0][0];
  }
}
function showStep(step, focus = true) {
  state.step = step;
  if (step === 5) contextDefaults();
  render();
  if (focus) $(stageIds[step - 1]).querySelector('h2').focus();
}
function explore() {
  state.mode = 'explore';
  render();
  $('guide-nav').scrollIntoView({block: 'start'});
  $('area').focus({preventScroll: true});
}
function resetExample() {
  Object.assign(state, defaults); mapView = null;
  $('school-rows')?.querySelectorAll('details').forEach(el => { el.open = false; });
  showStep(1);
}
function syncControls() {
  if (state.group === 'all') state.measure = 'cases';
  for (const key of ['year', 'date', 'area', 'compare', 'code', 'stage', 'breakdown']) $(key).value = state[key];
  document.querySelectorAll('[data-programme]').forEach(input => { input.checked = input.value === state.programme; });
  $('snapshot-quarter').value = state.date;
  // One measure choice replaces the overlapping measure/scale menus.
  optionList('measure', [['cases', 'Number of cases'], ...(state.group === 'all' ? [] :
    [['share', 'Share of all cases (%)']]), ['index', 'Case count: earlier quarter = 100']]);
  $('measure').value = state.historyScale === 'index' ? 'index' : state.measure;
  optionList('baseline', dates.filter(d => d <= state.date).map(d => [d, month(dateOf(d))]));
  $('baseline').value = state.baseline;
  document.querySelectorAll('[name="category-measure"]').forEach(input => {
    input.checked = input.value === state.categoryMeasure;
  });
  $('context-view').value = state.contextView;
  $('spending-year').value = state.spendingYear;
  $('support-children').value = state.supportChildren;
  $('support-rent').value = state.supportRent;
  $('programme-note').textContent = state.year !== '2024-2025' ?
    'Current hearing-programme listings are shown with the 2024–25 locations only.' :
    schoolSupport.programmes.length + ' board-reported hearing sites across ' + new Set(schoolSupport.programmes.map(d => d.board)).size + ' boards. Locations and Ministry codes: 2024–25. Each site gives its programme period and source.';
  $('programme-key').hidden = state.year !== '2024-2025' || !['all', 'Deaf'].includes(state.code);
  const period = populationWindow(), end = period.end.slice(0, 4);
  optionList('population-start', populationYears.filter(y => y <= end).map(y => [y, y]));
  $('population-start').value = period.start.slice(0, 4);
  $('population-end').value = end;
  $('context-programme').hidden = !['income', 'spending'].includes(state.contextView);
  $('income-category-label').hidden = state.contextView !== 'income';
  optionList('income-category', [...(state.group === 'all' ? [['all', 'Choose a category']] : []), ...categories()]);
  $('income-category').value = state.group;
  if (['income', 'disability'].includes(state.contextView)) {
    const rows = state.contextView === 'income' ? context.income : context.disability;
    const years = [...new Set(rows.map(d => d.year))].filter(year => state.contextView !== 'income' ||
      dates.filter(date => date.startsWith(String(year))).length === 4).sort((a, b) => b - a);
    if (!years.includes(state.contextYear)) state.contextYear = years[0];
    optionList('context-year', years.map(y => [y, y]));
    $('context-year').value = state.contextYear;
  }
  $('context-year-label').hidden = !['income', 'disability'].includes(state.contextView);
  if (!$('context-year-label').hidden) $('context-year-label').hidden = $('context-year').options.length < 2;
  $('employment-period-label').hidden = state.contextView !== 'employment';
  $('employment-period').value = state.employmentPeriod;
  document.querySelectorAll('.guide-step').forEach(el => { el.hidden = state.mode === 'guide' && +el.dataset.stage !== state.step; });
  document.querySelectorAll('[data-step]').forEach(el => el.setAttribute('aria-current', +el.dataset.step === state.step ? 'step' : 'false'));
  document.querySelectorAll('[data-change]').forEach(el => el.setAttribute('aria-pressed', el.dataset.change === state.changeView));
  $('history-view').hidden = state.changeView !== 'history';
  $('category-view').hidden = state.changeView !== 'categories';
  $('quarter-controls').hidden = state.changeView === 'population';
  $('population-controls').hidden = state.changeView !== 'population';
  $('history-measure').hidden = state.changeView !== 'history';
  $('category-measure').hidden = state.changeView !== 'categories';
  $('population-section').hidden = state.changeView !== 'population';
  // A single available value is information, rather than a choice to open.
  document.querySelectorAll('select').forEach(select => {
    const options = [...select.options].filter(option => !option.disabled);
    const single = options.length === 1;
    select.hidden = single;
    let value = select.nextElementSibling;
    if (!value?.classList.contains('single-choice-value')) value = null;
    if (single && !value) {
      value = document.createElement('span'); value.className = 'single-choice-value'; select.after(value);
    }
    if (value) { value.hidden = !single; value.textContent = single ? options[0].textContent : ''; }
  });
  document.querySelector('[data-next="2"]').textContent = 'Next: set schools beside assistance cases →';
}
optionList('year', data.years.slice().reverse().map(y => [y, y.replace('-', '–')]));
optionList('date', dates.slice().reverse().map(d => [d, month(dateOf(d))]));
optionList('snapshot-quarter', dates.slice().reverse().map(d => [d, month(dateOf(d))]));
optionList('population-end', populationYears.slice().reverse().map(y => [y, y]));
optionList('area', [...areas, ['outside', 'Belleville · school data only']]);
optionList('compare', [['', 'No comparison'], ...areas]);
restoreSelection();
if (state.mode === 'guide' && state.step === 5) contextDefaults();
// Shrink the sticky area bar while the map is in view, so the map gets the vertical space.
new IntersectionObserver(([entry]) => {
  document.querySelector('.selection-bar').classList.toggle('compact', entry.isIntersecting);
}, {rootMargin: '-120px 0px -30% 0px'}).observe($('map'));
for (const id of ['year', 'area', 'compare', 'code', 'stage', 'breakdown']) {
  $(id).addEventListener('change', event => {
    if (id === 'area') { choose(event.target.value); return; }
    state[id] = event.target.value;
    if (id === 'compare') state.full = false;
    if (['compare', 'year', 'code', 'stage'].includes(id)) mapView = null;
    if (id === 'breakdown') state.group = 'all';
    if (state.area === state.compare) state.compare = '';
    render();
  });
}
$('date').addEventListener('change', event => setDate(event.target.value));
$('snapshot-quarter').addEventListener('change', event => setDate(event.target.value));
document.querySelectorAll('[data-programme]').forEach(input => input.addEventListener('change', () => {
  state.programme = input.value;
  if (!categories().some(d => d[0] === state.group)) state.group = 'all';
  render();
}));
for (const [id, key] of [['population-start', 'populationStart'], ['population-end', 'populationEnd']]) {
  $(id).addEventListener('change', event => {
    state[key] = event.target.value;
    if (state.populationStart > populationWindow().end.slice(0, 4)) state.populationStart = state.populationEnd;
    render();
  });
}
$('baseline').addEventListener('change', event => { state.baseline = event.target.value; render(); });
$('measure').addEventListener('change', event => {
  state.historyScale = event.target.value === 'index' ? 'index' : 'level';
  state.measure = event.target.value === 'share' ? 'share' : 'cases';
  render();
});
document.querySelectorAll('[name="category-measure"]').forEach(input => input.addEventListener('change', () => {
  state.categoryMeasure = input.value; render();
}));
$('context-view').addEventListener('change', event => {
  state.contextView = event.target.value;
  if (state.contextView === 'income') { state.contextYear = 2023; contextDefaults(); }
  if (state.contextView === 'disability') state.contextYear = 2022;
  render();
});
$('context-year').addEventListener('change', event => { state.contextYear = +event.target.value; render(); });
$('income-category').addEventListener('change', event => { state.group = event.target.value; render(); });
$('employment-period').addEventListener('change', event => { state.employmentPeriod = event.target.value; render(); });
$('clear-group').addEventListener('click', () => { state.group = 'all'; render(); });
$('reset').addEventListener('click', resetExample);
$('start-example').addEventListener('click', resetExample);
$('explore-mode').addEventListener('click', explore);
$('keep-exploring').addEventListener('click', explore);
$('area-comparison').addEventListener('toggle', () => {
  if ($('area-comparison').open) { renderComparison(); window.dispatchEvent(new Event('lyncs:render')); }
});
document.querySelectorAll('[data-step]').forEach(el => el.addEventListener('click', () => showStep(+el.dataset.step)));
document.querySelectorAll('[data-next]').forEach(el => el.addEventListener('click', () => {
  if (+el.dataset.next === 3 && state.breakdown === 'family' && state.group === 'all') state.group = 'ftsp';
  showStep(+el.dataset.next);
}));
document.querySelectorAll('[data-change]').forEach(el => el.addEventListener('click', () => {
  state.changeView = el.dataset.change;
  render();
}));
$('copy-link').addEventListener('click', async () => {
  const link = selectionURL().href;
  try { await navigator.clipboard.writeText(link); $('copy-status').textContent = 'Comparison link copied.'; }
  catch {
    $('share-url').hidden = false; $('share-url').value = link; $('share-url').select();
    $('copy-status').textContent = 'Copy this link to reopen the same comparison.';
  }
});
$('map-in').addEventListener('click', () => schoolMap.zoomIn());
$('map-out').addEventListener('click', () => schoolMap.zoomOut());
function resetMap() {
  schoolMap.stop();
  closeSchoolPanel(false);
  state.full = false;
  mapView = null;
  renderMap();
  syncURL();
}
$('map-reset').addEventListener('click', resetMap);
$('map').addEventListener('keydown', event => {
  if (event.key === 'Home') { event.preventDefault(); resetMap(); }
  if (event.key === 'Escape') { event.preventDefault(); closeSchoolPanel(); }
});
$('course-source').href = data.sources.course;
$('boundary-source').href = data.sources.boundaries;
$('data-release').textContent = guide.release + '. Shared links save settings; later data revisions may change results.';
// R: opening. Counts and ratios answer different questions; neither measures unmet need.
$('opening-finding').textContent = `ODSP counts rose in ${guide.opening.counts_up} of 15 areas between June 2015 and June 2025. Per 1,000 residents, they fell in ${guide.opening.rates_down}.`;

function areaStyle(feature) {
  const id = feature.properties.CMAUID;
  const selected = chosenAreas().includes(id);
  return {color: selected ? areaColour(id) : '#858b8c', weight: selected ? 2.3 : .8,
    fillColor: '#858b8c', fillOpacity: .035, opacity: selected ? 1 : .65,
    dashArray: id === state.compare ? '6 3' : null};
}
function refreshAreaLabels() {
  areaLayer.eachLayer(layer => {
    const bounds = layer.getBounds();
    const size = schoolMap.latLngToLayerPoint(bounds.getSouthEast())
      .subtract(schoolMap.latLngToLayerPoint(bounds.getNorthWest()));
    // Small areas keep their hover label until there is room for the name.
    const permanent = size.x >= 85 && size.y >= 40;
    layer.unbindTooltip();
    layer.bindTooltip(names.get(layer.feature.properties.CMAUID), {
      permanent, direction: permanent ? 'center' : 'auto',
      className: permanent ? 'area-map-label' : '',
      pane: permanent ? 'areaLabelPane' : 'tooltipPane', opacity: 1
    });
    if (permanent) layer.getTooltip().setLatLng(layer.labelPosition);
  });
}
// Markers closer than this on screen merge into one numbered cluster marker.
const clusterPixels = 26;
function nearbySchools(place) {
  const point = schoolMap.latLngToLayerPoint([place.lat, place.lon]);
  return schoolMarkers.filter(marker => point.distanceTo(schoolMap.latLngToLayerPoint(marker.getLatLng())) < clusterPixels)
    .map(marker => marker.school);
}
function schoolDetails(place, nearby) {
  const records = nearby.flatMap(d => d.records);
  const box = document.createElement('div');
  box.className = 'school-popup';
  if (records.some(d => !d.area)) {
    const coverage = document.createElement('p'); coverage.textContent = 'Outside the caseload files’ coverage.';
    box.append(coverage);
  }
  // Each school's details sit in the side panel (the separate school list is hidden).
  for (const name of schoolNames(records)) {
    const entries = records.filter(row => schoolName(row) === name);
    // One card per school: type badge, name, description, entries and source notes.
    const school = document.createElement('article'); school.className = 'popup-school';
    school.style.setProperty('--area-colour', entries[0].area ? areaHue(entries[0].area) : 'var(--line)');
    const badge = document.createElement('span'); badge.className = 'school-badge ' + entries[0].kind;
    badge.textContent = {hospital: 'Hospital-board school', programme: 'Board programme site'}[entries[0].kind] ||
      'Provincial / demonstration';
    const title = document.createElement('strong'); title.textContent = name;
    const meta = document.createElement('p'); meta.className = 'record-note'; meta.textContent = schoolMeta(entries);
    const list = document.createElement('ul'); list.className = 'popup-entries';
    for (const row of entries) {
      const item = document.createElement('li');
      item.textContent = [row.stage, row.code].filter(Boolean).join(' · ');
      const id = document.createElement('span'); id.className = 'record-note'; id.textContent = 'School ' + row.id;
      if (row.name !== name) item.prepend(row.name + ' — ');
      item.append(id); list.append(item);
    }
    // Only programme sites and external listings carry a period note; ordinary entries need none.
    const periodText = entries[0].kind === 'programme' ? entries[0].programme_period :
      entries.some(d => d.external) ? 'External records (2023); operating status 2024–25' : '';
    const period = document.createElement('p'); period.className = 'record-note'; period.textContent = periodText;
    school.append(badge, title, meta, list, ...(periodText ? [period] : []), ...schoolNotes(entries));
    box.append(school);
  }
  return box;
}
// Google Maps–style side panel: school details open over the left of the map.
let panelMarker = null;
// Width the panel covers on the left; 0 when hidden or shown as a bottom sheet on phones.
function panelWidth() {
  const panel = $('school-panel');
  return panel.hidden || panel.offsetWidth > $('map').offsetWidth * .9 ? 0 : panel.offsetWidth;
}
function openSchoolPanel(marker, nearby = nearbySchools(marker.school)) {
  const place = marker.school, records = nearby.flatMap(d => d.records);
  panelMarker?.getElement()?.classList.remove('selected');
  panelMarker = marker; marker.getElement()?.classList.add('selected');
  $('school-panel-title').textContent = new Set(records.map(d => d.city)).size > 1 ? 'Nearby school locations' : place.city;
  $('school-panel-count').textContent = schoolLabel(records.filter(d => d.kind !== 'programme')) +
    (records.some(d => d.kind === 'programme') ? ' + ' + programmeLabel(records.filter(d => d.kind === 'programme')) : '');
  $('school-panel-body').replaceChildren(schoolDetails(place, nearby));
  // Jump to step 2 with this school's area selected, to see its ODSP rate beside the others.
  const area = records.find(d => d.area && names.has(d.area))?.area;
  if (area) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'compare-odsp';
    button.textContent = 'Compare CMA ODSP →';
    button.setAttribute('aria-label', 'Compare ODSP cases per 1,000 residents across areas, starting with ' + areaName(area));
    button.addEventListener('click', () => {
      if (area === state.compare) state.compare = state.area === 'outside' ? '' : state.area;
      state.area = area; state.full = false; mapView = null;
      state.programme = 'ODSP';
      if (!categories().some(d => d[0] === state.group)) state.group = 'all';
      showStep(2);
    });
    $('school-panel-body').append(button);
  }
  $('school-panel').hidden = false; $('school-panel').scrollTop = 0;
  // Keep the chosen marker visible to the right of the panel.
  const x = schoolMap.latLngToContainerPoint(marker.getLatLng()).x, edge = panelWidth() + 50;
  if (x < edge) schoolMap.panBy([x - edge, 0]);
  $('school-panel-title').focus({preventScroll: true});
}
function closeSchoolPanel(returnFocus = true) {
  if ($('school-panel').hidden) return;
  $('school-panel').hidden = true;
  const el = panelMarker?.getElement(); el?.classList.remove('selected');
  if (returnFocus) el?.focus({preventScroll: true});
  panelMarker = null;
}
$('school-panel-close').addEventListener('click', () => closeSchoolPanel());
$('school-panel').addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); closeSchoolPanel(); }
});
// Merge markers that overlap at the current zoom into one marker numbered with the total
// schools it holds. Zooming in splits them; clicking a cluster opens the panel for all of them.
function clusterSchools() {
  if (!schoolMap) return;
  schoolLayer.clearLayers();
  const points = schoolMarkers.map(marker => ({marker, point: schoolMap.latLngToLayerPoint(marker.getLatLng())}));
  const used = new Set();
  for (const seed of points) {
    if (used.has(seed)) continue;
    const group = points.filter(other => !used.has(other) && seed.point.distanceTo(other.point) < clusterPixels);
    group.forEach(other => used.add(other));
    if (group.length === 1) { seed.marker.addTo(schoolLayer); continue; }
    const places = group.map(g => g.marker.school), records = places.flatMap(d => d.records);
    const bounds = L.latLngBounds(places.map(d => [d.lat, d.lon]));
    const count = schoolCount(records), cities = [...new Set(records.map(d => d.city))];
    const icon = L.divIcon({className: 'school-marker cluster', iconSize: [30, 30], iconAnchor: [15, 15],
      html: '<span class="school-pin cluster-pin">' + count + '</span>'});
    const cluster = L.marker(bounds.getCenter(), {icon, autoPanOnFocus: false});
    cluster.school = {...places[0], lat: bounds.getCenter().lat, lon: bounds.getCenter().lng};
    const label = document.createElement('span');
    label.textContent = count + ' schools · ' + cities.join(', ');
    cluster.bindTooltip(label, {direction: 'top', offset: [0, -14], className: 'school-name'});
    cluster.on('add', () => cluster.getElement().setAttribute('aria-label',
      count + ' schools near ' + cities.join(', ') + '. Open school details.'));
    cluster.on('click', () => openSchoolPanel(cluster, places));
    cluster.addTo(schoolLayer);
  }
  if (panelMarker && schoolLayer.hasLayer(panelMarker)) panelMarker.getElement()?.classList.add('selected');
  refreshSchoolLabels();
}
function refreshSchoolLabels() {
  if (!schoolMap) return;
  for (const marker of schoolMarkers) {
    const place = marker.school, nearby = nearbySchools(place);
    const records = nearby.flatMap(d => d.records);
    const name = schoolNames(records).join(' · ');
    const el = marker.getElement();
    if (el) {
      el.setAttribute('aria-label', place.city + ': ' + name + '. Open school details.');
      el.dataset.ids = records.map(d => d.id).join(',');
    }
    marker.unbindTooltip();
    const label = document.createElement('span'); label.textContent = name;
    marker.bindTooltip(label, {direction: 'top', offset: [0, -10],
      permanent: false, className: 'school-name'});
  }
}
// Display-only geometry. The exported boundaries hold ~460k points (the outline alone has
// ~37k four-point islands), and Leaflet reprojects every point on each zoom step, which
// made zooming lag. School-to-area assignment uses the full polygons in R, not these.
function simplifyRing(ring, tolerance) {
  const n = ring.length;
  if (n <= 4) return ring;
  const keep = new Uint8Array(n), stack = [[0, n - 1]], t2 = tolerance * tolerance;
  keep[0] = keep[n - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = ring[a], [bx, by] = ring[b];
    const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
    let worst = -1, worstDistance = t2;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = ring[i];
      const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
      const ex = ax + t * dx - px, ey = ay + t * dy - py, distance = ex * ex + ey * ey;
      if (distance > worstDistance) { worstDistance = distance; worst = i; }
    }
    if (worst >= 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
  }
  const out = ring.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : ring;
}
function ringSpan(ring) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return Math.max(x1 - x0, y1 - y0);
}
function displayGeometry(collection, tolerance, minSpan = 0) {
  const polygon = rings => rings.map(ring => simplifyRing(ring, tolerance));
  return {...collection, features: collection.features.map(feature => {
    const {type, coordinates} = feature.geometry;
    const parts = type === 'Polygon' ? [coordinates] : coordinates;
    const kept = parts.filter(rings => ringSpan(rings[0]) >= minSpan).map(polygon);
    return {...feature, geometry: {type: 'MultiPolygon', coordinates: kept.length ? kept : parts.map(polygon)}};
  })};
}
function initMap() {
  const host = $('map');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  schoolMap = L.map(host, {zoomControl: false, minZoom: 4, maxZoom: 19,
    zoomSnap: .25, zoomDelta: 1, scrollWheelZoom: true, touchZoom: true,
    zoomAnimation: !reduceMotion, fadeAnimation: !reduceMotion,
    maxBounds: [[40, -98], [59, -71]], maxBoundsViscosity: .8});
  schoolMap.attributionControl.setPrefix(false);
  schoolMap.createPane('areaLabelPane');
  schoolMap.getPane('areaLabelPane').style.zIndex = 450;
  schoolMap.getPane('areaLabelPane').style.pointerEvents = 'none';
  // Use the local Ontario outline, without roads or external background tiles.
  // Islands under ~500 m across are dropped from the backdrop; boundaries keep ~20 m detail.
  L.geoJSON(displayGeometry(geography.outline, .001, .005), {interactive: false, style: {
    color: '#b7c0c2', weight: .8, fillColor: '#fafaf7', fillOpacity: 1}, pane: 'tilePane'}).addTo(schoolMap);
  schoolMap.attributionControl.addAttribution('Boundaries: <a href="' + data.sources.boundaries + '">Statistics Canada</a>');
  schoolMap.attributionControl.addAttribution('<a href="' + schoolSupport.ccjl_location_source + '">CCJL point: Esri Canada / Ontario</a>');
  // Rscript analysis/site.R and analysis/schools.R verify the original coordinates in each group.
  areaLayer = L.geoJSON(displayGeometry(geography.areas, .0002), {style: areaStyle, smoothFactor: .5,
    onEachFeature: (feature, layer) => {
      const id = feature.properties.CMAUID;
      // Centre the name across all polygon parts, rather than the first part alone.
      const centre = d3.geoPath().centroid(feature);
      layer.labelPosition = L.latLng(centre[1], centre[0]);
      // Map selections retain the current view; Reset map fits the selected areas.
      layer.on('click', () => choose(id, true));
      layer.on('add', () => {
        const el = layer.getElement();
        el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button');
        el.setAttribute('aria-label', 'Select ' + names.get(id) + ' metropolitan area');
        el.addEventListener('keydown', event => keyboardClick(event, () => choose(id, true)));
      });
    }}).addTo(schoolMap);
  schoolLayer = L.layerGroup().addTo(schoolMap);
  // moveend also fires after every zoom, so listening to zoomend too ran this twice.
  // Labels depend on zoom only, so a plain pan skips the rebuild.
  let labelledZoom = null;
  schoolMap.on('moveend', () => {
    mapView = {centre: schoolMap.getCenter(), zoom: schoolMap.getZoom()};
    $('map-in').disabled = schoolMap.getZoom() >= schoolMap.getMaxZoom();
    $('map-out').disabled = schoolMap.getZoom() <= schoolMap.getMinZoom();
    if (schoolMap.getZoom() === labelledZoom) return;
    labelledZoom = schoolMap.getZoom();
    refreshAreaLabels();
    clusterSchools();
  });
}
function renderMap() {
  const fit = !mapView;
  if (!schoolMap) initMap();
  schoolMap.invalidateSize({pan: false});
  areaLayer.setStyle(areaStyle);
  areaLayer.eachLayer(layer => {
    const id = layer.feature.properties.CMAUID;
    layer.getElement()?.setAttribute('aria-pressed', id === state.area ? 'true' : 'false');
    if (chosenAreas().includes(id)) layer.bringToFront();
  });
  closeSchoolPanel(false);
  schoolLayer.clearLayers(); schoolMarkers = [];
  // School markers and the detail list follow the same selected areas and filters.
  const rows = shownSchools();
  // Identical source coordinates share a marker. Distinct positions are never shifted or averaged.
  const locations = [...d3.group(rows.filter(d => d.lon !== null && d.lat !== null), d => d.lon + ',' + d.lat)]
    .map(([, records]) => ({...records[0], records}));
  for (const place of locations) {
    const count = schoolCount(place.records);
    const icon = L.divIcon({className: 'school-marker location', iconSize: [24, 24], iconAnchor: [12, 12],
      html: '<span class="school-pin' + (place.kind === 'hospital' ? ' hospital' :
        place.kind === 'programme' ? ' programme' : '') + '">' +
        (count > 1 ? count : '') + '</span>'});
    const marker = L.marker([place.lat, place.lon], {icon, autoPanOnFocus: false});
    marker.school = place;
    marker.on('click', () => openSchoolPanel(marker));
    marker.on('add', () => { marker.getElement().__data__ = place; });
    schoolMarkers.push(marker);
  }
  if (fit) {
    if (state.full) schoolMap.fitBounds([[41.6, -95.2], [56.9, -74.3]], {animate: false, padding: [20, 25]});
    else {
      const selected = shownSchools().filter(d => d.lat !== null && d.lon !== null);
      const bounds = L.latLngBounds(selected.map(d => [d.lat, d.lon]));
      areaLayer.eachLayer(layer => { if (chosenAreas().includes(layer.feature.properties.CMAUID)) bounds.extend(layer.getBounds()); });
      schoolMap.fitBounds(bounds.isValid() ? bounds : [[41.8, -83.7], [46.5, -74.1]],
        {animate: false, paddingTopLeft: [30, 55], paddingBottomRight: [30, 30], maxZoom: 12});
    }
  }
  refreshAreaLabels();
  clusterSchools();
  // Legend: the selected outlines in their area colours (comparison dashed), as drawn.
  $('map-key-areas').replaceChildren(...chosenAreas().filter(id => names.has(id)).map(id => {
    const item = document.createElement('span'), line = document.createElement('i');
    line.className = 'key-line'; line.style.borderColor = areaColour(id);
    if (id === state.compare) line.style.borderTopStyle = 'dashed';
    item.append(line, areaName(id));
    return item;
  }));
  const programmes = rows.filter(d => d.kind === 'programme');
  const institutions = rows.filter(d => d.kind !== 'programme');
  $('coverage').textContent = state.year.replace('-', '–') + ': ' + (institutions.length ? schoolLabel(institutions) : 'no listed institutions') +
    (programmes.length ? ' + ' + programmeLabel(programmes) + ' (programme dates in listings)' : '') +
    '. Partial directory; numbers show how many schools a marker holds. Zoom in to separate nearby schools.';
  const unplaced = rows.filter(d => d.location === null);
  if (unplaced.length) $('coverage').textContent += ' Coordinates are missing for ' + schoolLabel(unplaced) + ', so they are not mapped.';
}

// Rscript analysis/site.R: comparison() checks counts and shares against the course files.
function renderComparison() {
  // A shared zero baseline preserves the size comparison; shares belong in the grids.
  const rows = casesNow().sort((a, b) => selectedCount(b) - selectedCount(a));
  const max = d3.max(rows, selectedCount);
  $('comparison').replaceChildren();
  for (const row of rows) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'area-row' + (row.area === state.area ? ' active' : row.area === state.compare ? ' compared' : '');
    button.setAttribute('aria-pressed', row.area === state.area);
    button.setAttribute('aria-label', areaName(row.area) + ', ' + groupName() + ', ' + number(selectedCount(row)));
    button.addEventListener('click', () => choose(row.area));
    button.innerHTML = '<span class="area-name"></span><span class="area-cell"><span class="area-track"><span class="area-bar"></span></span><span class="area-value"></span></span>';
    button.style.setProperty('--area-colour', areaHue(row.area));
    button.querySelector('.area-name').textContent = row.name;
    button.querySelector('.area-bar').style.width = (max ? 100 * selectedCount(row) / max : 0) + '%';
    button.querySelector('.area-value').textContent = number(selectedCount(row));
    $('comparison').append(button);
  }
  $('measure-heading').textContent = 'Cases · from zero';
  $('comparison-title').textContent = groupName() + ' across the 15 areas';
  $('comparison-note').textContent = state.programme + ' · ' + month(dateOf(state.date)) + '. Select a row to compare its area.';
}
// R: comparison(). Equal grids compare shares; counts beside them retain scale.
function renderProfiles() {
  $('profile-grid').replaceChildren();
  $('profile-selection').textContent = 'Following: ' + groupName() +
    (state.group === 'all' ? '. Select a category below to follow it.' : '.');
  $('clear-group').setAttribute('aria-pressed', state.group === 'all');
  const cats = categories();
  const rows = casesNow();
  for (const area of chosenAreas()) {
    const row = rows.find(d => d.area === area);
    const card = document.createElement('article');
    card.className = 'profile-card' + (area === state.area ? '' : ' reference');
    card.dataset.area = area;
    const header = document.createElement('header');
    const title = document.createElement('h3');
    title.textContent = areaName(area); title.style.color = areaColour(area);
    const count = document.createElement('p');
    count.textContent = row ? number(row.cases) + ' total cases' : 'Outside caseload coverage';
    header.append(title, count);
    card.append(header);
    if (row) {
      const body = document.createElement('div');
      body.className = 'profile-body';
      const waffle = document.createElement('div');
      waffle.className = 'waffle';
      waffle.setAttribute('role', 'img');
      const shares = cats.map(([key]) => 100 * row[key] / row.cases);
      waffle.setAttribute('aria-label', areaName(area) + '. ' + cats.map((d, i) => d[1] + ' ' + percent(shares[i]) + '%').join('. '));
      const ends = d3.cumsum(shares);
      for (let i = 0; i < 100; i++) {
        const tile = document.createElement('span');
        tile.className = 'tile';
        const stops = [];
        for (let j = 0; j < cats.length; j++) {
          const start = Math.max(i, j ? ends[j - 1] : 0);
          const end = Math.min(i + 1, ends[j]);
          if (end <= start) continue;
          const colour = state.group === 'all' || state.group === cats[j][0] ? palette[j] : '#dce0dd';
          stops.push(colour + ' ' + ((start - i) * 100) + '%', colour + ' ' + ((end - i) * 100) + '%');
        }
        tile.style.background = 'linear-gradient(to right,' + stops.join(',') + ')';
        waffle.append(tile);
      }
      const values = document.createElement('div');
      values.className = 'profile-values';
      cats.forEach(([key, label], i) => {
        const b = document.createElement('button');
        b.className = 'profile-value';
        b.dataset.group = key;
        b.style.setProperty('--group-colour', palette[i]);
        b.setAttribute('aria-pressed', state.group === key);
        b.innerHTML = '<strong>' + percent(shares[i]) + '%</strong><span></span>';
        b.querySelector('span').textContent = label + ' · ' + number(row[key]) + ' cases';
        b.addEventListener('click', () => selectGroup(key));
        values.append(b);
      });
      body.append(waffle, values);
      card.append(body);
    }
    $('profile-grid').append(card);
  }
  const a = rows.find(d => d.area === state.area);
  const b = rows.find(d => d.area === state.compare);
  // R: comparison(). A selected category takes precedence over the largest difference.
  if (a && b) {
    const gaps = cats.map(([key, label]) => ({key, label, gap: 100 * (a[key] / a.cases - b[key] / b.cases)}));
    const chosen = state.group === 'all' ? gaps.sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap))[0] : gaps.find(d => d.key === state.group);
    const gap = Math.abs(chosen.gap);
    const size = gap > 0 && gap < .1 ? 'less than 0.1' : percent(gap);
    $('profile-finding').textContent = gap === 0 ? chosen.label + ' has the same share in both areas.' :
      chosen.label + ': ' + size + ' percentage points ' + (chosen.gap > 0 ? 'higher' : 'lower') +
      ' in ' + areaName() + ' than in ' + areaName(state.compare) + '.';
    // R: comparison(). A larger count can accompany a smaller share of a larger total.
    if (state.group !== 'all' && gap > 0 && (a[chosen.key] - b[chosen.key]) * chosen.gap < 0) {
      const shareArea = chosen.gap > 0 ? state.area : state.compare;
      const countArea = a[chosen.key] > b[chosen.key] ? state.area : state.compare;
      $('profile-finding').textContent = chosen.label + ': ' + areaName(shareArea) +
        ' has the higher share; ' + areaName(countArea) + ' has more cases in this category.';
    }
    if (state.group === 'all') $('profile-finding').textContent = 'Largest difference: ' + $('profile-finding').textContent;
  } else $('profile-finding').textContent = a ? 'Choose a second area to compare.' :
    areaName() + ' is outside the caseload files’ coverage.';
  const notes = {family: 'Read both the count and the share: equal grids can represent very different caseload sizes.',
    age: 'Age refers to the primary applicant.', size: 'Family size counts people in a case, not children.',
    duration: 'Consecutive time on assistance at this quarter; these groups do not track the same people.'};
  // R: duration. Keep the overview separate from the selected category's comparison.
  $('duration-overview').textContent = '';
  if (state.breakdown === 'duration' && ['all', 'moa60'].includes(state.group) && state.programme === 'ODSP' &&
      state.baseline === guide.duration.earlier && state.date === guide.duration.later) {
    $('duration-overview').textContent = 'June 2015–June 2025: the share of ODSP cases on assistance for five years or more rose in all ' + guide.duration.areas_up + ' areas.';
  }
  $('profile-limit').textContent = notes[state.breakdown];
}

function renderHistory() {
  const rows = data.cases.filter(d => chosenAreas().includes(d.area) && d.programme === state.programme && d.date >= state.baseline && d.date <= state.date);
  if (!rows.length) { empty('history', 'No caseload data for the selected areas.'); $('history-readout').textContent = ''; return; }
  const {svg, width, height} = chart('history', 320, 'Caseload history for the selected areas');
  const bounds = state.baseline === state.date ? [dateOf(state.baseline), d3.utcMonth.offset(dateOf(state.date), 3)] : [dateOf(state.baseline), dateOf(state.date)];
  const x = d3.scaleUtc().domain(bounds).range([55, width - 20]);
  const base = new Map(rows.filter(d => d.date === state.baseline).map(d => [d.area, selectedCount(d)]));
  const historyValue = d => state.historyScale === 'index' ?
    (base.get(d.area) > 0 ? 100 * selectedCount(d) / base.get(d.area) : null) : valueOf(d);
  const max = state.historyScale === 'level' && state.measure === 'share' ? 100 : d3.max(rows, historyValue) || 1;
  const y = d3.scaleLinear().domain([0, state.historyScale === 'level' && state.measure === 'share' ? 100 : max * 1.06])
    .nice().range([height - 35, 30]);
  svg.append('g').attr('transform', 'translate(55,0)').call(d3.axisLeft(y).ticks(4).tickFormat(d3.format('~s')).tickSize(-(width - 75)));
  svg.append('g').attr('transform', 'translate(0,' + (height - 35) + ')').call(d3.axisBottom(x).ticks(width < 500 ? 3 : 6).tickSize(0));
  for (const [area, series] of d3.group(rows, d => d.area)) {
    svg.append('path').datum(series).attr('class', 'trace').attr('stroke', areaColour(area))
      .attr('stroke-dasharray', area === state.area ? null : '6 3')
      .attr('d', d3.line().defined(d => historyValue(d) !== null).x(d => x(dateOf(d.date))).y(d => y(historyValue(d))));
  }
  for (const [date, dash] of [[state.baseline, '3 4'], [state.date, null]]) {
    svg.append('line').attr('x1', x(dateOf(date))).attr('x2', x(dateOf(date)))
      .attr('y1', 25).attr('y2', height - 35).attr('stroke', '#666').attr('stroke-dasharray', dash);
  }
  svg.append('text').attr('x', 55).attr('y', 16).text(state.historyScale === 'index' ? 'Cases · earlier quarter = 100' : state.measure === 'cases' ? 'Cases' : 'Percentage of all cases');
  // Rscript analysis/research.R: playback visits the same observed quarters, on fixed axes.
  svg.node().__timeline = {dates: [...new Set(rows.map(d => d.date))].sort(),
    series: chosenAreas().map(area => ({area, rows: rows.filter(d => d.area === area)})),
    left: 55, right: width - 20, top: 30, bottom: height - 35, x, y, value: historyValue,
    format: value => state.historyScale === 'index' ? percent(value) + ' index' :
      state.measure === 'share' ? percent(value) + '%' : number(value) + ' cases'};
  // Rscript analysis/research.R: renderStudyFinding() supplies the labelled change readout.
  $('history-readout').querySelectorAll('.signal-number').forEach(el => revealSignals.unobserve(el));
  $('history-readout').textContent = '';

  // Dates change through the labelled controls, not when a reader clicks a line.
}
// R: compare_areas() checks every category; run.R checks the single/one-person equivalence.
// L8c, page 13: aligned positions and numerical columns keep both areas in one view.
function renderChanges() {
  const share = state.categoryMeasure === 'share';
  const selected = chosenAreas().filter(area => sourceRow(area, state.baseline) && sourceRow(area, state.date));
  const sameSingles = data.cases.every(row => row.fts === row.fs1);
  $('change-key').replaceChildren();
  $('change-total').textContent = '';
  $('change-duplicate').textContent = sameSingles ?
    '“One person” matches “Single, without children” in these files; shown once.' : '';
  $('change-reading').textContent = share ?
    'Share change (percentage points): left = lower; right = higher.' :
    'Change in cases: left = fewer; right = more.';
  if (selected.length === 2) $('change-reading').textContent += ' Lines connect the two areas.';
  for (const area of selected) {
    const item = legendItem($('change-key'), areaName(area), 'point', areaColour(area));
    if (area === state.compare) item.querySelector('i').classList.add('open-point');
  }
  if (!selected.length) { empty('change-grid', 'No matching caseload series for the selected areas.'); return; }
  const parts = [['family', 'Family type'], ['age', 'Applicant age'],
    ['size', 'Family size'], ['duration', 'Time on assistance']];
  const entries = []; let cursor = 62;
  for (const [part, label] of parts) {
    entries.push({heading: label, y: cursor}); cursor += 27;
    for (const [key, name] of groups[part === 'duration' ? state.programme : part]) {
      if (sameSingles && key === 'fs1') continue;
      const values = selected.map(area => ({area, ...studyComparison(area, key)}));
      entries.push({part, key, name, y: cursor, values}); cursor += 32;
    }
    cursor += 8;
  }
  const metric = row => share ? row.share_change : row.delta;
  const format = value => share ? d3.format('+.2f')(value) : d3.format('+,')(value);
  const extent = d3.max(entries.filter(d => d.values).flatMap(d => d.values.map(row => Math.abs(metric(row))))) || 1;
  const {svg, width} = chart('change-grid', cursor + 58, 'Category changes in ' + state.programme, 900);
  const left = 250, right = width - selected.length * 110 - 35;
  const x = d3.scaleLinear().domain([-extent * 1.05, extent * 1.05]).nice().range([left, right]);
  const axis = d3.axisTop(x).ticks(5).tickFormat(value => value === 0 ? '0' :
    (share ? d3.format('+.1f') : d3.format('+~s'))(value));
  svg.append('g').attr('transform', 'translate(0,32)').call(axis.tickSize(-(cursor - 25)));
  svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 32).attr('y2', cursor + 7)
    .attr('stroke', '#8a8c85');
  svg.append('text').attr('x', width - selected.length * 55 - 8).attr('y', 12)
    .attr('text-anchor', 'middle').text(share ? 'Change (percentage points)' : 'Change (cases)');
  for (const entry of entries) {
    if (entry.heading) {
      svg.append('text').attr('class', 'category-heading').attr('x', 0).attr('y', entry.y).text(entry.heading);
      continue;
    }
    const active = state.group === entry.key || (sameSingles && entry.key === 'fts' && state.group === 'fs1');
    const description = entry.name + '. ' + entry.values.map(row => areaName(row.area) + ': ' +
      format(metric(row)) + (share ? ' percentage points' : ' cases')).join('; ');
    const follow = () => {
      if (window.FigureViewer?.dialog.open) window.FigureViewer.dialog.close();
      state.breakdown = entry.part; state.group = entry.key;
      state.measure = state.categoryMeasure; state.historyScale = 'level';
      state.changeView = 'history'; showStep(3);
    };
    const row = svg.append('g').attr('class', 'category-row').attr('data-group', entry.key)
      .attr('role', 'button').attr('tabindex', 0).attr('aria-label', description + '. Show history.')
      .on('click', follow).on('keydown', event => keyboardClick(event, follow));
    row.append('rect').attr('class', 'category-row-bg').attr('x', 0).attr('y', entry.y - 19)
      .attr('width', width).attr('height', 30).attr('fill', active ? '#eeeee7' : 'transparent');
    const label = row.append('text').attr('x', 8).attr('y', entry.y)
      .style('font-size', '12px').style('font-weight', active ? 'bold' : 'normal');
    if (entry.name === 'Couple, with or without children') {
      label.append('tspan').attr('x', 8).attr('dy', -6).text('Couple, with or without');
      label.append('tspan').attr('x', 8).attr('dy', 13).text('children');
    } else label.text(entry.name);
    if (entry.values.length === 2) row.append('line').attr('x1', x(metric(entry.values[0])))
      .attr('x2', x(metric(entry.values[1]))).attr('y1', entry.y - 4).attr('y2', entry.y - 4)
      .attr('stroke', '#a6ada9').attr('stroke-width', 2);
    entry.values.forEach((value, i) => {
      const colour = areaColour(value.area), hollow = value.area === state.compare;
      const point = row.append('g').attr('data-motion-point', entry.key + '-' + value.area);
      point.append('circle').attr('cx', x(metric(value))).attr('cy', entry.y - 4).attr('r', 4.5)
        .attr('fill', hollow ? 'none' : colour).attr('stroke', colour).attr('stroke-width', 2);
      const column = width - (selected.length - i - 1) * 110 - 8;
      row.append('circle').attr('cx', column - 82).attr('cy', entry.y - 4).attr('r', 3)
        .attr('fill', hollow ? 'var(--paper)' : colour).attr('stroke', colour).attr('stroke-width', 1.5);
      row.append('text').attr('class', 'category-value').attr('data-area', value.area)
        .attr('x', column).attr('y', entry.y).attr('text-anchor', 'end')
        .style('fill', colour).style('font-size', '12px').text(format(metric(value)));
    });
    row.append('title').text(entry.name + '. ' + entry.values.map(value => areaName(value.area) + ': ' +
      number(value.start) + ' → ' + number(value.end) + ' cases; share ' +
      percent(value.share_start) + '% → ' + percent(value.share_end) + '%').join('; '));
  }
  svg.append('text').attr('x', (left + right) / 2).attr('y', cursor + 44).attr('text-anchor', 'middle')
    .text(share ? 'Change in share (percentage points)' : 'Change in number of cases');
  // Each partition sums separately. These are changes in snapshots, not observed transfers.
  $('change-total').textContent = share ? 'A share can rise even when the number of cases falls.' :
    'Total caseload change: ' + selected.map(area => areaName(area) + ' ' +
      d3.format('+,')(sourceRow(area, state.date).cases - sourceRow(area, state.baseline).cases) + ' cases').join('; ') + '.';
}
// Rscript analysis/site.R: population_ranks(), including category-specific ties.
function renderRanks() {
  const period = populationWindow();
  const rows = rateRows(period.end);
  const earlier = rateRows(period.start);
  $('population-rows').replaceChildren();
  $('rank-key').replaceChildren(); $('rank-reading').textContent = '';
  $('population-readout').hidden = !rows.length || !earlier.length;
  $('population-scope').textContent = groupName() + ' · ' + state.programme + ' · ' + month(dateOf(period.end));
  if (!rows.length || !earlier.length) {
    empty('rank-bridge', 'No matching population data for these years. Choose another June year above.');
    $('rank-finding').textContent = '';
    return;
  }
  // One chart, kept at a readable width; narrow screens scroll rather than shrink labels.
  const {svg, width} = chart('rank-bridge', 610, 'Rankings for ' + groupName() + ', ' + month(dateOf(period.end)), 1100);
  const x1 = width * .32, x2 = width * .64;
  const y = d3.scaleLinear().domain([1, 15]).range([70, 560]);
  svg.append('text').attr('x', x1).attr('y', 22).attr('text-anchor', 'end').text('Case volume');
  svg.append('text').attr('x', x2).attr('y', 22).text('Relative to population');
  svg.append('text').attr('x', x1).attr('y', 44).attr('text-anchor', 'end').text('Highest first · ' + month(dateOf(period.end)));
  // R: population_ranks(). These are ordered ranks, not evenly spaced numerical values.
  svg.append('defs').append('marker').attr('id', 'rank-down').attr('viewBox', '0 0 10 10')
    .attr('refX', 8).attr('refY', 5).attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto')
    .append('path').attr('d', 'M0,0 L10,5 L0,10').attr('fill', '#777');
  for (const [x, titleX, noteX, label] of [
    [35, 14, 55, state.group === 'all' ? 'Number of cases' : 'Number of cases (' + groupName().toLowerCase() + ')'],
    [width - 35, width - 14, width - 55, 'Cases per 1,000 residents']
  ]) {
    svg.append('line').attr('class', 'rank-direction').attr('x1', x).attr('x2', x)
      .attr('y1', 70).attr('y2', 575).attr('stroke', '#777').attr('marker-end', 'url(#rank-down)');
    svg.append('text').attr('class', 'rank-axis-title').attr('text-anchor', 'middle')
      .attr('transform', 'translate(' + titleX + ',320) rotate(-90)').text(label);
    svg.append('text').attr('class', 'rank-axis-note').attr('text-anchor', 'middle')
      .attr('transform', 'translate(' + noteX + ',320) rotate(-90)').text('Values decrease downwards');
  }
  for (const area of chosenAreas().filter(id => rows.some(d => d.area === id))) {
    const label = document.createElement('span'), swatch = document.createElement('i');
    swatch.className = 'line-key'; swatch.style.borderColor = areaColour(area);
    if (area === state.compare) swatch.style.borderTopStyle = 'dashed';
    label.append(swatch, areaName(area)); $('rank-key').append(label);
  }
  const other = document.createElement('span'), grey = document.createElement('i');
  grey.className = 'line-key'; grey.style.borderColor = '#b4b9b8'; other.append(grey, 'Other areas');
  $('rank-key').append(other);
  const ordered = rows.slice().sort((a, b) => Number(chosenAreas().includes(a.area)) - Number(chosenAreas().includes(b.area)));
  for (const row of ordered) {
    const active = chosenAreas().includes(row.area);
    const line = svg.append('path').attr('class', 'rank-link')
      .attr('d', `M${x1},${y(row.count_rank)} C${width / 2},${y(row.count_rank)} ${width / 2},${y(row.rate_rank)} ${x2},${y(row.rate_rank)}`)
      .attr('stroke', areaColour(row.area)).attr('stroke-opacity', active ? 1 : .45)
      .attr('stroke-width', active ? 3 : 1.5).attr('tabindex', 0).attr('role', 'button')
      .attr('stroke-dasharray', row.area === state.compare ? '6 3' : null)
      .attr('aria-label', areaName(row.area) + ', ' + number(row.value) + ' cases, ' + d3.format('.2f')(row.rate) + ' per 1,000 residents')
      .on('click', () => choose(row.area)).on('keydown', event => keyboardClick(event, () => choose(row.area)));
    line.append('title').text(areaName(row.area) + ' · count rank ' + row.count_rank + ' · population rank ' + row.rate_rank);
    for (const [x, key, anchor, label] of [
      [x1 - 12, 'count_rank', 'end', shortName(row.area) + '  ' + number(row.value)],
      [x2 + 12, 'rate_rank', 'start', d3.format('.2f')(row.rate) + '  ' + shortName(row.area)]
    ]) {
      const tied = rows.filter(d => d[key] === row[key]).sort((a, b) => areaName(a.area).localeCompare(areaName(b.area)));
      const offset = (tied.findIndex(d => d.area === row.area) - (tied.length - 1) / 2) * 17;
      svg.append('text').attr('class', 'rank-label').attr('x', x).attr('y', y(row[key]) + offset + 4).attr('text-anchor', anchor)
        .style('fill', active ? areaColour(row.area) : '#62645e').style('font-size', '12px')
        .style('font-weight', active ? 'bold' : 'normal').text(row[key] + ' · ' + label).on('click', () => choose(row.area));
    }
  }
  const selected = chosenAreas().map(area => rows.find(d => d.area === area)).filter(Boolean);
  if (selected.length === 2) {
    const [a, b] = selected;
    if (a.value !== b.value && a.rate !== b.rate) {
      const count = a.value > b.value ? a : b, ratio = a.rate > b.rate ? a : b;
      $('rank-reading').textContent = count.area !== ratio.area ? areaName(count.area) +
        ' has more cases; ' + areaName(ratio.area) + ' has more per 1,000 residents. Counts alone would miss that difference.' :
        areaName(count.area) + ' has both more cases and more cases per 1,000 residents.';
    } else $('rank-reading').textContent = a.value === b.value && a.rate === b.rate ?
      'Both areas have the same case count and the same population ratio.' : a.value === b.value ?
      'The areas have equal case counts. Their population sizes determine their ratios.' :
      'The areas have equal cases per 1,000 residents, despite different case counts.';
  } else if (selected.length) $('rank-reading').textContent = areaName(selected[0].area) +
    ': rank ' + selected[0].count_rank + ' by case count; rank ' + selected[0].rate_rank + ' per 1,000 residents.';
  $('population-caption').textContent = groupName() + ' · ' + month(dateOf(period.start)) + ' → ' + month(dateOf(period.end));
  for (const pair of populationPairs()) {
    const tr = document.createElement('tr');
    const growth = changePercent(pair.start.rate, pair.end.rate);
    const values = [areaName(pair.area), signed(100 * (pair.end.population / pair.start.population - 1)) + '%',
      d3.format('.2f')(pair.start.rate) + ' → ' + d3.format('.2f')(pair.end.rate), growth === null ? 'Unavailable: zero baseline' : signed(growth) + '%'];
    values.forEach(value => { const td = document.createElement('td'); td.textContent = value; tr.append(td); });
    $('population-rows').append(tr);
  }
  $('rank-finding').textContent = populationFinding();
}
function populationFinding() {
  const pairs = populationPairs();
  const period = populationWindow();
  if (period.start === period.end) return 'The rankings show this June snapshot. Choose an earlier June to compare change.';
  if (!pairs.length) return 'Select an area with assistance and population data to compare change.';
  // R: comparison() and population_ranks(). Compare unrounded ratios, not rank positions.
  const comparisons = pairs.map(d => areaName(d.area) + ': cases grew ' +
    (d.end.rate > d.start.rate ? 'faster than' : d.end.rate < d.start.rate ? 'more slowly than' : 'at the same pace as') + ' population');
  // Use a direct description when either count fell; "grew" would then be misleading.
  pairs.forEach((d, i) => {
    if (d.start.value === 0 || d.end.value <= d.start.value || d.end.population <= d.start.population) comparisons[i] = areaName(d.area) + ': cases per resident ' +
      (d.end.rate > d.start.rate ? 'rose' : d.end.rate < d.start.rate ? 'fell' : 'were unchanged');
  });
  let result = comparisons.join('. ') + '.';
  if (pairs.length === 2 && pairs[0].end.rate !== pairs[1].end.rate) {
    const higher = pairs[0].end.rate > pairs[1].end.rate ? pairs[0] : pairs[1];
    result += ' ' + areaName(higher.area) + ' has the higher ratio at the later date.';
  }
  return result;
}

function contextSource(id, label) {
  const p = $('context-source');
  p.replaceChildren();
  const a = document.createElement('a');
  a.href = 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=' + id + '01';
  a.textContent = 'Statistics Canada · ' + label;
  p.append(a);
}
function legendItem(host, text, shape, colour = '#62645e') {
  const item = document.createElement('span'), mark = document.createElement('i');
  mark.className = 'legend-' + shape; mark.style.setProperty('--key-colour', colour);
  mark.setAttribute('aria-hidden', 'true'); item.append(mark, text); host.append(item);
  return item;
}
function contextLegend(rows) {
  const host = $('context-key'); host.hidden = false;
  for (const area of chosenAreas().filter(id => rows.some(d => d.area === id))) {
    legendItem(host, areaName(area), 'point', areaColour(area));
  }
  if (rows.some(d => !chosenAreas().includes(d.area))) {
    legendItem(host, 'Other areas', 'point', state.contextView === 'disability' ? '#969c9e' : '#b4b9b8');
  }
  if (state.contextView === 'disability') {
    legendItem(host, '95% confidence interval', 'interval');
    if (rows.some(d => d.flag === 'E')) {
      const caution = document.createElement('span'); caution.textContent = '* Use with caution'; host.append(caution);
    }
  }
}
function renderContext() {
  $('context-key').replaceChildren(); $('context-key').hidden = true;
  $('context-chart').className = 'context-chart ' + state.contextView;
  $('context-chart').hidden = ['none', 'support', 'spending'].includes(state.contextView) ||
    (state.contextView === 'income' && state.group === 'all');
  $('context-finding').querySelectorAll('.signal-number').forEach(el => revealSignals.unobserve(el));
  $('context-finding').className = 'finding';
  for (const id of ['context-heading', 'context-explanation', 'context-finding', 'context-limit', 'context-source']) $(id).textContent = '';
  $('cerb-note').hidden = true;
  if (state.contextView === 'income') renderIncome();
  if (state.contextView === 'disability') renderDisability();
  if (state.contextView === 'employment') renderEmployment();
}
function padded(values, low = 0, high = Infinity) {
  const [min, max] = d3.extent(values);
  const pad = Math.max((max - min) * .12, .5);
  return [Math.max(low, min - pad), Math.min(high, max + pad)];
}

function renderIncome() {
  // Rscript analysis/site.R: annual_shares(); all cases have no category composition to compare.
  if (state.group === 'all') {
    $('context-chart').replaceChildren();
    $('context-heading').textContent = 'Case composition and low income · ' + state.programme + ' · ' + state.contextYear;
    $('context-explanation').textContent = 'Choose a case category above. The options follow the breakdown in step 2.';
    return;
  }
  const key = state.group;
  const label = groupName();
  const year = state.contextYear;
  const annual = data.cases.filter(d => d.programme === state.programme && d.date.startsWith(String(year)));
  const shares = new Map([...d3.group(annual, d => d.area)].filter(([, rows]) => rows.length === 4)
    .map(([area, rows]) => [area, 100 * d3.sum(rows, d => d[key]) / d3.sum(rows, d => d.cases)]));
  const rows = context.income.filter(d => d.year === year && d.low_income !== null && shares.has(d.area))
    .map(d => ({...d, share: shares.get(d.area)}));
  $('context-heading').textContent = label + ' and low income · ' + state.programme + ' · ' + year;
  $('context-explanation').textContent = 'Each dot is an area. Right: higher low-income percentage. Up: a larger share of the selected case category.';
  $('context-limit').textContent = 'Area income figures do not identify the incomes of assistance families.';
  if (chosenAreas().includes('outside')) $('context-limit').textContent += ' ' + areaName('outside') + ' is outside the caseload files’ coverage.';
  contextSource('11100018', 'low income');
  if (!rows.length) { empty('context-chart', 'This year falls outside the assistance series. Choose 2003 or later.'); $('context-finding').textContent = ''; return; }
  contextLegend(rows);
  const {svg, width, height} = chart('context-chart', 420, 'Low income and caseload composition in ' + year, 340);
  // Position, rather than bar length, carries the values. Fit all areas, not just the pair.
  const x = d3.scaleLinear().domain(padded(rows.map(d => d.low_income), 0, 100)).range([62, width - 24]);
  const y = d3.scaleLinear().domain(padded(rows.map(d => d.share), 0, 100)).range([height - 55, 55]);
  svg.append('g').attr('transform', 'translate(0,' + (height - 55) + ')').call(d3.axisBottom(x).ticks(5).tickFormat(d => d + '%'));
  svg.append('g').attr('transform', 'translate(62,0)').call(d3.axisLeft(y).ticks(4).tickFormat(d => d + '%').tickSize(-(width - 86)));
  const title = svg.append('text').attr('x', 62).attr('y', 18);
  const titleText = label + ' (% of ' + state.programme + ' cases)';
  title.text(titleText);
  if (title.node().getComputedTextLength() > width - 75) {
    title.text(null);
    title.append('tspan').attr('x', 62).text(label);
    title.append('tspan').attr('x', 62).attr('dy', 16).text('(% of ' + state.programme + ' cases)');
  }
  svg.append('text').attr('x', width / 2).attr('y', height - 10).attr('text-anchor', 'middle').text('Tax filers and dependants in low income (%)');
  const occupied = [];
  const ordered = rows.slice().sort((a, b) => Number(chosenAreas().includes(a.area)) - Number(chosenAreas().includes(b.area)));
  for (const row of ordered) {
    const active = chosenAreas().includes(row.area);
    const g = svg.append('g').attr('data-motion-point', row.area).attr('role', 'button').attr('tabindex', 0)
      .attr('aria-label', areaName(row.area) + ', low income ' + percent(row.low_income) + '%, ' + label + ' ' + percent(row.share) + '%')
      .on('click', () => choose(row.area)).on('keydown', event => keyboardClick(event, () => choose(row.area)))
      .on('pointermove', event => showTip(event, areaName(row.area) + ' · low income ' + percent(row.low_income) + '% · case share ' + percent(row.share) + '%'))
      .on('pointerleave', hideTip).on('blur', hideTip);
    g.append('circle').attr('cx', x(row.low_income)).attr('cy', y(row.share)).attr('r', active ? 7 : 5)
      .attr('fill', areaColour(row.area)).attr('stroke', 'var(--paper)').attr('stroke-width', 1.5);
    if (active) {
      const px = x(row.low_income), py = y(row.share);
      const text = g.append('text').style('fill', areaColour(row.area)).text(areaName(row.area));
      const box = text.node().getBBox();
      const tx = Math.max(10, Math.min(width - box.width - 10, px > width * .7 ? px - box.width : px));
      const offsets = row.area === state.area ? [-14, 24, -34, 44, -54, 64] : [24, -14, 44, -34, 64, -54];
      let ty;
      for (const offset of offsets) {
        ty = Math.max(40, Math.min(height - 70, py + offset));
        const overlaps = occupied.some(b => tx < b.x + b.width + 4 && b.x < tx + box.width + 4 &&
          ty + box.y < b.y + b.height + 4 && b.y < ty + box.y + box.height + 4);
        if (!overlaps) break;
      }
      if (Math.abs(ty - py - offsets[0]) > 1) g.insert('line', 'text')
        .attr('x1', px).attr('y1', py).attr('x2', Math.max(tx, Math.min(tx + box.width, px)))
        .attr('y2', ty > py ? ty - 14 : ty + 3).attr('stroke', areaColour(row.area)).attr('stroke-width', .7);
      text.attr('x', tx).attr('y', ty);
      occupied.push({x: tx, y: ty + box.y, width: box.width, height: box.height});
    }
  }
  const selected = chosenAreas().map(area => rows.find(d => d.area === area)).filter(Boolean);
  // R: annual_shares(). These percentages have different denominators; no change is inferred.
  signalSummary($('context-finding'), selected.map(d => ({area: d.area, metrics: [
    {label: 'Tax filers/dependants in low income', value: percent(d.low_income) + '%', bar: d.low_income, colour: '#777'},
    {label: label + ' · share of ' + state.programme + ' cases', value: percent(d.share) + '%',
      bar: d.share, colour: '#713f97'}
  ]})));
  if (!selected.length) $('context-finding').textContent = 'No matching income and assistance values for these places.';
}
// Rscript analysis/site.R: disability_check(); reference period and denominator are fixed here.
function renderDisability() {
  const year = state.contextYear;
  const rates = rateRows(year + '-06-30', 'ODSP', 'all');
  const rows = context.disability.filter(d => d.year === year && d.value !== null)
    .map(d => ({...d, rate: rates.find(r => r.area === d.area)?.rate})).filter(d => d.rate !== undefined);
  const result = guide.disability.find(d => d.year === year);
  $('context-heading').textContent = 'Disability and all ODSP cases · ' + year + ' · ' + rows.length + ' areas';
  $('context-explanation').textContent = 'June cases / July population. This view always uses all ODSP cases.';
  $('context-limit').textContent = 'Different populations and unconfirmed assistance boundaries limit this comparison. It does not measure eligibility or unmet need.';
  const missing = chosenAreas().filter(area => !rows.some(d => d.area === area));
  if (missing.length) $('context-limit').textContent += ' ' + missing.map(area => areaName(area) + ': no comparable pair of values').join('; ') + '.';
  contextSource('13100750', 'disability survey; population source in Methods');
  contextLegend(rows);
  const {svg, width, height} = chart('context-chart', 440, 'Disability survey and ODSP cases per resident in ' + year, 340);
  // Use interval bounds as well as point estimates so uncertainty stays in view.
  const x = d3.scaleLinear().domain(padded(rows.flatMap(d => [d.lower, d.upper]), 0, 100)).range([65, width - 30]);
  const y = d3.scaleLinear().domain(padded(rows.map(d => d.rate))).range([height - 60, 55]);
  svg.append('g').attr('transform', 'translate(0,' + (height - 60) + ')').call(d3.axisBottom(x).ticks(5));
  svg.append('g').attr('transform', 'translate(65,0)').call(d3.axisLeft(y).ticks(5).tickSize(-(width - 95)));
  svg.append('text').attr('x', 65).attr('y', 22).text('All ODSP cases per 1,000 residents');
  svg.append('text').attr('x', width / 2).attr('y', height - 12).attr('text-anchor', 'middle').text('People aged 15+ reporting a disability (%)');
  const ordered = rows.slice().sort((a, b) => Number(chosenAreas().includes(a.area)) - Number(chosenAreas().includes(b.area)));
  const labelBoxes = [];
  for (const row of ordered) {
    const active = chosenAreas().includes(row.area);
    const colour = active ? areaColour(row.area) : '#969c9e';
    const description = areaName(row.area) + ': disability ' + percent(row.value) + '% (' + row.lower + '–' + row.upper + '%); ' +
      percent(row.rate) + ' ODSP cases per 1,000' + (row.flag === 'E' ? '; use with caution' : '');
    const g = svg.append('g').attr('data-motion-point', row.area).attr('role', 'button').attr('tabindex', 0).attr('aria-label', description)
      .on('click', () => choose(row.area)).on('keydown', event => keyboardClick(event, () => choose(row.area)))
      .on('pointermove', event => showTip(event, description)).on('focus', event => showTip(event, description))
      .on('pointerleave', hideTip).on('blur', hideTip);
    g.append('line').attr('x1', x(row.lower)).attr('x2', x(row.upper)).attr('y1', y(row.rate)).attr('y2', y(row.rate))
      .attr('stroke', colour).attr('stroke-width', active ? 2.5 : 1).attr('opacity', active ? 1 : .6);
    g.append('circle').attr('cx', x(row.value)).attr('cy', y(row.rate)).attr('r', active ? 6 : 4).attr('fill', colour);
    if (row.flag === 'E') g.append('text').attr('x', x(row.value) + 8).attr('y', y(row.rate) - 2).text('*');
    if (active) {
      const label = g.append('text').style('fill', colour).text(areaName(row.area));
      const box = label.node().getBBox();
      const tx = Math.max(70, Math.min(width - box.width - 10, x(row.value) + 10));
      let ty = y(row.rate) - 13;
      if (labelBoxes.some(b => Math.abs(b.y - ty) < 20 && tx < b.x + b.width && b.x < tx + box.width)) ty = y(row.rate) + 23;
      label.attr('x', tx).attr('y', ty);
      labelBoxes.push({x: tx, y: ty, width: box.width});
    }
  }
  $('context-finding').textContent = 'Areas with higher disability estimates tend to have more ODSP cases per resident (r = ' + d3.format('.2f')(result.r) + '). ' +
    result.caution + ' of ' + result.n + ' survey estimates carry caution flags.';
}

// R: analysis/external.R (labour series) and analysis/site.R (employment comparisons).
function renderEmployment() {
  contextSource('14100459', 'unemployment; OW from the course files');
  const pandemic = state.employmentPeriod === 'pandemic';
  const from = pandemic ? '2019-01-01' : state.baseline;
  const to = pandemic ? '2021-12-31' : state.date;
  $('context-heading').textContent = 'Ontario Works and unemployment · ' + (pandemic ? '2019–2021' : month(dateOf(from)) + ' → ' + month(dateOf(to)));
  $('context-explanation').textContent = 'OW cases above; unemployment below. The same areas and dates appear in both panels. This view always shows Ontario Works.';
  $('context-limit').textContent = 'Unemployment describes the labour force. Coinciding changes and policy dates do not establish a cause.';
  if (from < '2011-01-01' || from === to) {
    empty('context-chart', 'Choose two different dates from 2011 onwards for the labour-market comparison.'); return;
  }
  const programmeRows = data.cases.filter(d => d.programme === 'OW' && chosenAreas().includes(d.area) && d.date >= from && d.date <= to);
  const labourRows = context.employment.filter(d => chosenAreas().includes(d.area) && d.month >= from.slice(0, 7) && d.month <= to.slice(0, 7));
  if (!programmeRows.length || !labourRows.length) { empty('context-chart', 'No matching OW and unemployment data for this area.'); return; }
  const {svg, width} = chart('context-chart', 490, 'Ontario Works and unemployment histories', 340);
  const x = d3.scaleUtc().domain([dateOf(from), dateOf(to)]).range([60, width - 25]);
  const panels = [
    {rows: programmeRows, value: d => d.cases, date: d => dateOf(d.date), top: 55, bottom: 215, title: 'Ontario Works cases'},
    {rows: labourRows, value: d => d.value, date: d => new Date(Date.UTC(+d.month.slice(0, 4), +d.month.slice(5), 0)), top: 295, bottom: 450, title: 'Unemployment rate (%)'}
  ];
  for (const panel of panels) {
    const y = d3.scaleLinear().domain([0, d3.max(panel.rows, panel.value) * 1.1]).nice().range([panel.bottom, panel.top]);
    svg.append('text').attr('x', 60).attr('y', panel.top - 12).text(panel.title);
    svg.append('g').attr('transform', 'translate(60,0)').call(d3.axisLeft(y).ticks(3).tickFormat(d3.format('~s')).tickSize(-(width - 85)));
    svg.append('g').attr('transform', 'translate(0,' + panel.bottom + ')').call(d3.axisBottom(x).ticks(width < 550 ? 3 : 6));
    for (const [area, rows] of d3.group(panel.rows, d => d.area)) {
      svg.append('path').datum(rows).attr('class', 'trace').attr('stroke', areaColour(area))
        .attr('stroke-dasharray', area === state.area ? null : '6 3')
        .attr('d', d3.line().defined(d => panel.value(d) !== null).x(d => x(panel.date(d))).y(d => y(panel.value(d))));
    }
  }
  // Source: canada.ca CERB announcement, 6 April 2020; link beside the chart.
  // A neutral annotation gives timing without attributing the observed fall to one cause.
  const cerb = '2020-04-06';
  if (from <= cerb && to >= cerb) {
    const px = x(dateOf(cerb));
    svg.append('line').attr('x1', px).attr('x2', px).attr('y1', 29).attr('y2', 215).attr('stroke', '#777').attr('stroke-dasharray', '3 3');
    const note = svg.append('text').attr('y', 17).text('CERB applications open · Apr 2020');
    note.attr('x', Math.max(10, Math.min(width - note.node().getComputedTextLength() - 10, px + 8)));
    $('cerb-note').hidden = false;
  }
  svg.append('text').attr('x', width / 2).attr('y', 484).attr('text-anchor', 'middle').text('Year');
  const earlier = pandemic ? '2019-06-30' : from, later = pandemic ? '2020-06-30' : to;
  const findings = chosenAreas().map(area => {
    const start = sourceRow(area, earlier, 'OW'), end = sourceRow(area, later, 'OW');
    const u1 = context.employment.find(d => d.area === area && d.month === earlier.slice(0, 7));
    const u2 = context.employment.find(d => d.area === area && d.month === later.slice(0, 7));
    if (!start || !end || u1?.value == null || u2?.value == null) return null;
    return {area, metrics: [
      {label: 'Unemployment rate change (percentage points)', value: signed(u2.value - u1.value),
        delta: u2.value - u1.value, detail: percent(u1.value) + '% → ' + percent(u2.value) + '%'},
      {label: 'Ontario Works cases', value: d3.format('+,')(end.cases - start.cases),
        delta: end.cases - start.cases, detail: number(start.cases) + ' → ' + number(end.cases)}
    ]};
  }).filter(Boolean);
  signalSummary($('context-finding'), findings);
  if (!findings.length) $('context-finding').textContent = 'No matching values for these places.';
  $('context-explanation').textContent += ' Readout: ' + month(dateOf(earlier)) + ' → ' + month(dateOf(later)) + '.';
}
// One line describing a school: where it is and what provision it offers.
function schoolMeta(entries) {
  return [...new Set(entries.map(schoolLocation))].join('; ') +
    (entries[0].kind === 'hospital' ? ' · Hospital-board school' : '') +
    (entries[0].kind === 'programme' ? ' · ' + entries[0].provision :
      ' · ' + [...new Set(entries.map(d => d.code))].join(' / '));
}
// Source notes for external listings and board programme sites.
function schoolNotes(entries) {
  const notes = [];
  if (entries.some(d => d.external)) {
    const note = document.createElement('p'); note.className = 'small-note';
    note.append('External listing: ');
    for (const [i, [label, url]] of [['2024–25 operating status', schoolSupport.ccjl_role_source],
      ['2023 geocoded location', schoolSupport.ccjl_location_source]].entries()) {
      if (i) note.append(' · ');
      const a = document.createElement('a'); a.textContent = label; a.href = url; note.append(a);
    }
    notes.push(note);
  }
  if (entries[0].kind === 'programme') {
    const note = document.createElement('p'); note.className = 'small-note';
    const a = document.createElement('a'); a.href = entries[0].role_source;
    a.textContent = entries[0].source_label; note.append(a,
      '. Ministry code and location are from the 2024–25 course file. This is not a Deaf school designation.');
    notes.push(note);
  }
  return notes;
}
// Rscript analysis/site.R and analysis/schools.R: keep original IDs, codes and stages.
function renderSchools() {
  if (!$('school-rows')) return; // The school list is commented out in index.html.
  const matches = schoolRows();
  const rows = shownSchools();
  rows.sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const openSchools = new Set([...$('school-rows').querySelectorAll('details[open]')].map(el => el.dataset.school));
  $('school-rows').replaceChildren();
  const provision = {all: 'All listed provision', provincial: 'Provincial / demonstration', hospital: 'Hospital-board schools'};
  const filters = [provision[state.code] || state.code,
    state.stage === 'all' ? 'both stages' : state.stage, state.year.replace('-', '–')].join(' · ');
  const programmeRows = rows.filter(d => d.kind === 'programme');
  const institutionRows = rows.filter(d => d.kind !== 'programme');
  $('school-summary').textContent = (rows.length ? schoolLabel(institutionRows) +
    (programmeRows.length ? ' + ' + programmeLabel(programmeRows) : '') :
    'No matching schools listed in this year’s file') + ' · ' +
    chosenAreas().map(areaName).join(' and ') + ' · ' + filters;
  if (chosenAreas().includes('505') && state.year > '2018-2019' && state.year !== '2024-2025') {
    $('school-summary').textContent += '. Centre Jules-Léger is not listed in this year’s file; this is not evidence of no provision.';
  }
  // Rscript analysis/site.R: group by the institution crosswalk; retain every source row.
  const institutions = [...d3.group(rows, schoolName)]
    .sort((a, b) => a[1][0].city.localeCompare(b[1][0].city) || a[0].localeCompare(b[0]));
  for (const [name, entries] of institutions) {
    const school = document.createElement('details');
    school.className = 'school-entry';
    school.dataset.school = name;
    school.open = openSchools.has(name);
    const summary = document.createElement('summary');
    const title = document.createElement('strong');
    title.textContent = name;
    const location = document.createElement('span');
    location.className = 'record-note';
    location.textContent = schoolMeta(entries);
    summary.append(title, location);
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    const table = document.createElement('table');
    const caption = document.createElement('caption');
    caption.textContent = name + (entries[0].kind === 'programme' ?
      ' · ' + entries[0].programme_period + '; location and Ministry code 2024–25' : entries.some(d => d.external) ?
      ' · external records (2023); operating status 2024–25' :
      ' · source entries · ' + state.year.replace('-', '–'));
    table.innerHTML = '<thead><tr><th scope="col">Source entry</th><th scope="col">Code</th>' +
      '<th scope="col">Stage</th></tr></thead>';
    table.prepend(caption);
    const body = document.createElement('tbody');
    for (const row of entries) {
      const tr = document.createElement('tr');
      tr.dataset.id = row.id;
      const label = document.createElement('td');
      label.textContent = row.name;
      const note = document.createElement('span');
      note.className = 'record-note';
      note.textContent = 'School ' + row.id;
      label.append(note);
      tr.append(label);
      for (const value of [row.code, row.stage]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      body.append(tr);
    }
    table.append(body);
    wrap.append(table);
    school.append(summary, wrap);
    school.append(...schoolNotes(entries));
    $('school-rows').append(school);
  }
  if (!rows.length) {
    const box = document.createElement('div');
    box.className = 'empty';
    const message = document.createElement('p');
    const scope = chosenAreas().map(areaName).join(' or ');
    message.textContent = chosenAreas().includes('505') && state.year > '2018-2019' ?
      'Centre Jules-Léger is not listed in this year’s file. This does not establish an absence of provision.' :
      'No schools in the selected groups are listed in ' + scope +
      '. Other special education provision is not shown.';
    if (matches.length) {
      const cities = [...new Set(matches.map(d => d.city))].sort();
      const where = cities.length <= 4 ? new Intl.ListFormat('en-GB').format(cities) : 'other places';
      message.textContent += ' Matching schools are listed in ' + where + '.';
    } else message.textContent += ' Try another code or stage for ' + state.year.replace('-', '–') + '.';
    const actions = document.createElement('div');
    actions.className = 'empty-actions';
    if (state.code !== 'all' || state.stage !== 'all') {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Clear school filters';
      button.addEventListener('click', () => {
        state.code = 'all'; state.stage = 'all'; mapView = null; render();
        $('code').focus({preventScroll: true});
      });
      actions.append(button);
    }
    box.append(message, actions);
    $('school-rows').append(box);
  }
}
// Rscript analysis/site.R: comparison() and population_ranks() back the final request.
function renderNext() {
  const pairs = populationPairs();
  const period = populationWindow();
  $('final-finding').textContent = pairs.length ?
    month(dateOf(period.start)) + ' → ' + month(dateOf(period.end)) + '. ' + populationFinding() :
    'Compare the selected counts and shares. Population comparisons use the available June snapshots.';
  if (state.area === 'outside' && !state.compare) {
    $('next-request').textContent = 'This place has school listings but no matching caseload series. Request comparable local assistance data.';
    return;
  }
  const subjects = {family: 'entries, closures and family-type changes', age: 'entries, closures and a finer applicant-age breakdown',
    size: 'entries, closures and changes in family size', duration: 'entries, closures and movement between duration bands'};
  const covered = chosenAreas().filter(area => area !== 'outside');
  $('next-request').textContent = 'Ask ' + covered.map(areaName).join(' and ') + ' for ' +
    subjects[state.breakdown] + ' over the same period.';
}
// Step 2: cases per 1,000 residents (ODSP or OW) beside the number of named specialised schools,
// for all 15 areas. An area-level pairing only: the files do not link pupils to cases.
function linkRateYear() {
  // A school year ends in June, matching the June caseload snapshot of its end year.
  const years = [...new Set(context.rates.map(d => d.year))].sort((a, b) => a - b);
  const end = +state.year.slice(-4);
  return years.filter(y => y <= end).at(-1) ?? years.at(-1);
}
function renderLink() {
  const year = linkRateYear();
  const schools = schoolRows().filter(d => d.kind !== 'programme');
  const rows = areas.map(([area, name]) => {
    const rate = context.rates.find(d => d.area === area && d.programme === state.programme && d.year === year);
    return {area, name, rate: rate?.rate ?? null, count: schoolCount(schools.filter(d => schoolInArea(d, area)))};
  }).filter(d => d.rate !== null).sort((a, b) => b.rate - a.rate);
  const max = d3.max(rows, d => d.rate) || 1;
  const host = $('link-chart');
  host.replaceChildren();
  const head = document.createElement('div'); head.className = 'link-row link-head'; head.setAttribute('role', 'row');
  for (const text of ['Area', state.programme + ' cases per 1,000 residents', 'Named schools']) {
    const cell = document.createElement('span'); cell.setAttribute('role', 'columnheader'); cell.textContent = text; head.append(cell);
  }
  host.append(head);
  for (const row of rows) {
    const chosen = chosenAreas().includes(row.area);
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'link-row' + (chosen ? ' chosen' : '');
    button.setAttribute('role', 'row'); button.dataset.area = row.area;
    button.style.setProperty('--area-colour', chosen ? areaHue(row.area) : '#a9aeac');
    button.setAttribute('aria-label', row.name + ': ' + d3.format('.1f')(row.rate) + ' ' + state.programme + ' cases per 1,000 residents; ' +
      (row.count ? row.count + ' named ' + (row.count === 1 ? 'school' : 'schools') : 'no named schools listed'));
    button.addEventListener('click', () => choose(row.area));
    const name = document.createElement('span'); name.className = 'link-name'; name.setAttribute('role', 'cell');
    if (row.area === state.compare) name.classList.add('compared');
    name.textContent = row.name;
    const rate = document.createElement('span'); rate.className = 'link-rate'; rate.setAttribute('role', 'cell');
    const track = document.createElement('span'); track.className = 'link-track';
    const bar = document.createElement('span'); bar.className = 'link-bar'; bar.style.width = (100 * row.rate / max) + '%';
    track.append(bar);
    const value = document.createElement('span'); value.className = 'link-value'; value.textContent = d3.format('.1f')(row.rate);
    rate.append(track, value);
    const count = document.createElement('span'); count.className = 'link-schools'; count.setAttribute('role', 'cell');
    const dots = document.createElement('span'); dots.className = 'link-dots'; dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < Math.min(row.count, 8); i++) dots.append(document.createElement('i'));
    const n = document.createElement('span'); n.className = 'link-count';
    n.textContent = row.count ? (row.count > 8 ? '+' + (row.count - 8) + ' · ' : '') + row.count : 'None listed';
    count.append(dots, n);
    button.append(name, rate, count);
    host.append(button);
  }
  const provision = {all: 'all listed provision', provincial: 'provincial / demonstration', hospital: 'hospital-board schools'};
  $('link-scope').textContent = state.programme + ' · June ' + year + ' cases per 1,000 residents · ' + state.year.replace('-', '–') +
    ' schools · ' + (provision[state.code] || state.code) + (state.stage === 'all' ? '' : ' · ' + state.stage) +
    ' (school filters from step 1)';
  const withSchools = rows.filter(d => d.count > 0), without = rows.filter(d => d.count === 0);
  const fmt = d3.format('.1f'), top = rows[0], bottom = rows.at(-1);
  let text = 'In June ' + year + ', ' + state.programme + ' cases per 1,000 residents ranged from ' + fmt(bottom.rate) + ' in ' + bottom.name +
    ' to ' + fmt(top.rate) + ' in ' + top.name + '. ' + withSchools.length + ' of ' + rows.length + ' areas have at least one named school';
  if (withSchools.length && without.length) text += '; their median is ' + fmt(d3.median(withSchools, d => d.rate)) +
    ' per 1,000, against ' + fmt(d3.median(without, d => d.rate)) + ' in the ' + without.length + ' without';
  text += '.';
  const picked = rows.filter(d => chosenAreas().includes(d.area));
  if (picked.length) text += ' ' + picked.map(d => d.name + ': ' + fmt(d.rate) + ' per 1,000 and ' +
    (d.count ? d.count + ' named ' + (d.count === 1 ? 'school' : 'schools') : 'no named schools')).join('; ') + '.';
  $('link-finding').textContent = text;
}
function render() {
  const focused = document.activeElement;
  const groupKey = focused.dataset?.group;
  const focusArea = focused.dataset?.area;
  const cardArea = focused.closest('.profile-card')?.dataset.area;
  const focusLabel = focused.getAttribute('aria-label');
  const focusHost = focused.closest('#map, #link-chart, #comparison, #profile-grid, #change-grid, #rank-bridge, #context-chart, #composition-matrix')?.id;
  syncControls();
  const status = $('selection-status');
  status.replaceChildren();
  chosenAreas().forEach((area, i) => {
    if (i) status.append(' · ');
    const span = document.createElement('span'); span.className = 'selected-place';
    const swatch = document.createElement('i'); swatch.style.borderColor = areaColour(area);
    if (i) swatch.style.borderTopStyle = 'dashed';
    swatch.setAttribute('aria-hidden', 'true'); span.append(swatch, areaName(area));
    status.append(span);
  });
  // The selects carry the area colour key now that the controls are always shown.
  $('area').style.setProperty('--area-colour', areaColour(state.area));
  $('compare').style.setProperty('--area-colour', state.compare ? areaColour(state.compare) : 'var(--line)');
  const visible = id => $(id).getClientRects().length > 0;
  if (visible('explore')) { renderMap(); renderSchools(); }
  if (visible('link')) renderLink();
  if (visible('profiles')) { renderProfiles(); if ($('area-comparison').open) renderComparison(); }
  if (visible('history-section')) {
    $('history-title').textContent = state.changeView === 'population' ?
      '4. Compare counts with population' : state.changeView === 'categories' ? '4. Compare category changes' : '4. Check the change';
    const period = state.changeView === 'population' ? populationWindow() : {start: state.baseline, end: state.date};
    $('history-scope').textContent = (state.changeView === 'categories' ? 'All breakdowns' : groupName()) +
      ' · ' + state.programme + ' · ' + month(dateOf(period.start)) + ' → ' + month(dateOf(period.end));
    if (state.changeView === 'history') {
      renderHistory();
    } else if (state.changeView === 'categories') renderChanges();
    else renderRanks();
  }
  if (visible('context')) renderContext();
  if (window.renderResearch) window.renderResearch();
  renderNext();
  if (ready) syncURL();
  if (!document.contains(focused) && focusHost) {
    const replacement = [...$(focusHost).querySelectorAll('[tabindex], button')].find(el =>
      groupKey ? el.dataset.group === groupKey && (focusArea ? el.dataset.area === focusArea :
        el.closest('.profile-card')?.dataset.area === cardArea) :
        focusLabel && el.getAttribute('aria-label') === focusLabel);
    replacement?.focus({preventScroll: true});
  }
  window.dispatchEvent(new Event('lyncs:render'));
}

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(render, 150);
});
// Leave the opening in view on first load; shared links retain their own section anchor.
let ready = false;
render();
ready = true;
