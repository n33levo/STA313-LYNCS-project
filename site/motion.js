// Motion reveals the existing R-backed marks; it never changes a reported value.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const seen = new Set(), players = new Map(), pending = new Map();
  const pointPositions = new Map();
  let serial = 0;
  const signature = () => [state.programme, state.area, state.compare, state.baseline, state.date,
    state.breakdown, state.group, state.measure, state.historyScale, state.contextView,
    state.contextYear, state.spendingYear, state.year, state.code, state.stage,
    state.populationStart, state.populationEnd].join('|');
  const stop = host => {
    const player = players.get(host.id);
    if (player) { player.finish(); players.delete(host.id); }
    host.getAnimations({subtree: true}).forEach(animation => animation.finish());
  };
  const observe = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const run = pending.get(entry.target);
      if (run) { pending.delete(entry.target); observe.unobserve(entry.target); run(); }
    }
  }, {threshold: .25});

  function animate(element, frames, options = {}) {
    if (reduced.matches) return;
    const animation = element.animate(frames, {duration: 650, easing: 'cubic-bezier(.22,.7,.3,1)',
      iterations: 1, ...options});
    animation.finished.then(() => animation.cancel()).catch(() => {});
  }
  function grow(element, delay = 0) {
    element.style.transformBox = 'fill-box';
    element.style.transformOrigin = +element.dataset.amount < 0 ? 'right center' : 'left center';
    animate(element, [{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}], {delay, fill: 'backwards'});
  }
  function timeline(host, svg) {
    const spec = svg.__timeline;
    if (!spec || spec.dates.length < 2) return false;
    const shell = host.closest('.figure-shell'), controls = shell.querySelector('.time-player');
    if (!controls) return false;
    const play = controls.querySelector('button'), slider = controls.querySelector('input');
    const output = controls.querySelector('output'), speed = controls.querySelector('select');
    controls.hidden = false; slider.max = spec.dates.length - 1;
    d3.select(svg).selectAll('.motion-defs, .time-cursor').remove();
    const id = 'time-reveal-' + ++serial;
    const defs = d3.select(svg).append('defs').attr('class', 'motion-defs');
    const clip = defs.append('clipPath').attr('id', id).attr('clipPathUnits', 'userSpaceOnUse')
      .append('rect').attr('x', spec.left).attr('y', spec.top - 10)
      .attr('height', spec.bottom - spec.top + 20).attr('width', spec.right - spec.left);
    d3.select(svg).selectAll('.trace').attr('clip-path', 'url(#' + id + ')');
    const cursor = d3.select(svg).append('g').attr('class', 'time-cursor').attr('aria-hidden', 'true');
    const line = cursor.append('line').attr('y1', spec.top).attr('y2', spec.bottom)
      .attr('stroke', '#74766e').attr('stroke-dasharray', '3 4');
    const dots = spec.series.map(series => cursor.append('circle').attr('r', 4)
      .attr('fill', areaColour(series.area)).attr('stroke', 'var(--paper)').attr('stroke-width', 1.5));
    let frame, progress = 1, playing = false, started = 0, startProgress = 0, index = -1;
    const first = dateOf(spec.dates[0]).getTime(), last = dateOf(spec.dates.at(-1)).getTime();
    function draw(value) {
      progress = Math.max(0, Math.min(1, value));
      const current = first + progress * (last - first);
      const px = spec.left + progress * (spec.right - spec.left);
      clip.attr('width', Math.max(0, px - spec.left));
      line.attr('x1', px).attr('x2', px);
      const next = Math.max(0, d3.bisectRight(spec.dates.map(d => dateOf(d).getTime()), current) - 1);
      slider.value = next;
      if (next !== index) {
        index = next;
        const date = spec.dates[index];
        slider.setAttribute('aria-valuetext', month(dateOf(date)));
        const values = [];
        spec.series.forEach((series, i) => {
          const row = series.rows.find(d => d.date === date), value = row && spec.value(row);
          dots[i].attr('display', value === null || value === undefined ? 'none' : null);
          if (value !== null && value !== undefined) {
            dots[i].attr('cx', spec.x(dateOf(date))).attr('cy', spec.y(value));
            values.push(shortName(series.area) + ' ' + spec.format(value));
          }
        });
        output.textContent = month(dateOf(date)) + ' · ' + values.join(' · ');
      }
      cursor.attr('display', progress >= 1 ? 'none' : null);
      shell.classList.toggle('time-in-progress', progress < 1);
      if (!playing) play.textContent = progress >= 1 ? 'Replay' : 'Play';
    }
    function pause() {
      cancelAnimationFrame(frame); playing = false; play.textContent = progress >= 1 ? 'Replay' : 'Play';
      play.setAttribute('aria-label', 'Play the recorded quarters once');
    }
    function finish() { pause(); draw(1); play.textContent = 'Replay'; }
    function tick(time) {
      if (!playing) return;
      draw(startProgress + (time - started) * +speed.value / 3600);
      if (progress >= 1) { finish(); return; }
      frame = requestAnimationFrame(tick);
    }
    function start() {
      if (reduced.matches) { finish(); return; }
      if (progress >= 1) draw(0);
      startProgress = progress; started = performance.now(); playing = true;
      play.textContent = 'Pause'; play.setAttribute('aria-label', 'Pause the recorded quarters');
      frame = requestAnimationFrame(tick);
    }
    play.onclick = () => playing ? pause() : start();
    slider.oninput = () => {
      pause(); draw((dateOf(spec.dates[+slider.value]).getTime() - first) / (last - first));
    };
    speed.onchange = () => { if (playing) { pause(); start(); } };
    controls.querySelector('[data-end]').onclick = finish;
    players.set(host.id, {finish, pause, start, draw, get progress() { return progress; },
      get playing() { return playing; }});
    draw(1);
    if (!reduced.matches) start();
    return true;
  }
  function reveal(host) {
    const svg = host.querySelector('svg');
    if (svg && timeline(host, svg)) return;
    if (reduced.matches) return;
    host.querySelectorAll('.area-bar, .signal-track i, .spending-component, .change-chart rect[data-amount]')
      .forEach((element, i) => grow(element, Math.min(i * 24, 250)));
    host.querySelectorAll('.tile').forEach((element, i) => animate(element,
      [{opacity: .12}, {opacity: 1}], {duration: 450, delay: Math.floor(i % 100 / 10) * 28, fill: 'backwards'}));
    if (host.id === 'composition-matrix') host.querySelectorAll('[role=button]').forEach((element, i) => {
      animate(element,
        [{opacity: 0}, {opacity: 1}], {duration: 450, delay: Math.min(Math.floor(i / 3) * 18, 250)});
    });
    host.querySelectorAll('[data-motion-point]').forEach(element => {
      const circle = element.querySelector('circle');
      if (!circle) return;
      const key = host.id + ':' + state.contextView + ':' + element.dataset.motionPoint;
      const target = [Number(circle.getAttribute('cx')), Number(circle.getAttribute('cy'))];
      const previous = pointPositions.get(key);
      animate(element, [{opacity: previous ? 1 : 0,
        transform: 'translate(' + (previous ? previous[0] - target[0] : 0) + 'px,' +
          (previous ? previous[1] - target[1] : 12) + 'px)'}, {opacity: 1, transform: 'translate(0,0)'}]);
      pointPositions.set(key, target);
    });
    host.querySelectorAll('.rank-link').forEach(element => {
      const length = element.getTotalLength();
      animate(element, [{strokeDasharray: length + ' ' + length, strokeDashoffset: length},
        {strokeDasharray: length + ' ' + length, strokeDashoffset: 0}], {duration: 1000});
    });
    host.querySelectorAll('.school-pin').forEach((element, i) => animate(element,
      [{opacity: 0, scale: '.65'}, {opacity: 1, scale: '1'}], {delay: Math.min(i * 20, 180), fill: 'backwards'}));
    host.querySelectorAll('.support-path article').forEach((element, i) => animate(element,
      [{opacity: 0, translate: '0 8px'}, {opacity: 1, translate: '0 0'}], {delay: i * 130, fill: 'backwards'}));
    // A fixed clip preserves solid/dashed area lines while revealing their progression once.
    if (svg && !svg.__timeline && svg.querySelector('.trace')) {
      const box = svg.viewBox.baseVal, id = 'line-reveal-' + ++serial;
      d3.select(svg).selectAll('.motion-defs').remove();
      const clip = d3.select(svg).append('defs').attr('class', 'motion-defs').append('clipPath').attr('id', id)
        .append('rect').attr('width', box.width).attr('height', box.height);
      d3.select(svg).selectAll('.trace').attr('clip-path', 'url(#' + id + ')');
      animate(clip.node(), [{width: '0px'}, {width: box.width + 'px'}], {duration: 1400, easing: 'linear'});
    }
  }
  function refresh() {
    for (const [id] of players) {
      const host = document.getElementById(id); if (!host?.getClientRects().length && host) stop(host);
    }
    for (const shell of document.querySelectorAll('.figure-shell')) {
      const host = shell.querySelector('[data-motion-host]');
      if (!host || !host.getClientRects().length || !host.children.length) continue;
      const key = host.id + '|' + signature();
      const changed = shell.dataset.motionKey !== key || shell._mark !== host.firstElementChild;
      if (!changed) continue;
      const old = players.get(host.id);
      const position = shell.dataset.motionKey === key && old ?
        {progress: old.progress, playing: old.playing} : null;
      pending.delete(host); observe.unobserve(host);
      stop(host); shell.dataset.motionKey = key; shell._mark = host.firstElementChild;
      const controls = shell.querySelector('.time-player');
      if (controls) controls.hidden = !host.querySelector('svg')?.__timeline;
      const replay = shell.querySelector('[data-replay]');
      if (replay) replay.onclick = () => { stop(host); reveal(host); };
      // Resizes and enlargement keep the final frame instead of starting the same sequence again.
      if (seen.has(key)) {
        if (host.querySelector('svg')?.__timeline) {
          timeline(host, host.querySelector('svg'));
          const player = players.get(host.id); player?.finish();
          if (position && position.progress < 1) {
            player.draw(position.progress); if (position.playing) player.start();
          }
        }
        continue;
      }
      seen.add(key); if (seen.size > 160) seen.delete(seen.values().next().value);
      pending.set(host, () => reveal(host)); observe.observe(host);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) players.forEach(player => player.pause());
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) document.querySelectorAll('[data-motion-host]').forEach(stop);
  });
  window.SiteMotion = {refresh, stop, replay: host => { stop(host); reveal(host); }, players};
  window.addEventListener('lyncs:render', refresh);
})();
