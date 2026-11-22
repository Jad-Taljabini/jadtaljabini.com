(() => {
  const drawer = document.querySelector('.drawer');
  const prints = [...drawer.querySelectorAll('[data-object]')];
  const buttons = [...document.querySelectorAll('[data-select]')];
  const position = document.querySelector('#object-position');
  const rustle = drawer.querySelector('#paper-turn');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0;

  function turnPrint(print, showNote) {
    print.classList.toggle('is-turned', showNote);
    print.querySelector('.print-front').setAttribute('aria-hidden', String(showNote));
    print.querySelector('.print-back').setAttribute('aria-hidden', String(!showNote));
    const button = print.querySelector('.turn-print');
    button.setAttribute('aria-expanded', String(showNote));
    button.querySelector('span').textContent = showNote ? 'See object' : 'Turn over';
  }

  prints.forEach(print => {
    const turn = print.querySelector('.turn-print');
    turn.hidden = false;
    turn.addEventListener('click', () => {
      const showNote = !print.classList.contains('is-turned');
      turnPrint(print, showNote);
      rustle.volume = .75;
      rustle.playbackRate = showNote ? 1 : .94;
      rustle.currentTime = 0;
      rustle.play().catch(() => { /* The print still turns if the browser blocks sound. */ });
    });
  });

  function choose(index, direction = 1) {
    const next = (index + prints.length) % prints.length;
    if (next === active) return;
    prints[active].hidden = true;
    turnPrint(prints[active], false);
    buttons[active].setAttribute('aria-pressed', 'false');
    active = next;
    const print = prints[active];
    print.hidden = false;
    buttons[active].setAttribute('aria-pressed', 'true');
    position.textContent = [
      String(active + 1).padStart(2, '0') + ' / ' + String(prints.length).padStart(2, '0'),
      print.querySelector('h2').textContent
    ].join(' · ');
    if (!reducedMotion.matches && print.animate) {
      print.getAnimations().forEach(animation => animation.cancel());
      print.animate([
        { transform: 'translate(' + direction * 6 + '%, -4%) rotate(' + direction * 4 + 'deg)', opacity: .35 },
        { transform: 'none', opacity: 1 }
      ], { duration: 360, easing: 'cubic-bezier(.16,.8,.2,1)' });
    }
  }

  buttons.forEach((button, index) => button.addEventListener('click', () => choose(index, Math.sign(index - active))));
  drawer.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => {
    const step = Number(button.dataset.step);
    choose(active + step, step);
  }));
  document.querySelector('.samples').addEventListener('keydown', event => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    choose(active + step, step);
    buttons[active].focus();
  });
  let touchStart;
  const stack = drawer.querySelector('.drawer-stack');
  stack.addEventListener('touchstart', event => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  stack.addEventListener('touchend', event => {
    if (!touchStart || event.touches.length) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - touchStart.clientX;
    const dy = end.clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (event.cancelable) event.preventDefault();
      const step = -Math.sign(dx);
      choose(active + step, step);
    }
  }, { passive: false });
  stack.addEventListener('touchcancel', () => { touchStart = null; });
  document.querySelector('.picker').hidden = false;
  drawer.querySelector('.drawer-controls').hidden = false;

  const clock = document.querySelector('#milan-time');
  const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
  function updateClock() {
    clock.textContent = timeFormat.format(new Date());
    clock.dateTime = clock.textContent;
  }
  updateClock();
  setInterval(updateClock, 15000);
})();
