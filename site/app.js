const data = window.DATA;
const context = window.CONTEXT;
const geography = window.GEOGRAPHY;
const $ = id => document.getElementById(id);
const number = d3.format(',');
const percent = d3.format('.1f');
const month = d3.utcFormat('%B %Y');
const dateOf = value => new Date(value + 'T00:00:00Z');
const blue = '#2166ac';
const rust = '#a34b2d';
// Category hues stay separate from the blue/rust area colours. Labels carry the values.
const palette = ['#18734a', '#713f97', '#555555', '#a52a70'];
const names = new Map(data.cases.map(d => [d.area, d.name]));
const areas = [...names].sort((a, b) => a[1].localeCompare(b[1]));
const dates = [...new Set(data.cases.map(d => d.date))].sort();
const defaults = {year: '2024-2025', programme: 'ODSP', date: '2025-06-30', baseline: '2015-06-30',
  area: '555', compare: '543', code: 'all', stage: 'all', full: false,
  measure: 'cases', breakdown: 'family', group: 'all', historyScale: 'level',
  contextView: 'none', contextYear: 2022, step: 1, mode: 'guide',
  changeView: 'history', employmentPeriod: 'pandemic', allSchools: false};
const state = {...defaults};
let mapView = null;
let mapZoom;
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
function areaColour(id) { return id === state.area ? blue : id === state.compare ? rust : '#b4b9b8'; }
function schoolRows() {
  return data.schools.filter(d => d.year === state.year &&
    (state.code === 'all' || d.code === state.code) && (state.stage === 'all' || d.stage === state.stage));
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
function choose(area) {
  if (area === state.compare) state.compare = state.area === 'outside' ? '' : state.area;
  state.area = area;
  if (['595', '580'].includes(area) && !state.full) { state.full = true; mapView = null; }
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
const stageIds = ['explore', 'profiles', 'history-section', 'context', 'next-steps'];
function schoolNames(rows) { return [...new Set(rows.map(d => guide.schools[d.id]))].sort(); }
function schoolCount(rows) { return schoolNames(rows).length; }
function schoolLabel(rows) { const n = schoolCount(rows); return n + ' named ' + (n === 1 ? 'school' : 'schools'); }
function enrolmentLabel(value) {
  if (value === 'SP') return 'Suppressed (SP)';
  return /^\d+$/.test(value) ? number(+value) : value || 'Not reported';
}
function schoolLocation(row) {
  if (row.status === 'Coordinates unavailable') return row.city + ' · Coordinates not reported';
  if (!row.area) return row.city + ' · Outside caseload coverage';
  return (row.city === areaName(row.area) ? row.city : row.city + ' · ' + areaName(row.area)) + ' CMA';
}
function openSchoolLocation(place) {
  choose(place.area || 'outside');
  $('school-details').open = true;
  const names = schoolNames(place.records);
  const entries = [...$('school-rows').querySelectorAll('.school-entry')]
    .filter(el => names.includes(el.dataset.school));
  entries.forEach(el => { el.open = true; });
  entries[0]?.querySelector('summary').focus();
}
function schoolInArea(row, area) {
  if (area === 'outside') return row.status === 'Outside assistance coverage';
  // Earlier Ottawa entries have no coordinates; list them without placing a map point.
  return row.area === area || (area === '505' && guide.schools[row.id].startsWith('Centre Jules-Léger'));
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
  const earlier = rateRows(state.baseline), later = rateRows();
  return chosenAreas().map(area => ({area, start: earlier.find(d => d.area === area),
    end: later.find(d => d.area === area)})).filter(d => d.start && d.end);
}
function restoreSelection() {
  const params = new URLSearchParams(location.search);
  const allowed = {
    year: data.years, programme: ['OW', 'ODSP'], date: dates, baseline: dates,
    area: [...names.keys(), 'outside'], compare: ['', ...names.keys()],
    code: ['all', 'Deaf', 'Blind', 'Deaf/Blind', 'Demonstration'], stage: ['all', 'Elementary', 'Secondary'],
    breakdown: ['family', 'age', 'size', 'duration'], measure: ['cases', 'share'],
    historyScale: ['level', 'index'], contextView: ['none', 'income', 'disability', 'employment'],
    mode: ['guide', 'explore'], step: ['1', '2', '3', '4', '5'], changeView: ['history', 'population'],
    full: ['true', 'false'], allSchools: ['true', 'false'], employmentPeriod: ['pandemic', 'selection']
  };
  let invalid = false;
  for (const [key, values] of Object.entries(allowed)) if (params.has(key)) {
    const value = params.get(key);
    if (values.includes(value)) state[key] = key === 'step' ? +value :
      ['full', 'allSchools'].includes(key) ? value === 'true' : value;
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
  if (state.baseline > state.date) { state.baseline = state.date; invalid = true; }
  if (state.area === state.compare) { state.compare = ''; invalid = true; }
  const legacy = stageIds.indexOf(location.hash.slice(1));
  if (!params.has('step') && legacy >= 0) state.step = legacy + 1;
  if (!params.has('step') && location.hash === '#population-section') { state.step = 3; state.changeView = 'population'; }
  $('restore-note').hidden = !invalid;
  $('restore-note').textContent = invalid ? 'Some saved settings were unavailable. The selection above shows the values used instead.' : '';
}
function selectionURL() {
  const url = new URL(location.href);
  for (const key of Object.keys(defaults)) url.searchParams.set(key, String(state[key]));
  url.hash = stageIds[state.step - 1];
  return url;
}
function syncURL() { history.replaceState(null, '', selectionURL()); }
function showStep(step, focus = true) {
  state.step = step;
  render();
  if (focus) $(stageIds[step - 1]).querySelector('h2').focus();
}
function explore() {
  state.mode = 'explore';
  $('selection-controls').open = true;
  render();
  $('guide-nav').scrollIntoView({block: 'start'});
}
function resetExample() {
  Object.assign(state, defaults); mapView = null;
  for (const id of ['selection-controls', 'school-details', 'history-options', 'context-year-label']) $(id).open = false;
  $('school-rows').querySelectorAll('details').forEach(el => { el.open = false; });
  showStep(1);
}
function syncControls() {
  if (state.group === 'all') state.measure = 'cases';
  for (const key of ['year', 'programme', 'date', 'area', 'compare', 'code', 'stage', 'measure', 'breakdown']) $(key).value = state[key];
  $('measure').querySelector('[value="share"]').disabled = state.group === 'all';
  $('measure').disabled = state.historyScale === 'index';
  optionList('baseline', dates.filter(d => d <= state.date).map(d => [d, month(dateOf(d))]));
  $('baseline').value = state.baseline;
  $('history-scale').value = state.historyScale;
  $('context-view').value = state.contextView;
  $('income-category-label').hidden = state.contextView !== 'income';
  optionList('income-category', [['all', 'Choose a category'], ...categories()]);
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
  $('employment-period-label').hidden = state.contextView !== 'employment';
  $('employment-period').value = state.employmentPeriod;
  $('all-schools').checked = state.allSchools;
  document.querySelectorAll('.guide-step').forEach(el => { el.hidden = state.mode === 'guide' && +el.dataset.stage !== state.step; });
  document.querySelectorAll('[data-step]').forEach(el => el.setAttribute('aria-current', +el.dataset.step === state.step ? 'step' : 'false'));
  document.querySelectorAll('[data-change]').forEach(el => el.setAttribute('aria-pressed', el.dataset.change === state.changeView));
  $('history-view').hidden = state.changeView !== 'history';
  $('population-section').hidden = state.changeView !== 'population';
  document.querySelector('[data-next="2"]').textContent = state.breakdown === 'family' && state.group === 'all' ?
    'Next: compare single-parent cases →' : 'Next: compare the caseloads →';
}
optionList('year', data.years.slice().reverse().map(y => [y, y.replace('-', '–')]));
optionList('date', dates.slice().reverse().map(d => [d, month(dateOf(d))]));
optionList('area', [...areas, ['outside', 'Belleville · school data only']]);
optionList('compare', [['', 'No comparison'], ...areas]);
restoreSelection();
if (state.mode === 'explore') $('selection-controls').open = true;
for (const id of ['year', 'programme', 'area', 'compare', 'code', 'stage', 'measure', 'breakdown']) {
  $(id).addEventListener('change', event => {
    if (id === 'area') { choose(event.target.value); return; }
    state[id] = event.target.value;
    if (id === 'compare' && ['595', '580'].includes(state.compare) && !state.full) { state.full = true; mapView = null; }
    if (id === 'programme' || id === 'breakdown') state.group = 'all';
    if (state.area === state.compare) state.compare = '';
    render();
  });
}
$('date').addEventListener('change', event => setDate(event.target.value));
$('baseline').addEventListener('change', event => { state.baseline = event.target.value; render(); });
$('history-scale').addEventListener('change', event => { state.historyScale = event.target.value; render(); });
$('context-view').addEventListener('change', event => {
  state.contextView = event.target.value;
  if (state.contextView === 'income') state.contextYear = 2023;
  if (state.contextView === 'disability') state.contextYear = 2022;
  render();
});
$('context-year').addEventListener('change', event => { state.contextYear = +event.target.value; render(); });
$('income-category').addEventListener('change', event => { state.group = event.target.value; render(); });
$('employment-period').addEventListener('change', event => { state.employmentPeriod = event.target.value; render(); });
$('all-schools').addEventListener('change', event => { state.allSchools = event.target.checked; render(); });
$('clear-group').addEventListener('click', () => { state.group = 'all'; render(); });
$('reset').addEventListener('click', resetExample);
$('start-example').addEventListener('click', resetExample);
$('explore-mode').addEventListener('click', explore);
$('keep-exploring').addEventListener('click', explore);
$('history-options').addEventListener('toggle', () => { if ($('history-options').open) renderChanges(); });
document.querySelectorAll('[data-step]').forEach(el => el.addEventListener('click', () => showStep(+el.dataset.step)));
document.querySelectorAll('[data-next]').forEach(el => el.addEventListener('click', () => {
  if (+el.dataset.next === 2 && state.breakdown === 'family' && state.group === 'all') state.group = 'ftsp';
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
$('extent').addEventListener('click', () => { state.full = !state.full; mapView = null; render(); });
$('map-in').addEventListener('click', () => d3.select('#map svg').call(mapZoom.scaleBy, 1.5));
$('map-out').addEventListener('click', () => d3.select('#map svg').call(mapZoom.scaleBy, 1 / 1.5));
$('map-reset').addEventListener('click', () => { mapView = null; renderMap(); });
$('map').addEventListener('keydown', event => {
  const svg = d3.select('#map svg');
  const k = d3.zoomTransform(svg.node()).k;
  const direction = {ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60]}[event.key];
  if (direction) svg.call(mapZoom.translateBy, direction[0] / k, direction[1] / k);
  else if (event.key === '+' || event.key === '=') svg.call(mapZoom.scaleBy, 1.5);
  else if (event.key === '-') svg.call(mapZoom.scaleBy, 1 / 1.5);
  else if (event.key === 'Home') { mapView = null; renderMap(); }
  else return;
  event.preventDefault();
});
$('course-source').href = data.sources.course;
$('boundary-source').href = data.sources.boundaries;
$('data-release').textContent = guide.release + '. Shared links save settings; later data revisions may change results.';
// R: opening. Counts and ratios answer different questions; neither measures unmet need.
$('opening-finding').textContent = `ODSP counts rose in ${guide.opening.counts_up} of 15 areas between June 2015 and June 2025. Per 1,000 residents, they fell in ${guide.opening.rates_down}.`;

// A local projection keeps the map independent of tile services.
function projectedCoordinates(c) {
  return typeof c[0] === 'number' ? [c[0] * .7, -c[1]] : c.map(projectedCoordinates);
}
function projectedFeature(f) {
  return {...f, geometry:{...f.geometry,coordinates:projectedCoordinates(f.geometry.coordinates)}};
}
const mapAreas = geography.areas.features.map(projectedFeature);
const land = geography.outline.features.map(projectedFeature);
function renderMap() {
  const host = $('map');
  const w = host.clientWidth, h = host.clientHeight;
  const fullBox = {type: 'MultiPoint', coordinates: [[-95.3 * .7, -41.5], [-74 * .7, -57.2]]};
  const projection = d3.geoIdentity().fitExtent([[20, 15], [w - 20, h - 15]], fullBox);
  const path = d3.geoPath(projection);
  const point = d => projection([d.lon * .7, -d.lat]);
  const bounds = path.bounds({type: 'FeatureCollection', features: land});
  const limit = [[bounds[0][0] - 30, bounds[0][1] - 30], [bounds[1][0] + 30, bounds[1][1] + 30]];
  host.replaceChildren();
  const svg = d3.select(host).append('svg').attr('viewBox', `0 0 ${w} ${h}`);
  svg.append('title').text('Drag or zoom to explore Ontario school locations and assistance areas');
  const regions = svg.append('g').attr('class', 'map-regions');
  regions.selectAll('.land').data(land).join('path').attr('class', 'land').attr('d', path);
  regions.selectAll('.area').data(mapAreas).join('path')
    .attr('class', d => 'area' + (d.properties.CMAUID === state.area ? ' selected' : d.properties.CMAUID === state.compare ? ' compared' : ''))
    .attr('d', path).attr('role', 'button').attr('tabindex', 0)
    .attr('aria-label', d => 'Select ' + names.get(d.properties.CMAUID))
    .attr('aria-pressed', d => d.properties.CMAUID === state.area)
    .on('click', (event, d) => choose(d.properties.CMAUID))
    .on('keydown', (event, d) => keyboardClick(event, () => choose(d.properties.CMAUID)))
    .on('pointermove', (event, d) => { if (!host.classList.contains('dragging')) showTip(event, names.get(d.properties.CMAUID)); })
    .on('pointerleave', hideTip).on('blur', hideTip);
  const rows = schoolRows();
  // Rscript analysis/site.R checks the city groups. Nearby Milton points otherwise overlap.
  // Each city marker centres its distinct coordinates; source coordinates stay unchanged.
  const cities = [...d3.group(rows.filter(d => d.lon !== null && d.lat !== null), d => d.city)]
    .map(([, records]) => {
      const locations = [...new Map(records.map(d => [d.location, d])).values()];
      return {...records[0], records, lon: d3.mean(locations, d => d.lon), lat: d3.mean(locations, d => d.lat)};
    }).sort((a, b) => point(a)[1] - point(b)[1]);
  const description = d => d.city + ': ' + schoolLabel(d.records) + '. ' +
    schoolNames(d.records).join('; ') + '. ' +
    (d.area ? areaName(d.area) + ' metropolitan area.' : 'Outside caseload coverage.') + ' Open school entries.';
  const dots = svg.append('g').selectAll('.location').data(cities).join('g').attr('class', 'location')
    .attr('role', 'button').attr('tabindex', 0)
    .attr('aria-label', description)
    .on('click', (event, d) => openSchoolLocation(d))
    .on('keydown', (event, d) => keyboardClick(event, () => openSchoolLocation(d)))
    .on('pointermove', (event, d) => { if (!host.classList.contains('dragging')) showTip(event, description(d)); })
    .on('focus', (event, d) => showTip(event, description(d)))
    .on('pointerleave', hideTip).on('blur', hideTip);
  dots.append('circle').attr('r', 12).attr('fill', 'transparent');
  dots.append('circle').attr('class', d => 'school-dot' + (d.area ? '' : ' outside')).attr('r', 5);
  const offsets = {London: [-25, 28], Brantford: [-55, -8], Milton: [18, -32], Belleville: [12, -18]};
  const cityLabels = svg.append('g').attr('class', 'city-labels').selectAll('g').data(cities).join('g');
  cityLabels.append('line').attr('stroke', '#777').attr('stroke-width', .5);
  cityLabels.append('text').text(d => d.city + ' · ' + schoolCount(d.records) +
    (schoolCount(d.records) === 1 ? ' school' : ' schools'));
  const places = [
    {name: 'Thunder Bay', lon: -89.3, lat: 49, north: true},
    {name: 'Greater Sudbury', lon: -81, lat: 47.3, north: true},
    {name: 'Ottawa', lon: -75.65, lat: 45.6},
    {name: 'Lake Ontario', lon: -78.7, lat: 43.3}
  ];
  const placeLabels = svg.append('g').attr('class', 'place-labels').selectAll('text').data(places).join('text')
    .attr('class', 'map-label').text(d => d.name);
  // Keep labels and school markers the same size while the geography moves.
  mapZoom = d3.zoom().extent([[0, 0], [w, h]]).scaleExtent([1, 32]).translateExtent(limit)
    .clickDistance(5).tapDistance(8)
    .on('start', event => {
      hideTip();
      host.classList.toggle('dragging', ['mousedown', 'touchstart'].includes(event.sourceEvent?.type));
    })
    .on('zoom', event => {
      const t = event.transform;
      mapView = {centre: projection.invert(t.invert([w / 2, h / 2])), k: t.k};
      regions.attr('transform', t);
      dots.attr('transform', d => `translate(${t.apply(point(d))})`);
      const broad = t.k < 1.6;
      cityLabels.each(function(d, i) {
        const p = t.apply(point(d));
        const offset = offsets[d.city] || [9, -10];
        const labelX = broad ? Math.max(130, d3.min(cities, city => t.apply(point(city))[0]) - 24) : p[0] + offset[0];
        const labelY = broad ? h - 20 - 22 * (cities.length - 1 - i) : p[1] + offset[1];
        const g = d3.select(this);
        g.attr('display', p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h ? 'none' : null);
        g.select('line').attr('x1', p[0]).attr('y1', p[1]).attr('x2', labelX).attr('y2', labelY - 4);
        g.select('text').attr('x', labelX).attr('y', labelY).attr('text-anchor', broad ? 'end' : 'start');
      });
      placeLabels.attr('x', d => t.apply(point(d))[0]).attr('y', d => t.apply(point(d))[1]);
      $('map-in').disabled = t.k >= 32 - .001;
      $('map-out').disabled = t.k <= 1 + .001;
      hideTip();
    })
    .on('end', () => host.classList.remove('dragging'));
  svg.call(mapZoom);
  let transform;
  if (mapView) {
    const centre = projection(mapView.centre);
    transform = d3.zoomIdentity.translate(w / 2 - mapView.k * centre[0], h / 2 - mapView.k * centre[1]).scale(mapView.k);
  } else if (state.full) transform = d3.zoomIdentity;
  else {
    const a = point({lon: -83.7, lat: 46.5}), b = point({lon: -74.1, lat: 41.8});
    const k = Math.max(1, Math.min((w - 40) / (b[0] - a[0]), (h - 30) / (b[1] - a[1])));
    transform = d3.zoomIdentity.translate(w / 2 - k * (a[0] + b[0]) / 2, h / 2 - k * (a[1] + b[1]) / 2).scale(k);
  }
  svg.call(mapZoom.transform, mapZoom.constrain()(transform, [[0, 0], [w, h]], limit));
  $('extent').textContent = state.full ? 'Zoom to southern Ontario' : 'Show all Ontario';
  // Rscript analysis/site.R: the ID crosswalk keeps W. Ross Macdonald as one institution.
  const citiesListed = new Set(rows.map(d => d.city)).size;
  $('coverage').textContent = state.year.replace('-', '–') + ' file: ' + (rows.length ? schoolLabel(rows) +
    ' in ' + citiesListed + (citiesListed === 1 ? ' city.' : ' cities.') : 'No matching schools listed.') +
    ' Locations show institutions, not where pupils live.';
  const unplaced = rows.filter(d => d.location === null);
  if (unplaced.length) $('coverage').textContent += ' Coordinates are missing for ' + schoolLabel(unplaced) + '; see School details.';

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
    title.textContent = areaName(area);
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
  } else $('profile-finding').textContent = a ? 'Choose a second area to compare.' : 'Belleville is outside the caseload files’ coverage.';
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
  if (!rows.length) { empty('history', 'Belleville is outside the caseload files’ coverage.'); $('history-readout').textContent = ''; return; }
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
  // Rscript analysis/site.R: comparison(). These are net changes, not entries or exits.
  const parts = chosenAreas().map(area => {
    const start = sourceRow(area, state.baseline), end = sourceRow(area, state.date);
    if (!start || !end) return areaName(area) + ': no matching caseload data';
    if (state.measure === 'share' && state.historyScale !== 'index') {
      return areaName(area) + ': ' + signed(100 * (selectedCount(end) / end.cases - selectedCount(start) / start.cases)) + ' percentage points';
    }
    const delta = selectedCount(end) - selectedCount(start);
    const growth = changePercent(selectedCount(start), selectedCount(end));
    return areaName(area) + ': ' + d3.format('+,')(delta) + ' cases' +
      (growth === null ? ' (zero starting value)' : ' (' + signed(growth) + '%)');
  });
  $('history-readout').textContent = state.baseline === state.date ? 'Choose two different dates to compare change.' : parts.join('. ') + '.';

  // Dates change through the labelled controls, not when a reader clicks a line.
}
// R: comparison() for each category; the differences sum to the total difference.
function renderChanges() {
  $('change-grid').replaceChildren();
  const cats = categories();
  const rows = data.cases.filter(d => d.programme === state.programme);
  const pairs = chosenAreas().map(area => ({area,
    start: rows.find(d => d.area === area && d.date === state.baseline),
    end: rows.find(d => d.area === area && d.date === state.date)})).filter(d => d.start && d.end);
  const extent = d3.max(pairs.flatMap(d => cats.map(([key]) => Math.abs(d.end[key] - d.start[key])))) || 1;
  for (const pair of pairs) {
    const card = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = areaName(pair.area);
    title.style.color = areaColour(pair.area);
    const host = document.createElement('div');
    host.id = 'change-' + pair.area;
    host.className = 'change-chart';
    card.append(title, host);
    $('change-grid').append(card);
    const {svg, width} = chart(host.id, 220, 'Change by ' + state.breakdown + ' in ' + areaName(pair.area));
    const x = d3.scaleLinear().domain([-extent, extent]).range([width < 450 ? 150 : width * .43, width - 55]);
    const y = d3.scalePoint().domain(cats.map(d => d[0])).range([35, 160]);
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 15).attr('y2', 180).attr('stroke', '#888');
    cats.forEach(([key, label], i) => {
      const change = pair.end[key] - pair.start[key];
      const g = svg.append('g').attr('role', 'button').attr('tabindex', 0)
        .attr('aria-label', label + ', change ' + d3.format('+,')(change) + ' cases')
        .on('click', () => selectGroup(key)).on('keydown', event => keyboardClick(event, () => selectGroup(key)));
      g.append('rect').attr('x', 0).attr('y', y(key) - 14).attr('width', width).attr('height', 28).attr('fill', 'transparent');
      const text = g.append('text').attr('x', 0).attr('y', y(key) + 4).style('font-size', '12px');
      if (width < 450 && label.length > 22) {
        const parts = label === 'Single, without children' ? ['Single, without', 'children'] : ['Couple, with or', 'without children'];
        parts.forEach((part, i) => text.append('tspan').attr('x', 0).attr('dy', i ? 14 : -7).text(part));
      } else text.text(label);
      g.append('rect').attr('x', Math.min(x(0), x(change))).attr('y', y(key) - 5)
        .attr('width', Math.abs(x(change) - x(0))).attr('height', 10).attr('fill', palette[i])
        .attr('opacity', state.group === 'all' || state.group === key ? 1 : .3);
      g.append('text').attr('x', width - 2).attr('y', y(key) + 4).attr('text-anchor', 'end')
        .style('font-size', '12px').text(d3.format('+,')(change));
    });
    svg.append('text').attr('x', 0).attr('y', 208).text('Total change ' + d3.format('+,')(pair.end.cases - pair.start.cases) + ' cases');
  }
}
// Rscript analysis/site.R: population_ranks(), including category-specific ties.
function renderRanks() {
  const rows = rateRows();
  const earlier = rateRows(state.baseline);
  $('population-rows').replaceChildren();
  $('population-readout').hidden = !rows.length || !earlier.length;
  $('population-scope').textContent = groupName() + ' · ' + state.programme + ' · ' + month(dateOf(state.date));
  if (!rows.length || !earlier.length) {
    empty('rank-bridge', 'Population comparisons need June snapshots from 2003–2025. Choose matching June dates in Change selection.');
    $('rank-finding').textContent = '';
    return;
  }
  // One chart, kept at a readable width; narrow screens scroll rather than shrink labels.
  const {svg, width} = chart('rank-bridge', 610, 'Rankings for ' + groupName() + ', ' + month(dateOf(state.date)), 1000);
  const x1 = width * .32, x2 = width * .64;
  const y = d3.scaleLinear().domain([1, 15]).range([70, 560]);
  svg.append('text').attr('x', x1).attr('y', 22).attr('text-anchor', 'end').text('Number of cases');
  svg.append('text').attr('x', x2).attr('y', 22).text('Cases per 1,000 residents');
  svg.append('text').attr('x', x1).attr('y', 44).attr('text-anchor', 'end').text('Highest first · ' + month(dateOf(state.date)));
  const ordered = rows.slice().sort((a, b) => Number(chosenAreas().includes(a.area)) - Number(chosenAreas().includes(b.area)));
  for (const row of ordered) {
    const active = chosenAreas().includes(row.area);
    const line = svg.append('path').attr('class', 'rank-link')
      .attr('d', `M${x1},${y(row.count_rank)} C${width / 2},${y(row.count_rank)} ${width / 2},${y(row.rate_rank)} ${x2},${y(row.rate_rank)}`)
      .attr('stroke', areaColour(row.area)).attr('stroke-opacity', active ? 1 : .45)
      .attr('stroke-width', active ? 3 : 1.5).attr('tabindex', 0).attr('role', 'button')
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
  $('population-caption').textContent = groupName() + ' · June ' + state.baseline.slice(0, 4) + ' → June ' + state.date.slice(0, 4);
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
  if (state.baseline === state.date) return 'Choose two different dates to compare change.';
  if (!pairs.length) return 'Choose covered areas and matching June dates for the population comparison.';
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
function renderContext() {
  $('context-chart').className = 'context-chart ' + state.contextView;
  $('context-chart').hidden = state.contextView === 'none' || (state.contextView === 'income' && state.group === 'all');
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
  if (chosenAreas().includes('outside')) $('context-limit').textContent += ' Belleville is outside the caseload files’ coverage.';
  contextSource('11100018', 'low income');
  if (!rows.length) { empty('context-chart', 'This year falls outside the assistance series. Choose 2003 or later.'); $('context-finding').textContent = ''; return; }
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
    const g = svg.append('g').attr('role', 'button').attr('tabindex', 0)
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
  $('context-finding').textContent = selected.map(d => areaName(d.area) + ' · ' + percent(d.low_income) +
    '% in low income; ' + percent(d.share) + '% of ' + state.programme + ' cases in this category').join('. ') +
    (selected.length ? '. ' : 'No matching income and assistance values for the selected places. ') +
    '';
}
// Rscript analysis/site.R: disability_check(); reference period and denominator are fixed here.
function renderDisability() {
  const year = state.contextYear;
  const rates = rateRows(year + '-06-30', 'ODSP', 'all');
  const rows = context.disability.filter(d => d.year === year && d.value !== null)
    .map(d => ({...d, rate: rates.find(r => r.area === d.area)?.rate})).filter(d => d.rate !== undefined);
  const result = guide.disability.find(d => d.year === year);
  $('context-heading').textContent = 'Disability and all ODSP cases · ' + year + ' · ' + rows.length + ' areas';
  $('context-explanation').textContent = 'June cases / July population. Horizontal lines show survey 95% confidence intervals; * means use with caution. This view always uses all ODSP cases.';
  $('context-limit').textContent = 'Different populations and unconfirmed assistance boundaries limit this comparison. It does not measure eligibility or unmet need.';
  const missing = chosenAreas().filter(area => !rows.some(d => d.area === area));
  if (missing.length) $('context-limit').textContent += ' ' + missing.map(area => areaName(area) + ': no comparable pair of values').join('; ') + '.';
  contextSource('13100750', 'disability survey; population source in Methods');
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
    const g = svg.append('g').attr('role', 'button').attr('tabindex', 0).attr('aria-label', description)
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
    if (!start || !end || u1?.value == null || u2?.value == null) return areaName(area) + ': unavailable';
    return areaName(area) + ': unemployment ' + percent(u1.value) + '% → ' + percent(u2.value) +
      '%; OW cases ' + d3.format('+,')(end.cases - start.cases);
  });
  $('context-finding').textContent = (pandemic ? 'June 2019 → June 2020. ' : '') + findings.join('. ') + '.';
}
// Rscript analysis/site.R: school crosswalk. Keep original IDs and suppression intact.
function renderSchools() {
  const all = state.allSchools;
  const matches = schoolRows();
  const rows = matches.filter(d => all || chosenAreas().some(area => schoolInArea(d, area)));
  rows.sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const openSchools = new Set([...$('school-rows').querySelectorAll('details[open]')].map(el => el.dataset.school));
  $('school-rows').replaceChildren();
  const filters = [state.code === 'all' ? 'All four codes' : state.code,
    state.stage === 'all' ? 'both stages' : state.stage, state.year.replace('-', '–')].join(' · ');
  $('school-summary').textContent = (rows.length ? schoolLabel(rows) + ' · ' + rows.length + ' source entries' :
    'No matching schools listed in this year’s file') + ' · ' +
    (all ? 'all areas' : chosenAreas().map(areaName).join(' and ')) + ' · ' + filters;
  if (!all && chosenAreas().includes('505') && state.year > '2018-2019') {
    $('school-summary').textContent += '. Centre Jules-Léger is not listed in this year’s file; this is not evidence of no provision.';
  }
  // Rscript analysis/site.R: group by the institution crosswalk; retain every source row.
  const institutions = [...d3.group(rows, d => guide.schools[d.id])]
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
    location.textContent = [...new Set(entries.map(schoolLocation))].join('; ') +
      ' · ' + entries.length + (entries.length === 1 ? ' source entry' : ' source entries');
    summary.append(title, location);
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    const table = document.createElement('table');
    const caption = document.createElement('caption');
    caption.textContent = name + ' · source entries · ' + state.year.replace('-', '–');
    table.innerHTML = '<thead><tr><th scope="col">Source entry</th><th scope="col">Code</th>' +
      '<th scope="col">Stage</th><th scope="col">Enrolment</th></tr></thead>';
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
      for (const value of [row.code, row.stage, enrolmentLabel(row.enrolment)]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      body.append(tr);
    }
    table.append(body);
    wrap.append(table);
    school.append(summary, wrap);
    $('school-rows').append(school);
  }
  if (!rows.length) {
    const box = document.createElement('div');
    box.className = 'empty';
    const message = document.createElement('p');
    const scope = all ? 'any area' : chosenAreas().map(areaName).join(' or ');
    message.textContent = !all && chosenAreas().includes('505') && state.year > '2018-2019' ?
      'Centre Jules-Léger is not listed in this year’s file. This does not establish an absence of provision.' :
      'No matching schools are listed in ' + scope + '.';
    if (matches.length) {
      const cities = [...new Set(matches.map(d => d.city))].sort();
      const where = cities.length <= 4 ? new Intl.ListFormat('en-GB').format(cities) : 'other places';
      message.textContent += ' Matching schools are listed in ' + where + '.';
    } else message.textContent += ' Try another code or stage for ' + state.year.replace('-', '–') + '.';
    const actions = document.createElement('div');
    actions.className = 'empty-actions';
    if (matches.length && !all) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Show ' + (schoolCount(matches) === 1 ? 'the matching school' : 'all ' + schoolCount(matches) + ' matching schools');
      button.addEventListener('click', () => { state.allSchools = true; render(); $('all-schools').focus({preventScroll: true}); });
      actions.append(button);
    }
    if (state.code !== 'all' || state.stage !== 'all') {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Clear school filters';
      button.addEventListener('click', () => {
        state.code = 'all'; state.stage = 'all'; render();
        $('all-schools').focus({preventScroll: true});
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
  $('final-finding').textContent = pairs.length ? populationFinding() :
    'Compare the selected counts and shares. Matching June dates are needed to check population growth.';
  if (!state.compare || state.area === 'outside') {
    $('next-request').textContent = 'Choose two covered areas before preparing a comparison.';
    return;
  }
  const subjects = {family: 'entries, closures and family-type changes', age: 'entries, closures and a finer applicant-age breakdown',
    size: 'entries, closures and changes in family size', duration: 'entries, closures and movement between duration bands'};
  $('next-request').textContent = 'Ask both areas for ' + subjects[state.breakdown] + ' over the same period.';
}
function render() {
  const focused = document.activeElement;
  const groupKey = focused.dataset?.group;
  const cardArea = focused.closest('.profile-card')?.dataset.area;
  const focusLabel = focused.getAttribute('aria-label');
  const focusHost = focused.closest('#map, #comparison, #profile-grid, #change-grid, #rank-bridge, #context-chart')?.id;
  syncControls();
  const status = $('selection-status');
  status.replaceChildren();
  status.append(state.programme + ' · ');
  chosenAreas().forEach((area, i) => {
    const span = document.createElement('span'); span.className = 'selected-place';
    const swatch = document.createElement('i'); swatch.style.borderColor = areaColour(area);
    if (i) swatch.style.borderTopStyle = 'dashed';
    swatch.setAttribute('aria-hidden', 'true'); span.append(swatch, areaName(area));
    status.append(span, ' · ');
  });
  status.append(month(dateOf(state.baseline)) + ' → ' + month(dateOf(state.date)) + ' · ' + groupName());
  const visible = id => $(id).getClientRects().length > 0;
  if (visible('explore')) { renderMap(); renderComparison(); renderSchools(); }
  if (visible('profiles')) renderProfiles();
  if (visible('history-section')) {
    $('history-scope').textContent = groupName() + ' · ' + state.programme + ' · ' + month(dateOf(state.baseline)) + ' → ' + month(dateOf(state.date));
    if (state.changeView === 'history') {
      renderHistory();
      if ($('history-options').open) renderChanges();
    } else renderRanks();
  }
  if (visible('context')) renderContext();
  renderNext();
  if (ready) syncURL();
  if (!document.contains(focused) && focusHost) {
    const replacement = [...$(focusHost).querySelectorAll('[tabindex], button')].find(el =>
      groupKey ? el.dataset.group === groupKey && el.closest('.profile-card')?.dataset.area === cardArea :
        focusLabel && el.getAttribute('aria-label') === focusLabel);
    replacement?.focus({preventScroll: true});
  }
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
