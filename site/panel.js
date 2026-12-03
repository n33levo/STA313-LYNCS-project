// Keep the policy beside the school map; chart choices stay untouched.
(() => {
  const panel = $('context-panel'), scrim = $('panel-scrim');
  const mobile = matchMedia('(max-width: 1050px)');
  let opener, animation;
  function layout() {
    if (panel.hidden) return;
    panel.setAttribute('aria-modal', String(mobile.matches));
    $('site-page').inert = mobile.matches;
    scrim.hidden = !mobile.matches;
  }
  function close(focus = true) {
    if (panel.hidden) return;
    animation?.finish(); panel.hidden = true; scrim.hidden = true;
    $('site-page').inert = false;
    document.body.classList.remove('context-open');
    document.querySelectorAll('[data-support]').forEach(button => button.setAttribute('aria-expanded', 'false'));
    if (focus && opener?.isConnected) opener.focus({preventScroll: true});
    render();
  }
  function open(button) {
    const figure = document.querySelector('.figure-dialog[open]');
    if (figure) { figure.close(); requestAnimationFrame(() => open(button)); return; }
    opener = button; panel.hidden = false;
    panel.scrollTop = 0;
    document.body.classList.add('context-open');
    document.querySelectorAll('[data-support]').forEach(trigger => trigger.setAttribute('aria-expanded', 'true'));
    layout(); render(); $('panel-title').focus({preventScroll: true});
    // R: household_rules(). Location changes; membership of the benefit unit does not.
    const token = $('pupil-token'); animation?.cancel();
    token.setAttribute('transform', 'translate(128 0)');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      animation = token.animate([{transform: 'translateX(0)'}, {transform: 'translateX(128px)'}],
        {duration: 1600, easing: 'cubic-bezier(.4,0,.2,1)', iterations: 1});
    }
  }
  document.querySelectorAll('[data-support]').forEach(button => button.addEventListener('click', () => open(button)));
  $('close-context').addEventListener('click', () => close());
  scrim.addEventListener('click', () => close());
  document.addEventListener('keydown', event => {
    if (panel.hidden) return;
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
      event.preventDefault(); close(); return;
    }
    if (event.key !== 'Tab' || !mobile.matches) return;
    const controls = [...panel.querySelectorAll('button, a, select, input, summary')]
      .filter(el => el.getClientRects().length && !el.disabled);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === $('panel-title'))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  });
  window.addEventListener('lyncs:render', () => {
    if (!panel.hidden && state.mode === 'guide' && state.step !== 1) close(false);
  });
  mobile.addEventListener('change', layout);
  if (new URLSearchParams(location.search).get('contextView') === 'support') {
    requestAnimationFrame(() => open(document.querySelector('[data-support]')));
  }
})();
