// Numerical claims: Rscript analysis/research.R. Each view below names its calculation.
const research = window.RESEARCH;
const byId = id => document.getElementById(id);
const records = (fields, rows) => rows.map(row => Object.fromEntries(fields.map((key, i) => [key, row[i]])));
const eAreas = records(['area', 'name'], research.areas);
eAreas.push({area:'outside',name:'Belleville · school data only'});
const eCategories = records(['key', 'label', 'breakdown', 'programme'], research.categories);
const eWindows = records(['id', 'label', 'earlier', 'later'], research.windows);
const eProfiles = records(research.profile_fields, research.profiles);
const eChanges = records(research.change_fields, research.changes);
const ePairs = records(research.pair_fields, research.pairs);
const eCorrelations = records(['context', 'programme', 'key', 'year', 'measure', 'n', 'r'], research.correlations);
const finance = Object.fromEntries(['rows', 'execution', 'caseloads', 'decomposition'].map(key =>
  [key, records(research.finance[key + '_fields'], research.finance[key])]));
const eState = {area:'555', compare:'543', programme:'ODSP', window:'decade',
  breakdown:'duration', key:'moa60', view:'cases', fiscal:'2024-25', context:'income', year:2023};
// Area colours come from areas.js so each CMA matches the main page.
const eColour = area => areaHue(area);
const fmt = d3.format(',');
const one = d3.format('.1f');
const sign = d3.format('+.1f');
const cash = x => (x < 0 ? '−' : '') + '$' + fmt(Math.round(Math.abs(x)));
const validNumber = x => x !== null && Number.isFinite(x);
const areaName = id => eAreas.find(d => d.area === id)?.name || id;
const eSelected = () => [...new Set([eState.area, eState.compare].filter(Boolean))];
const categoryName = () => eCategories.find(d => d.key === eState.key)?.label;
const windowRow = () => eWindows.find(d => d.id === eState.window);
const currentChanges = () => eChanges.filter(d => d.window === eState.window && d.programme === eState.programme && d.key === eState.key);
function options(id, rows, value) {
  byId(id).replaceChildren(...rows.map(([key, label]) => new Option(label, key)));
  if (value !== undefined) byId(id).value = value;
}
function text(tag, value, className) {
  const el = document.createElement(tag); el.textContent = value;
  if (className) el.className = className;
  return el;
}
function source(parent, label, url) {
  if (parent.childNodes.length) parent.append(' · ');
  const a = text('a', label); a.href = url; parent.append(a);
}
function table(headers, rows) {
  const el = document.createElement('table');
  const head = el.createTHead().insertRow();
  headers.forEach(label => {const th = text('th', label); th.scope = 'col'; head.append(th);});
  const body = el.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    row.forEach(value => {const td = tr.insertCell(); if (value instanceof Node) td.append(value); else td.textContent = value;});
  }
  return el;
}
function draw(id, height = 350) {
  const host = byId(id); host.replaceChildren();
  const width = Math.max(340, host.clientWidth);
  const svg = d3.select(host).append('svg').attr('viewBox', `0 0 ${width} ${height}`)
    .attr('class', 'chart').attr('role', 'img');
  return {svg, width, height};
}
function axis(svg, x, y, width, height, xFormat, yFormat) {
  svg.append('g').attr('transform', `translate(0,${height - 45})`).call(d3.axisBottom(x).ticks(5).tickFormat(xFormat));
  svg.append('g').attr('transform', 'translate(65,0)').call(d3.axisLeft(y).ticks(5).tickFormat(yFormat).tickSize(-(width - 95)));
}
function categoryOptions() {
  const cats = eCategories.filter(d => d.key === 'all' || d.breakdown === eState.breakdown && ['both', eState.programme].includes(d.programme));
  if (!cats.some(d => d.key === eState.key)) eState.key = cats.find(d => d.key !== 'all').key;
  options('e-category', cats.map(d => [d.key, d.label]), eState.key);
}
function renderCases() {
  const w = windowRow(), rows = currentChanges();
  byId('e-scope').textContent = `${categoryName()} · ${eState.programme} · ${w.label}`;
  byId('e-cards').replaceChildren();
  for (const [i, area] of eSelected().entries()) {
    const row = rows.find(d => d.area === area);
    const card = text('article', '', 'evidence-card'); card.style.setProperty('--area-colour', eColour(area));
    card.append(text('h3', areaName(area)));
    if (!row) {
      card.append(text('p','This place has school records but no matching assistance area in the course files. Open School and family to inspect its schools.'));
      byId('e-cards').append(card); continue;
    }
    const dl = document.createElement('dl');
    const values = [['Cases', `${fmt(row.start)} → ${fmt(row.end)}`],
      ['Change in cases', `${d3.format('+,')(row.delta)} (${validNumber(row.growth) ? sign(row.growth) + '%' : 'zero baseline'})`],
      ['Share of caseload', `${one(row.share_start)}% → ${one(row.share_end)}%`],
      ['Cases per 1,000 residents', validNumber(row.rate_end) ? `${one(row.rate_start)} → ${one(row.rate_end)}` : 'No matched June population'],
      ['Change per resident', validNumber(row.rate_growth) ? sign(row.rate_growth) + '%' : 'Unavailable']];
    values.forEach(([label, value]) => dl.append(text('dt', label), text('dd', value)));
    card.append(dl); byId('e-cards').append(card);
  }
  // Rscript analysis/research.R: compare_areas() and the complete pair table.
  const selected = eSelected().map(area => rows.find(d => d.area === area)).filter(Boolean);
  let finding = selected.map(d => areaName(d.area) + ': ' +
    (d.delta > 0 ? 'more' : d.delta < 0 ? 'fewer' : 'the same number of') + ' cases at the later date').join('. ') + '.';
  if (selected.length === 2) {
    const pair = ePairs.find(d => d.window === eState.window && d.programme === eState.programme && d.key === eState.key &&
      [d.a, d.b].every(area => eSelected().includes(area)));
    const orientation = pair.a === eState.area ? 1 : -1;
    const gap = pair.share_gap * orientation;
    finding = categoryName() + ': ' + (Math.abs(gap) < .05 ? 'similar shares in both areas.' :
      areaName(gap > 0 ? eState.area : eState.compare) + ' has the higher share, by ' + one(Math.abs(gap)) + ' percentage points.');
    if (validNumber(pair.rate_growth_gap) && selected[0].rate_growth * selected[1].rate_growth < 0) {
      finding += ' Cases per resident moved in opposite directions over this period.';
    }
  }
  byId('e-finding').textContent = finding;
  const series = eProfiles.filter(d => eSelected().includes(d.area) && d.programme === eState.programme &&
    d.key === eState.key && d.date >= w.earlier && d.date <= w.later);
  if (!series.length) {
    byId('e-finding').textContent = 'No matching assistance values for this selection.';
    byId('e-history').replaceChildren(text('p','School records are available; assistance figures are not.'));
    renderMatrix(rows); renderOther(); return;
  }
  const {svg, width, height} = draw('e-history');
  svg.attr('aria-label', `${categoryName()} share of ${eState.programme} cases through time`);
  const x = d3.scaleUtc().domain([new Date(w.earlier), new Date(w.later)]).range([65, width - 30]);
  const historyValue = d => eState.key === 'all' ? d.count : d.share;
  const y = d3.scaleLinear().domain([0, d3.max(series, historyValue) * 1.1]).nice().range([height - 45, 35]);
  axis(svg, x, y, width, height, d3.utcFormat('%Y'), eState.key === 'all' ? d3.format('~s') : d => d + '%');
  svg.append('text').attr('x', 65).attr('y', 18).text(eState.key === 'all' ? 'Number of cases' : 'Share of the programme caseload (%)');
  for (const [i, area] of eSelected().entries()) {
    svg.append('path').datum(series.filter(d => d.area === area)).attr('class', 'trace').attr('stroke', eColour(area))
      .attr('stroke-dasharray', i ? '6 3' : null).attr('d', d3.line().x(d => x(new Date(d.date))).y(d => y(historyValue(d))));
  }
  renderMatrix(rows); renderOther();
}
function renderMatrix(rows) {
  // L8 p.23: quantitative values by categories; separate scales preserve each unit.
  const fields = [['delta', 'Change in cases', d3.format('+,')], ['share_change', 'Share change (points)', sign],
    ['rate_growth', 'Change per resident (%)', d => sign(d) + '%']];
  const limits = fields.map(([key]) => d3.max(rows.filter(d => validNumber(d[key])), d => Math.abs(d[key])) || 1);
  const colours = limits.map(max => d3.scaleDiverging([-max, 0, max], d3.interpolatePRGn));
  const out = rows.slice().sort((a,b) => areaName(a.area).localeCompare(areaName(b.area))).map(row => {
    const button = text('button', areaName(row.area), 'area-choice'); button.type = 'button';
    button.style.fontWeight = eSelected().includes(row.area) ? 'bold' : 'normal';
    button.addEventListener('click', () => { eState.area = row.area; if (eState.compare === row.area) eState.compare = ''; renderEvidence(); });
    return [button, ...fields.map(([key, , format], i) => {
      const span = text('span', validNumber(row[key]) ? format(row[key]) : 'Unavailable');
      if (validNumber(row[key])) {
        const colour = d3.color(colours[i](row[key]));
        const light = [colour.r,colour.g,colour.b].map(v => {v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
        span.style.background = colour.formatHex();
        span.style.color = .2126*light[0]+.7152*light[1]+.0722*light[2]<.18?'#fff':'#222';
      }
      const el = text('div', '', 'evidence-cell'); el.append(span); return el;
    })];
  });
  byId('e-matrix').replaceChildren(table(['Area', ...fields.map(d => d[1])], out));
}
function renderOther() {
  const rows = eChanges.filter(d => d.window === eState.window && d.programme === eState.programme && eSelected().includes(d.area) && d.key !== 'all');
  const out = eCategories.filter(d => ['both', eState.programme].includes(d.programme) && d.key !== 'all').map(cat => {
    const label = text('button', cat.label, 'area-choice'); label.type = 'button';
    label.addEventListener('click', () => {eState.breakdown = cat.breakdown; eState.key = cat.key; categoryOptions(); renderEvidence();});
    return [label, ...eSelected().map(area => {
      const row = rows.find(d => d.area === area && d.key === cat.key);
      return row ? `${one(row.share_end)}% (${sign(row.share_change)} points)` : 'Unavailable';
    })];
  });
  byId('e-other').replaceChildren(table(['Category', ...eSelected().map(areaName)], out));
}
function renderFamily() {
  // Rscript analysis/research.R: school_ids and household_rules(); original rows remain in DATA.
  byId('e-school-summary').replaceChildren();
  for (const [i, area] of eSelected().entries()) {
    const schools = window.DATA.schools.filter(d => d.year === '2024-2025' &&
      (area === 'outside' ? d.status === 'Outside assistance coverage' : d.area === area));
    const names = [...new Set(schools.map(d => window.GUIDE.schools[d.id]))];
    const card = text('article', '', 'evidence-card'); card.style.setProperty('--area-colour', eColour(area));
    card.append(text('h3', areaName(area)), text('p', names.length ? names.join('; ') : 'No selected schools listed in the 2024–2025 course file.'));
    card.append(text('p', 'Pupils may live outside the host area. School totals do not identify families receiving assistance.', 'small-note'));
    byId('e-school-summary').append(card);
  }
  const rules = research.household;
  const children = +byId('e-children').value;
  const cost = +byId('e-rent').value;
  if (!Number.isFinite(cost) || cost < 0 || byId('e-rent').value === '') {
    byId('e-family-example').replaceChildren(text('p', 'Enter a non-negative monthly shelter cost.')); return;
  }
  const basic = rules.basic + rules.sole_parent;
  const shelter = Math.min(cost, rules.shelter[String(children + 1)]);
  const total = basic + shelter;
  // R: family_example(). Staying in a government-funded school alone does not reduce this benefit unit.
  byId('e-family-example').replaceChildren(table(['Monthly ODSP component', 'Before boarding school', 'While at boarding school'],
    [['Basic needs, including sole-parent supplement', cash(basic), cash(basic)],
      ['Shelter', cash(shelter), cash(shelter)], ['Illustrative total', cash(total), cash(total)]]));
  byId('e-family-sources').replaceChildren();
  source(byId('e-family-sources'), 'ODSP dependent-child rule', rules.child_source);
  source(byId('e-family-sources'), 'Basic needs', rules.basic_source);
  source(byId('e-family-sources'), 'Shelter', rules.shelter_source);
  byId('e-employment-source').replaceChildren();
  source(byId('e-employment-source'), 'ODSP employment-support eligibility', rules.employment_source);
}
function renderMoney() {
  // R: funding(). Original estimates are distinct from actual expenses and in-year revisions.
  const fiscal = eState.fiscal;
  const rows = finance.execution.filter(d => d.year === fiscal && ['OW','ODSP'].includes(d.programme));
  byId('e-budget-readout').replaceChildren(table(['Published account', 'Original estimate', 'Actual expense', 'Difference'],
    rows.map(d => [d.programme + ' financial assistance',
      cash(d.estimate), cash(d.actual), cash(d.variance) + ' (' + sign(d.variance_pct) + '%)'])));
  const series = finance.rows.filter(d => ['OW', 'ODSP'].includes(d.programme));
  const {svg, width, height} = draw('e-budget-chart');
  svg.attr('aria-label', 'Ontario-wide OW and ODSP financial-assistance expenses, 2016–17 to 2025–26');
  const x = d3.scaleLinear().domain(d3.extent(series, d => +d.year.slice(0,4))).range([65, width - 30]);
  const y = d3.scaleLinear().domain([0, d3.max(series, d => d.actual) / 1e9 * 1.05]).nice().range([height - 45, 35]);
  axis(svg, x, y, width, height, d3.format('d'), d => '$' + d + 'bn');
  svg.append('text').attr('x', 65).attr('y', 18).text('ODSP: solid · Ontario Works: dashed · fiscal start year');
  for (const programme of ['ODSP','OW']) {
    svg.append('path').datum(series.filter(d => d.programme === programme)).attr('class','trace').attr('stroke','#444')
      .attr('stroke-dasharray', programme === 'OW' ? '6 3' : null)
      .attr('d',d3.line().x(d => x(+d.year.slice(0,4))).y(d => y(d.actual / 1e9)));
  }
  const decomposition = finance.decomposition.filter(d => d.later === fiscal);
  byId('e-spending-change').replaceChildren();
  for (const row of decomposition) {
    const p = finance.caseloads.find(d => d.year === fiscal && d.programme === row.programme);
    byId('e-spending-change').append(text('h3',row.programme),table(['Accounting comparison with the previous fiscal year', 'Amount'],
      [['Total expense change',cash(row.delta)], ['Component associated with average caseload size',cash(row.volume)],
        ['Component associated with expenditure per average case',cash(row.intensity)],
        ['Current annual expenditure per average case',cash(p.annual_per_case)]]));
  }
  byId('e-money-sources').replaceChildren();
  source(byId('e-money-sources'),'Public Accounts source data',finance.rows.find(d => d.year === fiscal).source);
  rows.forEach(d => source(byId('e-money-sources'), d.programme + ' original estimates',d.source));
}
function contextYears() {
  const years = [...new Set(eCorrelations.filter(d => d.context === eState.context).map(d => d.year))].sort((a,b) => b-a);
  if (!years.includes(eState.year)) eState.year = years[0];
  options('e-context-year',years.map(d => [d,d]),eState.year);
}
function renderContextChecks() {
  // R: cor_row(); every matching programme/category/year is retained, including weak associations.
  const years = eCorrelations.filter(d => d.context === eState.context && d.programme === eState.programme && d.year === eState.year && d.measure === 'cases per 1000');
  const result = years.find(d => d.key === eState.key);
  const june = `${eState.year}-06-30`;
  const yRows = eProfiles.filter(d => d.programme === eState.programme && d.key === eState.key && d.date === june);
  const sourceRows = eState.context === 'income' ? window.CONTEXT.income.filter(d => d.year === eState.year) :
    eState.context === 'disability' ? window.CONTEXT.disability.filter(d => d.year === eState.year) :
      window.CONTEXT.employment.filter(d => d.month === `${eState.year}-06`);
  const values = yRows.map(d => {
    const matched = sourceRows.find(row => row.area === d.area);
    return {...d, x: matched?.[eState.context === 'income' ? 'low_income' : 'value'], source:matched};
  }).filter(d => validNumber(d.x) && validNumber(d.rate));
  const xlabel = {income:'Tax filers and dependants in low income (%)',disability:'People aged 15+ reporting a disability (%)',unemployment:'Unemployment rate (%)'}[eState.context];
  byId('e-context-scope').textContent = `${categoryName()} · ${eState.programme} · June ${eState.year} cases / July population · ${values.length} matched areas. ` +
    (eState.context === 'income' ? 'Income uses the same calendar year.' : eState.context === 'disability' ? 'Lines show survey 95% confidence intervals; * means use with caution.' : 'Unemployment uses the June three-month moving average.');
  const missing=eSelected().filter(area=>!values.some(d=>d.area===area));
  if(missing.length)byId('e-context-scope').textContent+=' No matching pair of values for '+missing.map(areaName).join(' and ')+'.';
  const {svg,width,height} = draw('e-context-chart');
  svg.attr('aria-label',xlabel+' and '+categoryName()+' cases per 1000 residents');
  const bounds = eState.context === 'disability' ? values.flatMap(d => [d.source.lower,d.source.upper]) : values.map(d => d.x);
  const lo=d3.min(bounds),hi=d3.max(bounds),pad=Math.max((hi-lo)*.1,1);
  const x=d3.scaleLinear().domain([Math.max(0,lo-pad),hi+pad]).range([65,width-30]);
  const y=d3.scaleLinear().domain([0,d3.max(values,d=>d.rate)*1.1]).nice().range([height-45,35]);
  axis(svg,x,y,width,height,d=>d+'%',d3.format('.1f'));
  svg.append('text').attr('x',65).attr('y',18).text('Selected category: cases per 1,000 residents');
  svg.append('text').attr('x',width/2).attr('y',height-4).attr('text-anchor','middle').style('font-size',width<500?'10px':'13px').text(xlabel);
  for(const row of values) {
    const index=eSelected().indexOf(row.area),colour=index>=0?eColour(row.area):'#969c9e';
    const group=svg.append('g');
    group.append('title').text(`${areaName(row.area)}: ${one(row.x)}%; ${one(row.rate)} cases per 1,000`);
    if(eState.context==='disability')group.append('line').attr('x1',x(row.source.lower)).attr('x2',x(row.source.upper))
      .attr('y1',y(row.rate)).attr('y2',y(row.rate)).attr('stroke',colour);
    group.append('circle').attr('cx',x(row.x)).attr('cy',y(row.rate)).attr('r',index>=0?6:4).attr('fill',colour);
    if(row.source.flag==='E')group.append('text').attr('x',x(row.x)+6).attr('y',y(row.rate)-5).text('*');
    if(index>=0)group.append('text').attr('x',Math.max(67,Math.min(width-100,x(row.x)+8)))
      .attr('y',Math.max(45,y(row.rate)+(index?20:-12))).style('fill',colour).text(areaName(row.area));
  }
  byId('e-context-table').replaceChildren(text('p',result ?
    `Selected category: r = ${d3.format('.2f')(result.r)} across ${result.n} areas.` : 'A correlation is unavailable for this selection.','finding'),
    table(['Other categories · same reference year','Correlation','Matched areas'],years.map(d =>
      [eCategories.find(c=>c.key===d.key).label,d3.format('.2f')(d.r),d.n])));
}
function renderMethods() {
  const m=research.metadata;
  byId('e-methods').replaceChildren(text('p',`${fmt(m.profiles)} area/category/quarter profiles; ${fmt(m.cached_comparisons)} pair comparisons across six periods. R also checks all ${fmt(m.intervals_checked)} earlier/later intervals in the source series.`),
    text('p','All family, age, size and duration categories are retained. These are marginal groups, not cross-tabulations. Context correlations use matched areas at stated reference periods; they are not causal estimates or independent hypothesis tests.'),
    text('p','Population ratios use 2021 boundaries and remain exploratory because the assistance boundary vintage is unknown. Counts are cases, not individual beneficiaries. Spending covers all Ontario, including areas outside the 15 covered CMAs.'));
  const links=text('p','');
  source(links,'Course files','https://github.com/mjmoon/sta313-project-datasets');
  source(links,'Public Accounts','https://data.ontario.ca/dataset/public-accounts-ministry-statements-and-schedules');
  source(links,'Population','https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710014801');
  source(links,'Income','https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1110001801');
  source(links,'Disability','https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1310075001');
  source(links,'Unemployment','https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1410045901');
  byId('e-methods').append(links);
}
function renderEvidence() {
  if(eState.area===eState.compare)eState.compare='';
  for(const [id,key] of [['e-area','area'],['e-compare','compare'],['e-programme','programme'],['e-window','window'],['e-breakdown','breakdown']])byId(id).value=eState[key];
  categoryOptions();
  document.querySelectorAll('.evidence-view').forEach(el=>{el.hidden=el.id!=='e-'+eState.view;});
  document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.view===eState.view));
  if(eState.view==='cases')renderCases();
  if(eState.view==='family')renderFamily();
  if(eState.view==='money')renderMoney();
  if(eState.view==='context'){contextYears();renderContextChecks();}
  const url=new URL(location.href);
  for(const [key,value] of Object.entries(eState))url.searchParams.set(key,String(value));
  history.replaceState(null,'',url);
}
options('e-area',eAreas.map(d=>[d.area,d.name]));
options('e-compare',[['','No comparison'],...eAreas.map(d=>[d.area,d.name])]);
options('e-window',eWindows.map(d=>[d.id,d.label]));
const params=new URLSearchParams(location.search);
for(const key of ['area','compare','programme','window','breakdown','view','fiscal','context']){
  const choices={area:eAreas.map(d=>d.area),compare:['',...eAreas.map(d=>d.area)],programme:['OW','ODSP'],window:eWindows.map(d=>d.id),
    breakdown:['family','age','size','duration'],view:['cases','family','money','context'],fiscal:['2024-25','2025-26'],context:['income','disability','unemployment']}[key];
  if(choices.includes(params.get(key)))eState[key]=params.get(key);
}
if(eCategories.some(d=>d.key===params.get('key')&&['both',eState.programme].includes(d.programme)&&
  (d.breakdown===eState.breakdown||d.key==='all')))eState.key=params.get('key');
if(eCorrelations.some(d=>d.context===eState.context&&d.year===+params.get('year')))eState.year=+params.get('year');
for(const [id,key]of [['e-area','area'],['e-compare','compare'],['e-programme','programme'],['e-window','window'],['e-breakdown','breakdown'],['e-category','key'],['e-fiscal','fiscal'],['e-context-source','context']]){
  byId(id).value=eState[key];
  byId(id).addEventListener('change',event=>{eState[key]=event.target.value;renderEvidence();});
}
byId('e-context-year').addEventListener('change',event=>{eState.year=+event.target.value;renderEvidence();});
byId('e-children').addEventListener('change',renderFamily);
byId('e-rent').addEventListener('input',renderFamily);
document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>{eState.view=el.dataset.view;renderEvidence();}));
document.querySelectorAll('details').forEach(el=>el.addEventListener('toggle',()=>{if(el.open&&eState.view==='cases')renderMatrix(currentChanges());}));
let resizeTimer;
addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(renderEvidence,120);});
renderMethods();renderEvidence();
