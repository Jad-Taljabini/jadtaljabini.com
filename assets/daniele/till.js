// The receipt for the visit: same paper as the homepage, different accounts.
import { $, $$, decimal, still, visit } from './kit.js';
import * as sound from './music.js';

export const till = () => {
  const box = $('.till'), receipt = $('.receipt', box), code = $('.r-code', receipt);
  const field = name => $(`[data-r="${name}"]`, receipt);
  const day = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' });
  const hour = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
  const opened = performance.now();
  let copies = 0, state = 'idle', feeding;

  // Decorative, but different every time
  const barcode = text => {
    const widths = [1, 1, 1, 1];
    for (const char of text) for (let pair = 0, bits = char.charCodeAt(0); pair < 3; pair++, bits >>= 2) widths.push((bits & 3) + 1);
    widths.push(1, 1, 1, 1);
    let x = 0, bars = '';
    widths.forEach((width, index) => { if (index % 2 === 0) bars += `<rect x="${x}" width="${width}" height="1"/>`; x += width; });
    code.setAttribute('viewBox', `0 0 ${x} 1`);
    code.innerHTML = bars;
  };

  const fill = () => {
    copies += 1;
    const now = new Date(), seconds = Math.round((performance.now() - opened) / 1000);
    const lines = {
      date: day.format(now),
      time: hour.format(now),
      prints: visit.prints ? '1, boh' : '0',
      swims: visit.swims ? `${visit.swims}, ${visit.swims > 1 ? 'record' : 'in'} ${decimal(visit.best, 1)} s` : '0, strano',
      card: { red: 'rosso, giusto', yellow: 'giallo, generoso', again: 'si ripete' }[visit.card] || 'mai chiesta',
      startups: visit.startups ? String(visit.startups) : '0, per ora',
      rides: visit.rides ? `${visit.rides}, con orso` : '0, peccato',
      flights: visit.flights ? String(visit.flights) : '0, sicuro?',
      smiles: visit.smiles ? '1, nascosto' : '0',
      due: visit.together ? '2 pizze, subito' : '1 pizza',
      spent: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
      copy: `** Copia ${copies} **`,
    };
    for (const [name, text] of Object.entries(lines)) field(name).textContent = text;
    field('copy').hidden = copies < 2;
    field('go').hidden = !visit.together;
    // A note for every letter that was reached
    $$('.r-items a', receipt).forEach(item => {
      const seen = $(item.getAttribute('href')).classList.contains('is-lit'), sum = $('b', item);
      sum.dataset.note ||= sum.textContent;
      sum.innerHTML = seen ? sum.dataset.note : '<span aria-hidden="true">–</span><span class="sr-only">saltata</span>';
      item.parentElement.classList.toggle('is-seen', seen);
    });
    barcode(Object.values(lines).slice(0, 5).join(''));
  };
  const finish = () => {
    if (state !== 'printing') return;
    box.classList.replace('is-printing', 'is-out');
    state = 'out';
  };
  const print = () => {
    fill();
    box.classList.remove('is-printing', 'is-out', 'is-tearing');
    if (still.matches) { box.classList.add('is-out'); state = 'out'; return; }
    void receipt.offsetHeight; // start from inside the slot
    box.classList.add('is-printing');
    state = 'printing';
    sound.printer(2.6);
    clearTimeout(feeding);
    feeding = setTimeout(finish, 3000);
  };
  receipt.addEventListener('transitionend', event => { if (event.target === receipt) finish(); });
  $('.reprint', box).addEventListener('click', () => {
    if (state === 'printing' || state === 'tearing') return;
    if (state === 'idle' || still.matches) return print();
    state = 'tearing';
    sound.tear();
    box.classList.add('is-tearing');
    setTimeout(print, 800);
  });

  box.classList.add('is-armed');
  const ready = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || state !== 'idle') return;
    ready.disconnect();
    setTimeout(print, 300);
  }, { threshold: 1, rootMargin: '9999px 0px 0px' }); // also for those who jump straight to the end of the page
  ready.observe($('.slot', box));
};
