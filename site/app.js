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
const palette = ['#2166ac', '#85a9bf', '#b68e69', '#555d60'];
const names = new Map(data.cases.map(d => [d.area, d.name]));
const areas = [...names].sort((a, b) => a[1].localeCompare(b[1]));
const dates = [...new Set(data.cases.map(d => d.date))].sort();
const defaults = {year: '2024-2025', programme: 'ODSP', date: '2025-03-31', baseline: '2015-03-31',
  area: '555', compare: '543', code: 'all', stage: 'all', full: false,
  measure: 'cases', breakdown: 'family', group: 'all', historyScale: 'level',
  populationYear: 2025, contextView: 'income', contextYear: 2023};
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
  tooltip.style.left = Math.max(8, Math.min(innerWidth - 280, (event.clientX || r.x) + 12)) + 'px';
  tooltip.style.top = Math.max(8, Math.min(innerHeight - 105, (event.clientY || r.y) + 14)) + 'px';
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
  const width = Math.max(minWidth, host.clientWidth);
  const svg = d3.select(host).append('svg').attr('viewBox', '0 0 ' + width + ' ' + height)
    .attr('class', 'chart').attr('role', 'group').attr('aria-label', title);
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
function syncControls() {
  if (state.group === 'all') state.measure = 'cases';
  for (const key of ['year', 'programme', 'date', 'area', 'compare', 'code', 'stage', 'measure', 'breakdown']) $(key).value = state[key];
  optionList('case-group', [['all', 'All cases'], ...categories()]);
  $('case-group').value = state.group;
  $('measure').querySelector('[value="share"]').disabled = state.group === 'all';
  optionList('baseline', dates.filter(d => d <= state.date).map(d => [d, month(dateOf(d))]));
  $('baseline').value = state.baseline;
  $('quarter').value = dates.indexOf(state.date);
  $('quarter').max = dates.length - 1;
  $('quarter').setAttribute('aria-valuetext', month(dateOf(state.date)));
  $('history-scale').value = state.historyScale;
  $('population-year').value = state.populationYear;
  $('context-view').value = state.contextView;
  if (state.contextView !== 'employment') {
    const rows = state.contextView === 'income' ? context.income : context.disability;
    const years = [...new Set(rows.map(d => d.year))].filter(year => state.contextView !== 'income' ||
      dates.filter(date => date.startsWith(String(year))).length === 4).sort((a, b) => b - a);
    if (!years.includes(state.contextYear)) state.contextYear = years[0];
    optionList('context-year', years.map(y => [y, y]));
    $('context-year').value = state.contextYear;
  }
  $('context-year-label').hidden = state.contextView === 'employment';
}
optionList('year', data.years.slice().reverse().map(y => [y, y.replace('-', '–')]));
optionList('date', dates.slice().reverse().map(d => [d, month(dateOf(d))]));
optionList('area', [...areas, ['outside', 'Belleville · outside assistance coverage']]);
optionList('compare', [['', 'No comparison'], ...areas]);
optionList('population-year', [...new Set(context.rates.map(d => d.year))].sort((a, b) => b - a).map(y => [y, y]));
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
$('case-group').addEventListener('change', event => { state.group = event.target.value; render(); });
$('quarter').addEventListener('input', event => setDate(dates[+event.target.value]));
$('baseline').addEventListener('change', event => {
  state.baseline = event.target.value;
  renderHistory();
  renderChanges();
  if (state.contextView === 'employment') renderContext();
});
$('history-scale').addEventListener('change', event => { state.historyScale = event.target.value; renderHistory(); });
$('population-year').addEventListener('change', event => { state.populationYear = +event.target.value; renderRanks(); });
$('context-view').addEventListener('change', event => { state.contextView = event.target.value; syncControls(); renderContext(); });
$('context-year').addEventListener('change', event => { state.contextYear = +event.target.value; renderContext(); });
$('all-schools').addEventListener('change', renderSchools);
$('clear-group').addEventListener('click', () => { state.group = 'all'; render(); });
$('reset').addEventListener('click', () => { Object.assign(state, defaults); mapView = null; $('all-schools').checked = false; render(); });
$('extent').addEventListener('click', () => { state.full = !state.full; mapView = null; renderMap(); });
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
  const locations = [...d3.group(rows.filter(d => d.lon !== null && d.lat !== null), d => d.location)]
    .map(([, records]) => ({...records[0], records}));
  const dots = svg.append('g').selectAll('.location').data(locations).join('g').attr('class', 'location')
    .attr('role', 'button').attr('tabindex', 0)
    .attr('aria-label', d => `${d.city}: ${d.records.length} school entries. ${d.status}.`)
    .on('click', (event, d) => choose(d.area || 'outside'))
    .on('keydown', (event, d) => keyboardClick(event, () => choose(d.area || 'outside')))
    .on('pointermove', (event, d) => { if (!host.classList.contains('dragging')) showTip(event, `${d.city}: ${d.records.length} entries at these coordinates. ${d.status}.`); })
    .on('focus', (event, d) => showTip(event, `${d.city}: ${d.records.length} entries. ${d.status}.`))
    .on('pointerleave', hideTip).on('blur', hideTip);
  dots.append('circle').attr('r', 12).attr('fill', 'transparent');
  dots.append('circle').attr('class', d => 'school-dot' + (d.area ? '' : ' outside')).attr('r', 5);
  const cities = [...d3.group(locations, d => d.city)].map(([city, places]) => ({city, places, ...places[0]}))
    .sort((a, b) => point(a)[1] - point(b)[1]);
  const offsets = {London: [-25, 28], Brantford: [-55, -8], Milton: [18, -32], Belleville: [12, -18]};
  const cityLabels = svg.append('g').attr('class', 'city-labels').selectAll('g').data(cities).join('g');
  cityLabels.append('line').attr('stroke', '#777').attr('stroke-width', .5);
  cityLabels.append('text').text(d => d.city + (d.places.length > 1 ? ` · ${d.places.length} locations` : ''));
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
  $('extent').textContent = state.full ? 'Southern Ontario' : 'All Ontario';
  const outside = rows.filter(d => d.status === 'Outside assistance coverage').length;
  const missing = rows.filter(d => d.location === null).length;
  $('coverage').textContent = `${rows.length} matching school ${rows.length === 1 ? 'entry' : 'entries'} · ${locations.length} reported ${locations.length === 1 ? 'location' : 'locations'} · ${outside} outside assistance coverage` +
    (missing ? ` · ${missing} without coordinates` : '') + '. 2021 reference boundaries.';
}

function renderComparison() {
  const rows = casesNow().sort((a, b) => valueOf(b) - valueOf(a));
  const max = state.measure === 'share' ? 100 : d3.max(rows, valueOf);
  $('comparison').replaceChildren();
  for (const row of rows) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'area-row' + (row.area === state.area ? ' active' : row.area === state.compare ? ' compared' : '');
    button.setAttribute('aria-pressed', row.area === state.area);
    button.setAttribute('aria-label', areaName(row.area) + ', ' + groupName() + ', ' + valueLabel(valueOf(row)));
    button.addEventListener('click', () => choose(row.area));
    button.innerHTML = '<span class="area-name"></span><span class="area-cell"><span class="area-track"><span class="area-bar"></span></span><span class="area-value"></span></span>';
    button.querySelector('.area-name').textContent = row.name;
    button.querySelector('.area-bar').style.width = (max ? 100 * valueOf(row) / max : 0) + '%';
    button.querySelector('.area-value').textContent = valueLabel(valueOf(row));
    $('comparison').append(button);
  }
  $('measure-heading').textContent = state.measure === 'cases' ? 'Cases · from zero' : 'Share · 0–100%';
  $('comparison-note').textContent = groupName() + ' · ' + month(dateOf(state.date)) +
    (state.measure === 'cases' ? (state.group === 'all' ? '. Choose a category to compare shares.' : '. Switch to shares to compare composition.') : '. Percentage of all cases in the same area, programme and quarter.');
}
function renderProfiles() {
  $('profile-grid').replaceChildren();
  $('group-key').replaceChildren();
  const cats = categories();
  const rows = casesNow();
  for (const area of chosenAreas()) {
    const row = rows.find(d => d.area === area);
    const card = document.createElement('article');
    card.className = 'profile-card' + (area === state.area ? '' : ' reference');
    const header = document.createElement('header');
    const title = document.createElement('h3');
    title.textContent = areaName(area);
    const count = document.createElement('p');
    count.textContent = row ? number(row.cases) + ' total cases' : 'Assistance unavailable';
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
        b.style.setProperty('--group-colour', palette[i]);
        b.setAttribute('aria-pressed', state.group === key);
        b.innerHTML = '<strong>' + percent(shares[i]) + '%</strong><span></span>';
        b.querySelector('span').textContent = label;
        b.addEventListener('click', () => selectGroup(key));
        values.append(b);
      });
      body.append(waffle, values);
      card.append(body);
    }
    $('profile-grid').append(card);
  }
  cats.forEach(([key, label], i) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.setProperty('--group-colour', palette[i]);
    b.setAttribute('aria-pressed', state.group === key);
    b.addEventListener('click', () => selectGroup(key));
    $('group-key').append(b);
  });
  const a = rows.find(d => d.area === state.area);
  const b = rows.find(d => d.area === state.compare);
  if (a && b) {
    const gaps = cats.map(([key, label]) => ({label, gap: 100 * (a[key] / a.cases - b[key] / b.cases)}));
    const largest = gaps.sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap))[0];
    $('profile-finding').textContent = largest.label + ' has the largest share difference, ' +
      percent(Math.abs(largest.gap)) + ' percentage points ' + (largest.gap >= 0 ? 'higher' : 'lower') +
      ' in ' + areaName() + ' than in ' + areaName(state.compare) + '.';
  } else {
    $('profile-finding').textContent = a ? 'Choose a second area to compare the composition of its caseload.' : 'School locations remain available for this area. Assistance composition is unavailable.';
  }
}
function renderHistory() {
  const rows = data.cases.filter(d => chosenAreas().includes(d.area) && d.programme === state.programme);
  if (!rows.length) { empty('history', 'No assistance history for the selected area.'); $('history-readout').textContent = ''; return; }
  const {svg, width, height} = chart('history', 320, 'Caseload history for the selected areas');
  const x = d3.scaleUtc().domain(d3.extent(data.cases, d => dateOf(d.date))).range([55, width - 20]);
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
  const selected = chosenAreas().map(area => rows.find(d => d.date === state.date && d.area === area)).filter(Boolean);
  $('history-readout').textContent = month(dateOf(state.date)) + ' · ' + groupName() + ' · ' +
    selected.map(d => areaName(d.area) + ' ' + (state.historyScale === 'index' ?
      (historyValue(d) === null ? 'index unavailable (zero at the earlier quarter)' : percent(historyValue(d)) + ' index') : valueLabel(valueOf(d)))).join(' · ') +
    '. Blue solid line = selected area. Rust dashed line = comparison. Earlier quarter: ' + month(dateOf(state.baseline)) + '.';
  svg.on('click', event => {
    const date = x.invert(d3.pointer(event)[0]);
    setDate(dates[d3.bisector(d => dateOf(d)).center(dates, date)]);
  });
}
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
        .attr('width', Math.abs(x(change) - x(0))).attr('height', 10).attr('fill', palette[i]);
      g.append('text').attr('x', width - 2).attr('y', y(key) + 4).attr('text-anchor', 'end')
        .style('font-size', '12px').text(d3.format('+,')(change));
    });
    svg.append('text').attr('x', 0).attr('y', 208).text('Total change ' + d3.format('+,')(pair.end.cases - pair.start.cases) + ' cases');
  }
}
function renderRanks() {
  const rows = context.rates.filter(d => d.programme === state.programme && d.year === state.populationYear);
  if (!rows.length) { empty('rank-bridge', 'No population comparison for this year.'); return; }
  const {svg, width} = chart('rank-bridge', 610, 'Area rankings by total cases and approximate cases per 1,000 residents', 900);
  const x1 = width * .37, x2 = width * .64;
  const y = d3.scaleLinear().domain([1, 15]).range([65, 555]);
  svg.append('text').attr('x', x1).attr('y', 20).attr('text-anchor', 'end').text('Total cases');
  svg.append('text').attr('x', x2).attr('y', 20).text('Cases per 1,000 residents');
  svg.append('text').attr('x', x1).attr('y', 40).attr('text-anchor', 'end').style('fill', '#62645e').text('All case categories · highest first');
  const sorted = rows.slice().sort((a, b) => Number(chosenAreas().includes(a.area)) - Number(chosenAreas().includes(b.area)));
  for (const row of sorted) {
    const active = chosenAreas().includes(row.area);
    const line = svg.append('path').attr('class', 'rank-link')
      .attr('d', 'M' + x1 + ',' + y(row.count_rank) + ' C' + (width / 2) + ',' + y(row.count_rank) + ' ' + (width / 2) + ',' + y(row.rate_rank) + ' ' + x2 + ',' + y(row.rate_rank))
      .attr('stroke', areaColour(row.area)).attr('stroke-opacity', active ? 1 : .45)
      .attr('stroke-width', active ? 3 : 1.5).attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', row.area + ' ' + areaName(row.area) + ', total ' + number(row.cases) + ', per 1,000 ' + percent(row.rate))
      .on('click', () => choose(row.area)).on('keydown', event => keyboardClick(event, () => choose(row.area)));
    line.append('title').text(areaName(row.area) + ' · ' + number(row.cases) + ' cases · population ' + number(row.population) + ' · ' + percent(row.rate) + ' per 1,000');
    for (const [x, key, anchor, label] of [
      [x1 - 12, 'count_rank', 'end', shortName(row.area) + '  ' + number(row.cases)],
      [x2 + 12, 'rate_rank', 'start', percent(row.rate) + '  ' + shortName(row.area)]
    ]) {
      const tied = rows.filter(d => d[key] === row[key]).sort((a, b) => areaName(a.area).localeCompare(areaName(b.area)));
      const offset = (tied.findIndex(d => d.area === row.area) - (tied.length - 1) / 2) * 17;
      if (offset) svg.append('line').attr('x1', x).attr('y1', y(row[key]) + offset)
        .attr('x2', anchor === 'end' ? x1 : x2).attr('y2', y(row[key])).attr('stroke', '#999');
      svg.append('text').attr('class', 'rank-label').attr('x', x).attr('y', y(row[key]) + offset + 4).attr('text-anchor', anchor)
        .style('fill', active ? areaColour(row.area) : '#62645e').style('font-size', '12px')
        .style('font-weight', active ? 'bold' : 'normal').text(label)
        .on('click', () => choose(row.area));
    }
  }
  const selected = rows.find(d => d.area === state.area);
  const rankText = key => {
    const tied = rows.filter(d => d[key] === selected[key]).length;
    return tied > 1 ? 'joint ' + (selected[key] - (tied - 1) / 2) : selected[key];
  };
  $('rank-finding').textContent = selected ? areaName() + ' ranks ' + rankText('count_rank') +
    ' by total ' + state.programme + ' cases and ' + rankText('rate_rank') + ' using the exploratory population comparison in June ' + state.populationYear + '.' :
    'Belleville has no assistance total in these files. Select a covered area to compare its rankings.';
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
  if (state.contextView === 'income') renderIncome();
  if (state.contextView === 'disability') renderDisability();
  if (state.contextView === 'employment') renderEmployment();
}
function renderIncome() {
  const key = state.group === 'all' ? 'ftsp' : state.group;
  const label = state.group === 'all' ? 'Single-parent cases' : groupName();
  const year = state.contextYear;
  const annual = data.cases.filter(d => d.programme === state.programme && d.date.startsWith(String(year)));
  const shares = new Map([...d3.group(annual, d => d.area)].filter(([, rows]) => rows.length === 4)
    .map(([area, rows]) => [area, 100 * d3.sum(rows, d => d[key]) / d3.sum(rows, d => d.cases)]));
  const rows = context.income.filter(d => d.year === year && d.low_income !== null && shares.has(d.area))
    .map(d => ({...d, share: shares.get(d.area)}));
  $('context-explanation').textContent = label + ' as a share of the average quarterly ' + state.programme +
    ' caseload in ' + year + ', alongside the low-income percentage of tax filers and dependants in the same year. Area definitions can differ between sources.';
  contextSource('11100018', 'low income');
  if (!rows.length) { empty('context-chart', 'This year falls outside the assistance series. Choose 2003 or later.'); $('context-finding').textContent = ''; return; }
  const {svg, width, height} = chart('context-chart', 420, 'Low income and caseload composition in ' + year);
  const x = d3.scaleLinear().domain([0, Math.ceil(d3.max(rows, d => d.low_income) / 5) * 5]).range([62, width - 24]);
  const y = d3.scaleLinear().domain([0, Math.min(100, Math.ceil(d3.max(rows, d => d.share) / 10) * 10)]).range([height - 55, 55]);
  svg.append('g').attr('transform', 'translate(0,' + (height - 55) + ')').call(d3.axisBottom(x).ticks(5).tickFormat(d => d + '%'));
  svg.append('g').attr('transform', 'translate(62,0)').call(d3.axisLeft(y).ticks(4).tickFormat(d => d + '%').tickSize(-(width - 86)));
  svg.append('text').attr('x', 62).attr('y', 18).text(width < 550 ? 'Selected category (% of cases)' : label + ' (% of cases)');
  svg.append('text').attr('x', width / 2).attr('y', height - 10).attr('text-anchor', 'middle').text(width < 550 ? 'In low income (%)' : 'Tax filers and dependants in low income (%)');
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
    '% in low income, ' + percent(d.share) + '% ' + label.toLowerCase()).join('. ') +
    (selected.length ? '. ' : 'No matching income and assistance values for the selected places. ') +
    'Select a point to follow its area through the page.';
}
function renderDisability() {
  const year = state.contextYear;
  const rows = context.disability.filter(d => d.year === year && d.value !== null).sort((a, b) => b.value - a.value);
  $('context-explanation').textContent = year + ' survey estimates for people aged 15 and over in private dwellings. Lines show published 95% confidence intervals. An asterisk marks an estimate to use with caution. Ottawa is unavailable here because the published estimate includes Quebec.';
  contextSource('13100750', 'disability');
  const {svg, width} = chart('context-chart', 490, 'Disability estimates with 95% confidence intervals in ' + year);
  const left = width < 550 ? 150 : 240;
  const x = d3.scaleLinear().domain([0, 60]).range([left, width - 30]);
  const y = d3.scalePoint().domain(rows.map(d => d.area)).range([22, 440]);
  svg.append('g').attr('transform', 'translate(0,462)').call(d3.axisBottom(x).ticks(4).tickFormat(d => d + '%'));
  for (const row of rows) {
    const active = chosenAreas().includes(row.area);
    const colour = active ? areaColour(row.area) : '#969c9e';
    const g = svg.append('g').attr('role', 'button').attr('tabindex', 0)
      .attr('aria-label', areaName(row.area) + ' ' + row.value + '%, 95% interval ' + row.lower + ' to ' + row.upper + (row.flag === 'E' ? ', use with caution' : ''))
      .on('click', () => choose(row.area)).on('keydown', event => keyboardClick(event, () => choose(row.area)));
    let name = areaName(row.area);
    if (width < 550) name = name.replace('Kitchener-Cambridge-Waterloo', 'Kitchener–Cambridge–Waterloo').replace('St. Catharines-Niagara', 'St. Catharines–Niagara');
    const nameText = g.append('text').attr('x', left - 10).attr('y', y(row.area) + 4).attr('text-anchor', 'end')
      .style('font-size', '12px').style('fill', active ? colour : '#62645e');
    if (width < 550 && row.area === '541') {
      nameText.append('tspan').attr('x', left - 10).attr('dy', -6).text('Kitchener–Cambridge–');
      nameText.append('tspan').attr('x', left - 10).attr('dy', 13).text('Waterloo' + (row.flag === 'E' ? '*' : ''));
    } else nameText.text(name + (row.flag === 'E' ? '*' : ''));
    g.append('line').attr('x1', x(row.lower)).attr('x2', x(row.upper)).attr('y1', y(row.area)).attr('y2', y(row.area))
      .attr('stroke', colour).attr('stroke-width', active ? 4 : 2);
    g.append('circle').attr('cx', x(row.value)).attr('cy', y(row.area)).attr('r', active ? 5 : 3).attr('fill', colour);
    g.append('title').text(areaName(row.area) + ' ' + row.value + '% (' + row.lower + '–' + row.upper + '%)' + (row.flag === 'E' ? ', use with caution' : ''));
  }
  $('context-finding').textContent = chosenAreas().map(area => {
    const row = rows.find(d => d.area === area);
    return row ? areaName(area) + ' ' + percent(row.value) + '% (95% interval ' + percent(row.lower) + '–' + percent(row.upper) + '%)' : areaName(area) + ' has no comparable Ontario-only estimate';
  }).join('. ') + '. Survey disability estimates provide area context for the selected school locations.';
}
function renderEmployment() {
  contextSource('14100459', 'unemployment');
  const programmeRows = data.cases.filter(d => d.programme === 'OW' && chosenAreas().includes(d.area) && d.date >= '2011-01-01');
  const labourRows = context.employment.filter(d => chosenAreas().includes(d.area) &&
    d.month >= '2011-01' && d.month <= dates[dates.length - 1].slice(0, 7));
  $('context-explanation').textContent = 'Ontario Works case counts above, unemployment rates below, on the same dates. Unemployment rates describe the labour force and use seasonally adjusted three-month moving averages. This view always shows Ontario Works. Reference lines follow the quarters chosen in the Change section.';
  if (!programmeRows.length || !labourRows.length) {
    empty('context-chart', 'No matching labour-market and Ontario Works series for this area.');
    $('context-finding').textContent = '';
    return;
  }
  const {svg, width} = chart('context-chart', 490, 'Ontario Works and unemployment histories');
  const x = d3.scaleUtc().domain([dateOf('2011-01-01'), dateOf(dates[dates.length - 1])]).range([55, width - 20]);
  const panels = [
    {rows: programmeRows, value: d => d.cases, date: d => dateOf(d.date), top: 30, bottom: 210, title: 'Ontario Works cases'},
    {rows: labourRows, value: d => d.value, date: d => new Date(Date.UTC(+d.month.slice(0, 4), +d.month.slice(5), 0)), top: 280, bottom: 450, title: 'Unemployment rate (%)'}
  ];
  for (const panel of panels) {
    const y = d3.scaleLinear().domain([0, d3.max(panel.rows, panel.value) * 1.1]).nice().range([panel.bottom, panel.top]);
    svg.append('text').attr('x', 55).attr('y', panel.top - 12).text(panel.title);
    svg.append('g').attr('transform', 'translate(55,0)').call(d3.axisLeft(y).ticks(3).tickFormat(d3.format('~s')).tickSize(-(width - 75)));
    svg.append('g').attr('transform', 'translate(0,' + panel.bottom + ')').call(d3.axisBottom(x).ticks(width < 550 ? 3 : 6));
    for (const [area, rows] of d3.group(panel.rows, d => d.area)) {
      svg.append('path').datum(rows).attr('class', 'trace').attr('stroke', areaColour(area))
        .attr('stroke-dasharray', area === state.area ? null : '6 3')
        .attr('d', d3.line().defined(d => panel.value(d) !== null).x(d => x(panel.date(d))).y(d => y(panel.value(d))));
    }
    for (const [date, dash] of [[state.baseline, '3 4'], [state.date, null]]) {
      if (date >= '2011-01-01') svg.append('line').attr('x1', x(dateOf(date))).attr('x2', x(dateOf(date)))
        .attr('y1', panel.top).attr('y2', panel.bottom).attr('stroke', '#666').attr('stroke-dasharray', dash);
    }
  }
  $('context-finding').textContent = month(dateOf(state.date)) + ' · ' + chosenAreas().map(area => {
    const row = context.employment.find(d => d.area === area && d.month === state.date.slice(0, 7));
    const ow = programmeRows.find(d => d.area === area && d.date === state.date);
    const earlier = context.employment.find(d => d.area === area && d.month === state.baseline.slice(0, 7));
    const earlierOW = programmeRows.find(d => d.area === area && d.date === state.baseline);
    const changes = row && earlier && ow && earlierOW && row.value !== null && earlier.value !== null ?
      '. Since ' + month(dateOf(state.baseline)) + ': ' + d3.format('+.1f')(row.value - earlier.value) +
      ' percentage points, ' + d3.format('+,')(ow.cases - earlierOW.cases) + ' OW cases' : '';
    return areaName(area) + ' ' + (row && row.value !== null ? percent(row.value) + '% unemployed' + (row.flag ? ' (' + row.flag + ')' : '') : 'unemployment unavailable') +
      (ow ? ', ' + number(ow.cases) + ' OW cases' : '') +
      (row && row.se !== null ? ' (rate standard error ' + percent(row.se) + ' percentage points)' : '') + changes;
  }).join('. ') + '.';
}
function renderSchools() {
  const all = $('all-schools').checked;
  const matches = schoolRows();
  const rows = matches.filter(d => all || chosenAreas().some(area => area === 'outside' ?
    d.status === 'Outside assistance coverage' : d.area === area));
  rows.sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  $('school-rows').replaceChildren();
  $('school-rows').closest('table').classList.toggle('no-results', !rows.length);
  const filters = [state.code === 'all' ? 'All four codes' : state.code,
    state.stage === 'all' ? 'both stages' : state.stage, state.year.replace('-', '–')].join(' · ');
  $('school-summary').textContent = rows.length + ' school ' + (rows.length === 1 ? 'entry' : 'entries') + ' · ' +
    (all ? 'all areas' : chosenAreas().map(areaName).join(' and ')) + ' · ' + filters;
  for (const row of rows) {
    const tr = document.createElement('tr');
    const title = document.createElement('td');
    title.textContent = row.name;
    const note = document.createElement('span');
    note.className = 'record-note';
    note.textContent = 'School ' + row.id;
    title.append(note);
    tr.append(title);
    const enrolment = row.enrolment !== null && /^\d+$/.test(row.enrolment) ? number(+row.enrolment) : 'Unavailable';
    for (const value of [row.code, row.stage, row.city, enrolment]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    const location = document.createElement('span');
    location.className = 'record-note';
    location.textContent = row.status === 'Matched' ? names.get(row.area) : row.status;
    tr.children[3].append(location);
    $('school-rows').append(tr);
  }
  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'empty';
    const message = document.createElement('p');
    const scope = all ? 'any area' : chosenAreas().map(areaName).join(' or ');
    message.textContent = 'No school entries match these filters in ' + scope + '.';
    if (matches.length) {
      const cities = [...new Set(matches.map(d => d.city))].sort();
      const where = cities.length <= 4 ? new Intl.ListFormat('en-GB').format(cities) : 'other places';
      message.textContent += ' The ' + (matches.length === 1 ? 'matching entry is' : matches.length + ' matching entries are') + ' listed in ' + where + '.';
    } else message.textContent += ' Try another code or stage for ' + state.year.replace('-', '–') + '.';
    const actions = document.createElement('div');
    actions.className = 'empty-actions';
    if (matches.length && !all) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Show ' + (matches.length === 1 ? 'the matching school' : 'all ' + matches.length + ' matches');
      button.addEventListener('click', () => { $('all-schools').checked = true; renderSchools(); $('all-schools').focus({preventScroll: true}); });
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
    td.append(message, actions);
    tr.append(td);
    $('school-rows').append(tr);
  }
}
function render() {
  const focused = document.activeElement;
  const parentId = focused.closest('[id]')?.id;
  const focusLabel = focused.getAttribute('aria-label');
  const buttonText = focused.tagName === 'BUTTON' ? focused.textContent : null;
  const focusHost = focused.closest('#map, #comparison, #profile-grid, #group-key, #change-grid, #rank-bridge, #context-chart')?.id;
  syncControls();
  $('selection-status').textContent = (state.programme === 'OW' ? 'Ontario Works' : 'Ontario Disability Support Program') +
    ' · ' + month(dateOf(state.date)) + ' · ' + groupName() + ' · ' + areaName() +
    (state.compare ? ' (blue) and ' + areaName(state.compare) + ' (rust)' : '');
  renderMap();
  renderComparison();
  renderProfiles();
  renderHistory();
  renderChanges();
  renderRanks();
  renderContext();
  renderSchools();
  if (!document.contains(focused) && focusHost) {
    const replacement = [...$(focusHost).querySelectorAll('[tabindex], button')]
      .find(el => focusLabel ? el.getAttribute('aria-label') === focusLabel : el.textContent === buttonText);
    replacement?.focus({preventScroll: true});
  } else if (parentId && focused.tagName === 'SELECT') $(parentId)?.focus({preventScroll: true});
}
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(render, 150);
});
render();
