// Homepage footer: a receipt for the visit. It lists the objects the visitor looked at and how long they stayed,
// and feeds out of the slot when the footer comes into view. Nothing is stored or sent anywhere.
(() => {
  const till = document.querySelector('.till');
  if (!till) return;
  const receipt = till.querySelector('.receipt');
  const items = [...receipt.querySelectorAll('[data-chapter]')];
  const field = name => receipt.querySelector(`[data-r="${name}"]`);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: '2-digit', month: 'short', year: 'numeric' });
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
  const opened = performance.now();
  const seen = new Set();
  let copies = 0;
  let feeding;
  let state = 'idle'; // idle → printing → out → tearing → printing …

  // An object counts as seen once its chapter has held the middle of the screen for a moment,
  // so scrolling straight past it to the footer doesn't tick it.
  const chapters = items.map(item => document.getElementById(item.dataset.chapter)?.closest('.chapter'));
  const work = document.querySelector('.work');
  let front = null;
  let dwell;
  const look = () => {
    const middle = innerHeight / 2;
    let current = null;
    if (work && work.getBoundingClientRect().bottom > middle) {
      chapters.forEach((chapter, index) => { if (chapter && chapter.getBoundingClientRect().top <= middle) current = index; });
    }
    if (current === front) return;
    front = current;
    clearTimeout(dwell);
    if (current !== null) dwell = setTimeout(() => seen.add(current), 800);
  };
  let queued = false;
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; look(); });
  }, { passive: true });
  look();

  // A decorative barcode that changes with every print
  const code = receipt.querySelector('.r-code');
  const barcode = text => {
    let x = 0;
    let bars = '';
    const widths = [1, 1, 1, 1];
    for (const char of text) {
      let bits = char.charCodeAt(0);
      for (let pair = 0; pair < 3; pair++, bits >>= 2) widths.push((bits & 3) + 1);
    }
    widths.push(1, 1, 1, 1);
    widths.forEach((width, index) => {
      if (index % 2 === 0) bars += `<rect x="${x}" width="${width}" height="1"/>`;
      x += width;
    });
    code.setAttribute('viewBox', `0 0 ${x} 1`);
    code.innerHTML = bars;
  };

  const pad = number => String(number).padStart(2, '0');
  const fill = () => {
    copies += 1;
    const now = new Date();
    field('date').textContent = day.format(now);
    field('time').textContent = hour.format(now);
    items.forEach((item, index) => {
      const yes = seen.has(index);
      item.classList.toggle('is-seen', yes);
      item.querySelector('b').innerHTML = yes
        ? '<span aria-hidden="true">✓</span><span class="sr-only">seen</span>'
        : '<span aria-hidden="true">–</span><span class="sr-only">not seen yet</span>';
    });
    field('seen').textContent = `${seen.size} / ${items.length}`;
    const seconds = Math.round((performance.now() - opened) / 1000);
    field('spent').textContent = `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
    const copy = field('copy');
    copy.hidden = copies < 2;
    copy.textContent = `** Copy ${copies} **`;
    barcode(`${field('date').textContent}${field('time').textContent}${seen.size}${seconds}${copies}`);
  };

  const finish = () => {
    if (state !== 'printing') return;
    till.classList.replace('is-printing', 'is-out');
    state = 'out';
  };
  const print = () => {
    fill();
    till.classList.remove('is-printing', 'is-out', 'is-tearing');
    if (still.matches) { till.classList.add('is-out'); state = 'out'; return; }
    void receipt.offsetHeight; // start from inside the slot
    till.classList.add('is-printing');
    state = 'printing';
    clearTimeout(feeding);
    feeding = setTimeout(finish, 3000);
  };
  receipt.addEventListener('transitionend', event => { if (event.target === receipt) finish(); });

  // Tear off the current receipt and print a fresh copy
  till.querySelector('.reprint').addEventListener('click', () => {
    if (state === 'printing' || state === 'tearing') return;
    if (state === 'idle' || still.matches) return print();
    state = 'tearing';
    till.classList.add('is-tearing');
    setTimeout(print, 800);
  });

  if (!('IntersectionObserver' in window)) return print();
  till.classList.add('is-armed');
  const ready = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || state !== 'idle') return;
    ready.disconnect();
    setTimeout(print, 300);
  }, { threshold: 1 });
  ready.observe(till.querySelector('.slot'));
})();
