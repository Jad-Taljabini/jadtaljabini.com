(() => {
  document.documentElement.classList.add('js');

  // Local time in the glass bar
  const clock = document.getElementById('local-time');
  if (clock) {
    const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
    const tick = () => { clock.textContent = format.format(new Date()); clock.dateTime = clock.textContent; };
    tick();
    setInterval(tick, 15000);
  }

  // Reveal blocks as they scroll into view
  const revealed = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        reveal.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -12% 0px' });
    revealed.forEach(element => reveal.observe(element));
  } else {
    revealed.forEach(element => element.classList.add('is-in'));
  }

  // Highlight the section in view
  const links = [...document.querySelectorAll('[data-nav]')];
  const sections = links.map(link => document.getElementById(link.dataset.nav)).filter(Boolean);
  const mark = () => {
    const probe = innerHeight * .4;
    let current = null;
    for (const section of sections) if (section.getBoundingClientRect().top <= probe) current = section.id;
    links.forEach(link => link.classList.toggle('is-current', link.dataset.nav === current));
  };

  // Stacked chapters recede as the next one slides over them
  const chapters = [...document.querySelectorAll('.chapter')];
  const stacking = matchMedia('(min-width: 900px) and (min-height: 680px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const recede = () => {
    chapters.forEach((chapter, index) => {
      const next = chapters[index + 1] || chapter.parentElement.nextElementSibling;
      const progress = next && stacking.matches && !still.matches
        ? Math.min(Math.max(1 - next.getBoundingClientRect().top / innerHeight, 0), 1) : 0;
      chapter.firstElementChild.style.setProperty('--p', progress.toFixed(3));
    });
  };

  if (!links.length && !chapters.length) return;
  let queued = false;
  const update = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; mark(); recede(); });
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
})();
