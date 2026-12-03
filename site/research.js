// Rscript analysis/research.R: cached profiles, compare_areas(), funding() and household_rules().
const study = window.RESEARCH;
const studyRows = (fields, rows) => rows.map(row =>
  Object.fromEntries(fields.map((field, i) => [field, row[i]])));
const studyProfiles = studyRows(study.profile_fields, study.profiles);
const studyIndex = new Map(studyProfiles.map(d => [[d.area, d.programme, d.date, d.key].join('|'), d]));
const studyChanges = studyRows(study.change_fields, study.changes);
const studyWindows = studyRows(['id', 'label', 'earlier', 'later'], study.windows);
const studyCorrelations = studyRows(['context', 'programme', 'key', 'year', 'measure', 'n', 'r'], study.correlations);
const studyFinance = Object.fromEntries(['rows', 'execution', 'caseloads', 'decomposition'].map(key =>
  [key, studyRows(study.finance[key + '_fields'], study.finance[key])]));
const studyCash = x => (x < 0 ? '−' : '') + '$' + d3.format(',')(Math.round(Math.abs(x)));
const studyValid = x => x !== null && Number.isFinite(x);
function studyTextColour(fill) {
  const colour = d3.rgb(fill);
  const [r, g, b] = [colour.r, colour.g, colour.b].map(x => {
    x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b < .179 ? 'white' : '#000';
}

function studyProfile(area, date, key = state.group) {
  return studyIndex.get([area, state.programme, date, key].join('|'));
}
// R: compare_areas() accepts any two quarters. Standard windows also have cached differences.
function studyComparison(area, key = state.group) {
  const window = studyWindows.find(d => d.earlier === state.baseline && d.later === state.date);
  if (window) return studyChanges.find(d => d.window === window.id && d.area === area &&
    d.programme === state.programme && d.key === key);
  const a = studyProfile(area, state.baseline, key), b = studyProfile(area, state.date, key);
  if (!a || !b) return null;
  return {area, start: a.count, end: b.count, delta: b.count - a.count,
    share_start: a.share, share_end: b.share, share_change: b.share - a.share,
    rate_start: a.rate, rate_end: b.rate,
    rate_growth: studyValid(a.rate) && studyValid(b.rate) ? changePercent(a.rate, b.rate) : null};
}

// L8c's matrix comparison: retain the two grids; reveal the wider distribution on demand.
// R: profiles provides each count/share, with the complete category partitions checked.
function renderComposition() {
  if (!$('composition-details').open) return;
  const cats = categories();
  const rows = [...names.keys()].sort((a, b) => areaName(a).localeCompare(areaName(b)));
  $('composition-scope').textContent = state.programme + ' · ' + month(dateOf(state.date)) +
    ' · share of each area’s cases (%)';
  const {svg, width} = chart('composition-matrix', 650, 'Case composition across all 15 areas', 840);
  const left = 235, cellWidth = (width - left - 15) / cats.length;
  const colour = d3.scaleSequential([0, 100], d3.interpolateGreens);
  for (const [i, [key, label]] of cats.entries()) {
    const x = left + i * cellWidth;
    const title = svg.append('text').attr('x', x + cellWidth / 2).attr('y', 30)
      .attr('text-anchor', 'middle');
    const words = label === 'Single, without children' ? ['Single, without', 'children'] :
      label === 'Couple, with or without children' ? ['Couple, with or', 'without children'] : [label];
    words.forEach((word, j) => title.append('tspan').attr('x', x + cellWidth / 2)
      .attr('dy', j ? 16 : 0).text(word));
  }
  for (const [r, area] of rows.entries()) {
    const y = 65 + r * 34;
    const label = svg.append('text').attr('x', 0).attr('y', y + 20)
      .style('fill', chosenAreas().includes(area) ? areaColour(area) : '#62645e')
      .style('font-weight', chosenAreas().includes(area) ? 'bold' : 'normal')
      .text(shortName(area)).attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', 'Select ' + areaName(area))
      .on('click', () => choose(area)).on('keydown', event => keyboardClick(event, () => choose(area)));
    label.append('title').text(areaName(area));
    for (const [i, [key, name]] of cats.entries()) {
      const row = studyProfile(area, state.date, key);
      const x = left + i * cellWidth;
      const description = areaName(area) + ' · ' + name + ': ' + percent(row.share) +
        '% · ' + number(row.count) + ' cases';
      const select = () => { state.group = key; choose(area); };
      const cell = svg.append('g').attr('role', 'button').attr('tabindex', 0)
        .attr('aria-label', description).attr('data-area', area).attr('data-group', key)
        .on('click', select).on('keydown', event => keyboardClick(event, select))
        .on('pointermove', event => showTip(event, description)).on('focus', event => showTip(event, description))
        .on('pointerleave', hideTip).on('blur', hideTip);
      cell.append('rect').attr('x', x).attr('y', y).attr('width', cellWidth - 4).attr('height', 30)
        .attr('fill', colour(row.share)).attr('stroke', chosenAreas().includes(area) ? areaColour(area) : 'none')
        .attr('stroke-width', state.group === key ? 2 : 1);
      cell.append('text').attr('x', x + (cellWidth - 4) / 2).attr('y', y + 20)
        .attr('text-anchor', 'middle').style('fill', studyTextColour(colour(row.share)))
        .style('font-weight', chosenAreas().includes(area) && state.group === key ? 'bold' : 'normal')
        .text(percent(row.share) + '%');
    }
  }
  // Print the fixed scale: changing programme or breakdown never rescales the colours.
  for (let i = 0; i < 100; i++) svg.append('rect').attr('x', left + i * 2)
    .attr('y', 602).attr('width', 2).attr('height', 10).attr('fill', colour(i));
  svg.append('text').attr('x', left).attr('y', 635).text('0%');
  svg.append('text').attr('x', left + 200).attr('y', 635).attr('text-anchor', 'end').text('100%');
}

// R: compare_areas() for each selected area; counts, shares and ratios retain their own units.
function renderStudyFinding() {
  const rows = chosenAreas().map(area => studyComparison(area)).filter(Boolean);
  // R: compare_areas(). Keep counts, shares and population ratios visibly separate.
  if (state.baseline === state.date) {
    $('change-insight').textContent = '';
    $('history-readout').textContent = 'Choose two different dates to compare change.';
    return;
  }
  signalSummary($('history-readout'), rows.map(row => {
    const metrics = [{label: 'Cases', value: d3.format('+,')(row.delta), delta: row.delta,
      detail: number(row.start) + ' → ' + number(row.end) + ' · ' +
        (row.start > 0 ? signed(100 * row.delta / row.start) + '%' : 'zero starting value')}];
    if (studyValid(row.rate_start) && studyValid(row.rate_end)) metrics.push({
      label: 'Cases per 1,000 residents',
      value: changeLabel(row.rate_end - row.rate_start, 2),
      delta: row.rate_end - row.rate_start,
      detail: d3.format('.2f')(row.rate_start) + ' → ' + d3.format('.2f')(row.rate_end)});
    if (state.group !== 'all') metrics.push({label: 'Share change (percentage points)',
      value: changeLabel(row.share_change), delta: row.share_change,
      detail: percent(row.share_start) + '% → ' + percent(row.share_end) + '%'});
    return {area: row.area, metrics};
  }));
  $('change-insight').textContent = '';
  if (state.baseline !== state.date) {
    const reversed = rows.filter(row => row.delta > 0 && studyValid(row.rate_growth) && row.rate_growth < 0);
    if (reversed.length) $('change-insight').textContent += ' Population grew faster than this case count in ' +
      reversed.map(row => areaName(row.area)).join(' and ') + '.';
    const smaller = rows.filter(row => state.group !== 'all' && row.delta < 0 && row.share_change > 0);
    if (smaller.length) $('change-insight').textContent += ' This category forms a larger share despite fewer cases in ' +
      smaller.map(row => areaName(row.area)).join(' and ') + '.';
  }
}

// R: profiles and compare_areas(); compare exact fractions before rounding the shares.
function renderStudyOverview() {
  const key = state.group !== 'all' ? state.group : state.breakdown === 'duration' ?
    categories().at(-1)[0] : state.breakdown === 'age' ? 'age55' : null;
  $('duration-overview').textContent = '';
  if (!key || state.baseline === state.date) return;
  let up = 0, down = 0;
  for (const area of names.keys()) {
    const a = studyProfile(area, state.baseline, key), b = studyProfile(area, state.date, key);
    const delta = b.count * a.total - a.count * b.total;
    up += delta > 0; down += delta < 0;
  }
  const label = categories().find(d => d[0] === key)[1];
  const change = up === 15 ? 'rose in all 15 areas' : down === 15 ? 'fell in all 15 areas' :
    'rose in ' + up + ' areas and fell in ' + down + (up + down < 15 ? '; elsewhere it was unchanged' : '');
  $('duration-overview').textContent = month(dateOf(state.baseline)) + ' → ' + month(dateOf(state.date)) +
    ' · ' + label + ': its share ' + change + '.';
}

// R: compare_areas() for every category. Show one descriptive change per other breakdown.
function renderOtherChanges() {
  if (!$('other-changes').open) return;
  const host = $('other-change-findings'); host.replaceChildren();
  if (state.baseline === state.date) { host.textContent = 'Choose two different dates.'; return; }
  for (const part of ['family', 'age', 'size', 'duration'].filter(d => d !== state.breakdown)) {
    const cats = groups[part === 'duration' ? state.programme : part];
    const candidates = cats.map(([key, label]) => {
      const rows = chosenAreas().map(area => studyComparison(area, key)).filter(Boolean);
      return {key, label, rows, size: d3.max(rows, d => Math.abs(d.share_change)) || 0};
    }).filter(d => d.rows.length).sort((a, b) => b.size - a.size);
    if (!candidates.length) continue;
    const chosen = candidates[0], section = document.createElement('article');
    const button = document.createElement('button'); button.type = 'button';
    button.className = 'text-button'; button.textContent = 'Follow ' + chosen.label.toLowerCase() + ' →';
    button.addEventListener('click', () => {
      state.breakdown = part; state.group = chosen.key; showStep(3);
    });
    const p = document.createElement('p'); p.className = 'small-note';
    p.textContent = chosen.rows.map(row => areaName(row.area) + ': ' +
      d3.format('+,')(row.delta) + ' cases; share ' + percent(row.share_start) + '% → ' +
      percent(row.share_end) + '%').join('. ') + '.';
    section.append(button, p); host.append(section);
  }
  if (!host.childNodes.length) host.textContent = 'No matching caseload series for this place.';
}

// R: funding() keeps all ten fiscal years. Current prices and quarterly average cases stay separate.
function renderSpendingHistory() {
  if (!$('spending-history-details').open) return;
  const rows = studyFinance.caseloads.filter(d => d.programme === state.programme);
  const {svg, width, height} = chart('spending-history', 340, 'Ten years of provincial financial-assistance expense', 650);
  const x = d3.scaleLinear().domain(d3.extent(rows, d => +d.year.slice(0, 4))).range([65, width - 115]);
  const y = d3.scaleLinear().domain([0, d3.max(rows, d => d.expense) * 1.12]).nice().range([height - 55, 35]);
  svg.append('g').attr('transform', 'translate(0,' + (height - 55) + ')').call(d3.axisBottom(x)
    .tickValues(rows.filter((d, i) => i % 2 === 0).map(d => +d.year.slice(0, 4)))
    .tickFormat(year => year + '–' + String(year + 1).slice(2)));
  svg.append('g').attr('transform', 'translate(65,0)').call(d3.axisLeft(y).ticks(4)
    .tickFormat(d => '$' + d3.format('.1f')(d / 1e9) + 'bn').tickSize(-(width - 180)));
  svg.append('text').attr('x', 65).attr('y', 18).text(state.programme + ' · nominal expense');
  svg.append('path').datum(rows).attr('class', 'trace').attr('stroke', '#555')
    .attr('d', d3.line().x(d => x(+d.year.slice(0, 4))).y(d => y(d.expense)));
  rows.forEach(row => svg.append('circle').attr('cx', x(+row.year.slice(0, 4))).attr('cy', y(row.expense))
    .attr('r', 4).attr('fill', '#555').append('title').text(row.year + ': ' + studyCash(row.expense)));
  const first = rows[0], last = rows.at(-1);
  svg.append('text').attr('x', x(+last.year.slice(0, 4)) + 10).attr('y', y(last.expense) + 4)
    .text('$' + d3.format('.2f')(last.expense / 1e9) + 'bn');
  svg.append('text').attr('x', width / 2).attr('y', height - 10).attr('text-anchor', 'middle').text('Fiscal year');
  $('spending-history-finding').textContent = first.year + ' → ' + last.year + ': nominal expense ' +
    signed(changePercent(first.expense, last.expense)) + '%; average cases ' +
    signed(changePercent(first.average_cases, last.average_cases)) + '%. Spending is not adjusted for inflation.';
}

// R: household_rules() verifies the same province-wide rules, not one school's outcomes.
function renderSupport() {
  const rules = study.household;
  const p = $('support-source'); p.replaceChildren();
  for (const [label, url] of [['Dependent-child rule', rules.child_source],
    ['Basic needs', rules.basic_source], ['Shelter', rules.shelter_source]]) {
    if (p.childNodes.length) p.append(' · ');
    const a = document.createElement('a'); a.textContent = label; a.href = url; p.append(a);
  }
  const children = +$('support-children').value, input = $('support-rent').value;
  const cost = +input, host = $('support-calculation'); host.replaceChildren();
  $('support-totals').replaceChildren();
  $('support-assumptions').textContent = 'One eligible parent, ' + children + (children === 1 ? ' child' : ' children') +
    ' under 18; ' + studyCash(cost) + ' allowable monthly shelter cost. July 2026 rules.';
  if (input.trim() === '' || !Number.isFinite(cost) || cost < 0) {
    $('support-assumptions').textContent = 'Enter a non-negative shelter cost to calculate the example.';
    return;
  }
  const values = [['Basic needs, including sole-parent supplement', rules.basic + rules.sole_parent],
    ['Shelter, capped for this family size', Math.min(cost, rules.shelter[String(children + 1)])]];
  values.push(['Calculated monthly support', d3.sum(values, d => d[1])]);
  for (const label of ['Before attendance', 'During qualifying attendance']) {
    const block = document.createElement('p'), value = document.createElement('strong');
    const name = document.createElement('span'); name.textContent = label;
    value.textContent = studyCash(values.at(-1)[1]); block.append(name, value); $('support-totals').append(block);
  }
  for (const [label, amount] of values) {
    const row = document.createElement('p'), name = document.createElement('span');
    const value = document.createElement('strong'); name.textContent = label; value.textContent = studyCash(amount);
    row.append(name, value); host.append(row);
  }
}

// R: funding() reconciles actual expenses into caseload volume and expenditure per average case.
// Aligned bars compare the dollar components directly; the expense totals stay separate.
function renderSpending() {
  const year = $('spending-year').value, programme = state.programme;
  const entry = studyFinance.execution.find(d => d.year === year && d.programme === programme);
  const split = studyFinance.decomposition.find(d => d.later === year && d.programme === programme);
  const before = studyFinance.caseloads.find(d => d.year === split.earlier && d.programme === programme);
  const after = studyFinance.caseloads.find(d => d.year === split.later && d.programme === programme);
  $('context-heading').textContent = programme + ' financial assistance · Ontario-wide spending';
  $('context-explanation').textContent = 'All Ontario cases. The two labelled amounts add to the expense change.';
  $('context-limit').textContent = 'An accounting breakdown, not an estimate of outcomes or local school funding.';
  const source = document.createElement('a'); source.textContent = 'Ontario Public Accounts';
  source.href = 'https://data.ontario.ca/dataset/public-accounts-ministry-statements-and-schedules';
  $('context-source').replaceChildren(source);
  const totals = $('spending-totals'); totals.replaceChildren();
  for (const [i, row] of [before, after].entries()) {
    if (i) { const arrow = document.createElement('span'); arrow.textContent = '→'; totals.append(arrow); }
    const label = document.createElement('span'), value = document.createElement('strong');
    value.textContent = '$' + d3.format(',.3f')(row.expense / 1e9) + 'bn';
    value.title = studyCash(row.expense);
    label.append(row.year.replace('-', '–') + ' actual', value); totals.append(label);
  }
  // R: funding(). This symmetric accounting split adds exactly to the expense change.
  const amount = value => (value < 0 ? '−' : value > 0 ? '+' : '') + '$' +
    d3.format(',.1f')(Math.abs(value) / 1e6) + 'm';
  const stages = [
    {label: 'Average number of cases', detail: d3.format(',.1f')(before.average_cases) + ' → ' +
      d3.format(',.1f')(after.average_cases), value: split.volume, colour: split.volume < 0 ? '#a52b27' : '#166744'},
    {label: 'Annual expense per average case', detail: studyCash(before.annual_per_case) +
      ' → ' + studyCash(after.annual_per_case), value: split.intensity, colour: split.intensity < 0 ? '#a52b27' : '#377f91'}
  ];
  const change = document.createElement('span');
  change.textContent = (split.delta < 0 ? 'less' : 'more') + ' spent · ' +
    percent(Math.abs(100 * split.delta / before.expense)) + '% ' + (split.delta < 0 ? 'decrease' : 'increase');
  $('spending-finding').querySelectorAll('.signal-number').forEach(el => revealSignals.unobserve(el));
  $('spending-finding').replaceChildren(signalNumber(amount(split.delta), split.delta), change);
  signalSummary($('spending-components'), stages.map((row, i) => ({title: row.label, metrics: [
    {label: 'Dollar component', value: amount(row.value), delta: row.value, detail: row.detail}
  ]})));
  const cards = [...$('spending-components').children];
  cards.forEach((card, i) => {
    card.style.setProperty('--component-colour', stages[i].colour);
    const badge = document.createElement('span'); badge.className = 'component-number';
    badge.textContent = i + 1; card.querySelector('h4').prepend(badge);
  });
  const {svg, width} = chart('spending-chart', 180,
    'Expense change split into average cases and expense per average case. ' +
    stages.map(row => row.label + ': ' + amount(row.value)).join('; '), 340);
  // Stack additions right of zero, offsets left. The diamond marks their signed sum.
  let positive = 0, negative = 0;
  for (const row of stages) {
    row.start = row.value >= 0 ? positive : negative;
    row.end = row.start + row.value;
    if (row.value >= 0) positive = row.end; else negative = row.end;
  }
  const x = d3.scaleLinear().domain([negative < 0 ? negative * 1.1 : 0, positive > 0 ? positive * 1.1 : 0])
    .range([35, width - 35]);
  if (negative === 0 && positive === 0) x.domain([-1, 1]);
  svg.append('text').attr('x', 0).attr('y', 14).text('Expense change ($ millions, rounded)');
  svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 38).attr('y2', 108)
    .attr('stroke', '#777');
  stages.forEach((row, i) => {
    const g = svg.append('g').attr('class', 'spending-part').attr('role', 'button').attr('tabindex', 0)
      .attr('aria-label', (i + 1) + '. ' + row.label + ', ' + amount(row.value))
      .on('pointerenter focus', () => cards[i].classList.add('active'))
      .on('pointerleave blur', () => cards[i].classList.remove('active'))
      .on('click', () => cards[i].scrollIntoView({block: 'nearest'}))
      .on('keydown', event => keyboardClick(event, () => cards[i].scrollIntoView({block: 'nearest'})));
    const start = Math.min(x(row.start), x(row.end)), length = Math.abs(x(row.end) - x(row.start));
    g.append('rect').attr('class', 'spending-component').attr('data-amount', row.value)
      .attr('x', start).attr('y', 49).attr('width', length).attr('height', 38)
      .attr('fill', row.colour).attr('stroke', 'var(--paper)').attr('stroke-width', 2);
    if (length > 24) g.append('text').attr('x', start + length / 2).attr('y', 73)
      .attr('text-anchor', 'middle').style('fill', 'white').style('font-weight', 'bold')
      .text(length > 115 ? (i + 1) + ' · ' + amount(row.value) : i + 1);
    g.append('title').text(row.label + ': ' + row.detail + '; component ' + amount(row.value));
  });
  const net = x(split.delta);
  svg.append('path').attr('d', 'M' + net + ',95l6,7l-6,7l-6,-7Z').attr('fill', '#252525');
  svg.append('text').attr('x', Math.max(90, Math.min(width - 90, net))).attr('y', 126)
    .attr('text-anchor', 'middle').style('font-weight', 'bold').text(amount(split.delta) + ' net change');
  svg.append('text').attr('x', x(0)).attr('y', 30).attr('text-anchor', 'middle').text('$0');
  svg.append('text').attr('x', width / 2).attr('y', 165).attr('text-anchor', 'middle')
    .text(amount(split.volume) + (split.intensity < 0 ? ' − ' : ' + ') +
      '$' + d3.format(',.1f')(Math.abs(split.intensity) / 1e6) + 'm = ' + amount(split.delta));
  $('spending-next').textContent = 'Next: check payment rates, case mix and applications. Higher expense is not itself evidence of better support.';
  const a = document.createElement('a'); a.href = entry.source; a.textContent = 'Original estimate';
  $('spending-estimate').replaceChildren(a, ': $' + d3.format(',.3f')(entry.estimate / 1e9) +
    'bn. Actual was $' + d3.format(',.1f')(Math.abs(entry.variance) / 1e6) + 'm ' +
    (entry.variance < 0 ? 'below' : 'above') + ' it (' + percent(Math.abs(entry.variance_pct)) + '%).');
  renderSpendingHistory();
}

window.renderResearch = function () {
  const visible = id => $(id).getClientRects().length > 0;
  if (visible('profiles')) { renderComposition(); renderStudyOverview(); }
  if (visible('history-view')) { renderStudyFinding(); renderOtherChanges(); }
  if (!$('context-panel').hidden) renderSupport();
  $('spending-context').hidden = state.contextView !== 'spending';
  if (!visible('context')) return;
  if (state.contextView === 'spending') renderSpending();
  // R: cor_row() uses every area with matched annual values, not just the selected pair.
  if (state.contextView === 'income' && state.group !== 'all') {
    const row = studyCorrelations.find(d => d.context === 'income' && d.measure === 'share' &&
      d.programme === state.programme && d.key === state.group && d.year === state.contextYear);
    if (row) $('context-limit').textContent += ' Across ' + row.n + ' matched areas, r = ' +
      d3.format('.2f')(row.r) + '; this does not establish a cause.';
  }
};
document.getElementById('composition-details').addEventListener('toggle', () => {
  if ($('composition-details').open && !$('profiles').hidden) renderComposition();
  window.dispatchEvent(new Event('lyncs:render'));
});
document.getElementById('other-changes').addEventListener('toggle', () => {
  if (document.getElementById('other-changes').open) window.renderResearch();
});
document.getElementById('spending-history-details').addEventListener('toggle', () => {
  if (document.getElementById('spending-history-details').open) window.renderResearch();
  window.dispatchEvent(new Event('lyncs:render'));
});
for (const id of ['support-children', 'support-rent', 'spending-year']) {
  document.getElementById(id).addEventListener(id === 'support-rent' ? 'input' : 'change', () => {
    state.supportChildren = $('support-children').value;
    state.supportRent = $('support-rent').value;
    state.spendingYear = $('spending-year').value;
    window.renderResearch(); syncURL();
    window.dispatchEvent(new Event('lyncs:render'));
  });
}
