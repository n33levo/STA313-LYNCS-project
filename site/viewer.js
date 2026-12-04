// Move the original figure so its filters, tooltips and keyboard controls keep working.
(() => {
  const dialog = document.createElement('dialog'); dialog.className = 'figure-dialog';
  dialog.setAttribute('aria-labelledby', 'figure-dialog-title');
  dialog.innerHTML = '<header><div><h2 id="figure-dialog-title"></h2><p id="figure-dialog-selection"></p></div>' +
    '<button type="button" class="close-figure" aria-label="Close enlarged figure">Close</button></header>' +
    '<div class="figure-context"></div><div class="enlarged-figure"></div><div class="figure-caption"></div>';
  document.body.append(dialog);
  const body = dialog.querySelector('.enlarged-figure'), caption = dialog.querySelector('.figure-caption');
  const context = dialog.querySelector('.figure-context');
  const entries = [];
  let active = null, placeholder = null, opener = null;
  const registry = [
    {id: 'map', move: '.explorer', title: 'Specialised school locations', captions: [], tools: false},
    {id: 'comparison', title: 'Caseloads across the 15 areas', intro: ['.comparison-labels'], captions: ['#comparison-note']},
    {id: 'profile-grid', title: 'Caseload composition', intro: ['#profiles .section-heading > p'], captions: ['#profile-finding', '#profile-limit']},
    {id: 'history', title: 'Cases through time', captions: ['#history-readout', '#change-insight']},
    {id: 'change-grid', title: 'Category changes', intro: ['#change-reading', '#change-key'], captions: ['#change-total', '#change-duplicate', '#category-view > p:last-of-type']},
    {id: 'rank-bridge', title: 'Counts and population rankings', intro: ['#rank-key'], captions: ['#rank-reading', '#rank-finding']},
    {id: 'context-chart', title: 'Context comparison', intro: ['#context-explanation', '#context-key'], captions: ['#context-finding', '#context-limit', '#context-source'], replay: false},
    {id: 'spending-chart', move: '#spending-context', title: 'Provincial assistance spending', captions: ['#context-limit', '#context-source'], replay: false},
    {id: 'composition-matrix', title: 'Case composition across all 15 areas', captions: ['#composition-scope']},
    {id: 'spending-history', title: 'Ten years of provincial spending', captions: ['#spending-history-finding'], tools: false}
  ];
  function clone(source) {
    const copy = source.cloneNode(true);
    copy.removeAttribute('id'); copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    copy.querySelectorAll('.signal-number').forEach(el => el.classList.remove('revealed'));
    return copy;
  }
  function updateCaption() {
    if (!active || !dialog.open) return;
    dialog.querySelector('#figure-dialog-title').textContent = ['context-chart', 'spending-chart'].includes(active.id) ?
      $('context-heading').textContent : active.title;
    const period = active.id === 'rank-bridge' ? populationWindow() : {start: state.baseline, end: state.date};
    const dates = active.id === 'map' ? state.year.replace('-', '–') + ' school locations' :
      ['profile-grid', 'comparison', 'composition-matrix'].includes(active.id) ? month(dateOf(state.date)) :
        month(dateOf(period.start)) + ' → ' + month(dateOf(period.end));
    const selection = dialog.querySelector('#figure-dialog-selection');
    selection.textContent = active.subtitle || (['spending-chart', 'spending-history'].includes(active.id) ?
      state.programme + ' · Ontario-wide · nominal accrual expenses' : active.id === 'context-chart' ? chosenAreas().map(areaName).join(' and ') :
      state.programme + ' · ' + chosenAreas().map(areaName).join(' and ') + ' · ' + dates + ' · ' + groupName());
    if (['map', 'comparison', 'profile-grid', 'history', 'change-grid', 'rank-bridge', 'context-chart', 'composition-matrix'].includes(active.id)) {
      selection.replaceChildren();
      if (active.id !== 'context-chart' && active.id !== 'map') selection.append(state.programme + ' · ');
      chosenAreas().forEach((area, i) => {
        if (i) selection.append(' · ');
        const place = document.createElement('span'); place.className = 'selected-place';
        const swatch = document.createElement('i'); swatch.style.borderColor = areaColour(area);
        if (i) swatch.style.borderTopStyle = 'dashed'; swatch.setAttribute('aria-hidden', 'true');
        place.append(swatch, areaName(area)); selection.append(place);
      });
      if (active.id !== 'context-chart') selection.append(' · ' + dates +
        (active.id === 'map' ? '' : active.id === 'change-grid' ? ' · All breakdowns' : ' · ' + groupName()));
    }
    context.replaceChildren();
    for (const selector of active.intro || []) {
      const source = document.querySelector(selector); if (source) context.append(clone(source));
    }
    caption.replaceChildren();
    for (const selector of active.captions || []) {
      const source = document.querySelector(selector);
      if (source && source.textContent.trim()) caption.append(clone(source));
    }
  }
  function open(entry, trigger) {
    opener = trigger || document.activeElement; active = entry;
    const player = SiteMotion.players.get(entry.host.id);
    const position = player ? {progress: player.progress, playing: player.playing} : null;
    SiteMotion.stop(entry.host);
    placeholder = document.createElement('div'); placeholder.className = 'figure-placeholder';
    placeholder.style.height = entry.shell.getBoundingClientRect().height + 'px';
    entry.shell.before(placeholder); body.replaceChildren(entry.shell);
    dialog.showModal(); document.body.classList.add('figure-open');
    render(); updateCaption();
    restorePlayback(entry, position);
  }
  function restorePlayback(entry, position) {
    const player = SiteMotion.players.get(entry.host.id);
    if (!player || !position || position.progress >= 1) return;
    player.pause(); player.draw(position.progress); if (position.playing) player.start();
  }
  function close() {
    const moved = !!active?.shell;
    const entry = active;
    const player = entry?.host && SiteMotion.players.get(entry.host.id);
    const position = player ? {progress: player.progress, playing: player.playing} : null;
    if (active?.shell && placeholder) {
      SiteMotion.stop(active.host); placeholder.replaceWith(active.shell);
      placeholder = null;
    }
    body.replaceChildren(); caption.replaceChildren(); context.replaceChildren(); active = null;
    document.body.classList.remove('figure-open'); if (moved) render();
    if (moved) restorePlayback(entry, position);
    opener?.focus({preventScroll: true});
  }
  dialog.querySelector('.close-figure').onclick = () => dialog.close();
  dialog.addEventListener('close', close);
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  for (const entry of registry) {
    const host = $(entry.id); if (!host) continue;
    const content = entry.move ? document.querySelector(entry.move) : host;
    const shell = document.createElement('div'); shell.className = 'figure-shell';
    content.before(shell); shell.append(content); content.classList.add('figure-content');
    host.dataset.motionHost = entry.id;
    const tools = document.createElement('div'); tools.className = 'figure-actions';
    const expand = document.createElement('button'); expand.type = 'button'; expand.className = 'expand-figure';
    expand.textContent = 'Expand'; expand.setAttribute('aria-label', 'Enlarge ' + entry.title.toLowerCase());
    const replay = document.createElement('button'); replay.type = 'button'; replay.dataset.replay = '';
    replay.textContent = 'Replay'; replay.setAttribute('aria-label', 'Replay animation once');
    // The map has no animation to replay and is already full width, so it keeps no toolbar.
    // Context charts drop Replay; the ten-year chart sits inside the spending block, whose
    // own Expand already enlarges it, so it keeps no second toolbar.
    tools.append(...(entry.replay === false ? [] : [replay]), expand);
    if (entry.tools !== false) shell.prepend(tools);
    if (entry.id === 'history') {
      const controls = document.createElement('div'); controls.className = 'time-player'; controls.hidden = true;
      controls.innerHTML = '<button type="button">Replay</button>' +
        '<label class="time-scrub">Quarter<input type="range" min="0" value="0" step="1" aria-label="Inspect a recorded quarter"></label>' +
        '<label>Speed<select aria-label="Animation speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label>' +
        '<button type="button" data-end>End</button><output aria-label="Quarter shown" aria-live="off"></output>';
      shell.insertBefore(controls, content); replay.hidden = true;
    }
    Object.assign(entry, {host, content, shell, tools}); entries.push(entry);
    expand.onclick = () => open(entry, expand);
    // Data marks retain their selection actions; clicking the plot background enlarges it.
    host.addEventListener('click', event => {
      if (dialog.open || entry.id === 'map' || event.target.closest('button, a, input, select, [role=button]')) return;
      if (event.target.closest('svg')) open(entry, expand);
    });
  }
  function openTable(table, trigger) {
    opener = trigger || document.activeElement;
    active = {title: table.caption?.textContent || 'Source table', captions: [],
      subtitle: table.closest('.school-entry') ? state.year.replace('-', '–') + ' school records' :
        $('selection-status').textContent};
    body.replaceChildren(clone(table)); dialog.showModal(); document.body.classList.add('figure-open');
    updateCaption();
  }
  document.addEventListener('click', event => {
    const table = event.target.closest('table');
    if (!table || dialog.open || event.target.closest('a, button, input, select')) return;
    openTable(table);
  });
  function refresh() {
    // A hidden chart can keep stale content from another view; its toolbar hides with it.
    entries.forEach(entry => { entry.tools.hidden = !entry.host.children.length || !entry.content.getClientRects().length; });
    document.querySelectorAll('main table').forEach(table => {
      if (table.previousElementSibling?.classList.contains('expand-table')) return;
      const button = document.createElement('button'); button.type = 'button'; button.className = 'expand-table';
      button.textContent = 'Expand table'; button.onclick = () => openTable(table, button); table.before(button);
    });
    updateCaption();
    SiteMotion.refresh();
  }
  window.addEventListener('lyncs:render', refresh);
  window.FigureViewer = {dialog, entries};
  refresh();
})();
