// The VAR: plays the film over the beach, then hands the whistle to whoever is watching. Loaded on demand, from this site only.
import { $, $$, clamp, decimal, jump, part, smooth, still } from '../kit.js';
import { createPace } from '../gl.js';
import { ACT, FACTS, FILM, JUDGED, NAMES, VERDICTS, offside, sentence, watch } from './film.js';
import { createStage } from './engine.js';
import { scenery } from './place.js';
import { openStadium, rehearse } from './stadium.js';
import { STEPS, STROKES, WHEN, drops, footprints, scene, tide, where } from './story.js';

const url = file => new URL(file, import.meta.url).href;
const root = document.documentElement;
const ICONS = {
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z', play: 'M6 3l15 9-15 9z', next: 'M4 4l10 8-10 8zM16 4h4v16h-4z', close: 'm5 5 14 14m0-14L5 19', back: 'M12 4v16L1 12zM23 4v16l-11-8z', tick: 'm4 13 5 5L20 6',
};
const icon = (name, line) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"${line ? ' fill="none" stroke="currentColor" stroke-width="2.4"' : ''}/></svg>`;
const FROM = 3.5, TO = WHEN.whistle; // what the referee can look at again
const HEAT = { pagina: .1, fermo: .15, arrivo: .3, provaci: .4, dubbio: .75, tuffo: 1, fuga: .95, riva: .9, regia: .5, numeri: .45, arbitro: .9, monitor: .6 }; // how excited everybody is
const markup = `
  <div class="var-picture" aria-hidden="true"></div>
  <div class="var-lines" hidden></div>
  <div class="var-tags" aria-hidden="true"></div>
  <div class="var-back" aria-hidden="true" hidden><i>${icon('back')}</i></div>
  <div class="var-tiles" aria-hidden="true" hidden>${NAMES.map(([name], i) => `<span><b>${i + 1}</b>${name}</span>`).join('')}</div>
  <div class="var-top">
    <div class="var-score" aria-label="Taljabini zero, Viola zero"><b>TAL</b><span>0-0</span><b>VIO</b><time aria-hidden="true">15:08</time></div>
    <div class="var-tools">
      <button type="button" data-do="next" aria-label="Vai al monitor">${icon('next')}</button>
      <button type="button" data-do="pause" aria-label="Pausa">${icon('pause')}</button>
      <button type="button" data-do="close" aria-label="Torna in spiaggia">${icon('close', true)}</button>
    </div>
  </div>
  <div class="var-strip"><div><b>VAR</b><p>Possibile occasione da gol sprecata.<small>Controllo in corso<i>.</i><i>.</i><i>.</i></small></p></div></div>
  <div class="var-label" hidden><b></b><p></p></div>
  <div class="var-third" hidden><b></b><span></span></div>
  <div class="var-chip" hidden><b>${icon('tick', true)}<em></em></b><span></span></div>
  <div class="var-speed" aria-hidden="true" hidden><b></b><small>record del mondo: 8,6 km/h</small></div>
  <div class="var-stats" hidden><h3>Taljabini contro Viola</h3><dl>${[['Tiri in porta', '0'], ['Parole dette a Viola', '0'], ['Possesso palla', '0%'], ['Velocità di fuga<small>record del mondo a stile: 8,6 km/h</small>', `${decimal(FACTS.speed, 1)} km/h`]].map(([name, value], i) => `<div style="--n:${i}"><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl></div>
  <div class="var-says" aria-live="polite"><p></p></div>
  <section class="var-review" aria-label="Revisione arbitrale" hidden>
    <h2>Daniele, l’arbitro sei tu.<small>Riguarda l’azione quanto vuoi, poi scegli il cartellino.</small></h2>
    <div class="var-desk">
      <div class="var-watch">
        <div class="var-cameras" role="group" aria-label="Telecamere">${[...NAMES.map(([name]) => name), 'Linee'].map((name, i) => `<button type="button" data-camera="${i}" aria-pressed="${!i}">${name}</button>`).join('')}</div>
        <div class="var-seek"><button type="button" data-do="roll" aria-label="Ferma l’azione">${icon('pause')}</button><input type="range" min="${FROM}" max="${TO}" step=".01" value="${FROM}" aria-label="Momento dell’azione"></div>
      </div>
      <div class="var-cards">
        <p class="var-hurry" hidden>Arbitro, allora?</p>
        <button type="button" data-verdict="red">Rosso<small>Mancanza di palle</small></button>
        <button type="button" data-verdict="yellow">Giallo<small>Simulazione</small></button>
        <button type="button" data-verdict="again">Si ripete<small>Torna in canoa</small></button>
      </div>
    </div>
  </section>
  <section class="var-verdict" hidden><div><i></i><div><h2></h2><p></p></div></div><div class="var-actions"><button type="button" data-do="close">Torna in spiaggia</button><button type="button" data-do="again">Rivedi tutto</button></div></section>
  <div class="var-wipe" aria-hidden="true"><b>VAR</b></div>`;

// The sign over the monitor
const sign = () => { const sheet = document.createElement('canvas'), pen = sheet.getContext('2d'); sheet.width = 512; sheet.height = 133; pen.fillStyle = '#0a1326'; pen.fillRect(0, 0, 512, 133); pen.fillStyle = '#f4e71d'; pen.font = '900 112px Geist, system-ui, sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText('VAR', 256, 73); return sheet; };
// The badge on the pocket of the referee
export const badge = () => {
  const sheet = document.createElement('canvas'), pen = sheet.getContext('2d'); sheet.width = sheet.height = 256;
  const shield = grow => { pen.beginPath(); pen.moveTo(128, 14 - grow); pen.quadraticCurveTo(180, 34 - grow, 226 + grow, 34 - grow); pen.quadraticCurveTo(236 + grow, 170, 128, 244 + grow); pen.quadraticCurveTo(20 - grow, 170, 30 - grow, 34 - grow); pen.quadraticCurveTo(76, 34 - grow, 128, 14 - grow); pen.closePath(); };
  shield(6); pen.fillStyle = '#0a1326'; pen.fill(); shield(-7); pen.fillStyle = '#fdfdf8'; pen.fill(); pen.save(); pen.clip(); pen.fillStyle = '#0a1326'; pen.fillRect(0, 0, 256, 88); pen.restore();
  pen.fillStyle = '#f4e71d'; pen.font = '900 37px Geist, system-ui, sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText('ARBITRO', 128, 64, 164);
  pen.translate(128, 156); pen.rotate(-.78); pen.fillStyle = '#e2231a'; // the wrench of his other job
  pen.fillRect(-10, -36, 20, 72); for (const s of [-1, 1]) { pen.beginPath(); pen.arc(0, s * 46, 25, 0, 7); pen.fill(); } pen.fillStyle = '#fdfdf8'; pen.beginPath(); pen.rect(-10, -76, 20, 34); pen.fill(); pen.beginPath(); pen.arc(0, 46, 10.5, 0, 7); pen.fill();
  return sheet;
};
const breath = () => new Promise(done => setTimeout(done, 0));

const build = async canvas => {
  const small = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
  const stage = createStage(canvas, { detail: small ? .8 : 1 });
  if (!stage) return null;
  await Promise.all([stage.take(url('cast.bin')), stage.beach('/assets/daniele/sabbia.webp'), document.fonts?.load('900 112px Geist').catch(() => {}), stage.compiled()]);
  stage.print('sign', sign());
  stage.print('badge', badge());
  stage.splash(drops); await breath();
  stage.tracks(...footprints()); await breath();
  stage.scenery(scenery());
  if (!stage.begin()) return null;
  // The first picture of each kind always takes long: it is drawn here, tiny and out of sight
  const tiny = { aspect: 1.6, width: 160, height: 100, spot: { x: 80, y: 50, metre: 20 } }, take = (id, t) => FILM.find(shot => shot.id === id).paint(t, tiny);
  stage.resize(160, 100); stage.resize(80, 50, 'tile'); stage.resize(768, 442, 'monitor');
  for (const picture of [[true, take('provaci', 1)], [true, take('tuffo', .8)], [true, take('linee', 4)], [false, watch(1, 7.6, 1.6), 'tile', [0, 0, 1, 1]], [false, watch(0, 7.2, 768 / 442), 'monitor'], [false, sentence('red', 6, tiny)]]) await stage.rehearse(...picture);
  return stage.lost() ? null : stage;
};

export const prepare = () => {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = url('replay.css');
  const styled = new Promise(done => { style.onload = style.onerror = done; setTimeout(done, 5000); });
  document.head.append(style);
  const flat = () => still.matches || !window.WebGL2RenderingContext;
  // One stage per show: the graphics memory goes back to the page as soon as the referee has left
  let set = null;
  const raise = () => { const canvas = document.createElement('canvas'); return { canvas, ready: flat() ? Promise.resolve(null) : build(canvas).catch(() => null) }; };
  set = raise();
  if (!flat()) rehearse();
  return { play: async options => { await styled; const { canvas, ready } = set || raise(); set = null; return show(canvas, ready, options); } };
};

// ---------- The show. Resolves to the decision, or null if the reader left before it ----------
const show = (canvas, ready, { spot, short, notes = {}, ending }) => new Promise(resolve => {
  const dialog = document.createElement('dialog');
  dialog.className = 'var';
  dialog.setAttribute('aria-label', 'Intervento del VAR');
  dialog.innerHTML = markup;
  const el = name => $(`.var-${name}`, dialog), picture = el('picture'), strip = el('strip'), label = el('label'), third = el('third'), chip = el('chip'), speed = el('speed'), stats = el('stats'), says = $('p', el('says')), review = el('review'), verdict = el('verdict'), tags = el('tags'), wipe = el('wipe'), clock = $('time', dialog), seek = $('input', dialog), hurry = el('hurry');
  // The page's own volume button, twice
  const volume = $('.bar .volume'), copy = volume.cloneNode(true);
  copy.addEventListener('click', event => { event.stopPropagation(); volume.click(); copy.setAttribute('aria-pressed', volume.getAttribute('aria-pressed')); });
  $('.var-tools', dialog).prepend(copy);
  if (short) $('.var-strip p', dialog).firstChild.textContent = 'Stessa azione, stesso risultato.';
  document.body.append(dialog);
  const bar = innerWidth - root.clientWidth; // where scrollbars take room, the page must not move when they go
  if (bar > 0) root.style.paddingRight = `${bar}px`;
  dialog.showModal();
  dialog.tabIndex = -1;
  dialog.focus({ preventScroll: true });
  root.classList.add('var-on');
  const sounds = openStadium();

  const state = { mode: 'film', t: 0, shot: null, kind: null, camera: 0, e: 7.2, rolling: true, paused: false, idle: 0, heat: 0, turn: .3, rise: 1.02, far: 10.5, spun: 1.45, high: .34, near: 7.6 };
  let stage, last, next, gone = false, width = 0, height = 0, heard = null, line = '', lines = [], pace = createPace(1.75, .6), ratio = 0, monitorAt = -1;
  const flat = () => stage === null;
  // Sounds promised to a moment of a shot: whoever skips or stops does not hear them later
  const promised = new Set(), after = (ms, act) => { const id = setTimeout(() => { promised.delete(id); if (!gone && !state.paused) act(); }, ms); promised.add(id); }, forget = () => { promised.forEach(clearTimeout); promised.clear(); };
  const open = made => { if (gone || stage !== undefined) return; stage = made; if (made) { picture.prepend(canvas); measure(true); } else flatten(); };
  ready.then(made => { if (gone || stage !== undefined) made?.drop(); else open(made); });
  setTimeout(() => open(null), 15000);
  const measure = force => {
    const w = dialog.clientWidth || innerWidth, h = dialog.clientHeight || innerHeight, r = pace(0);
    if (!force && w === width && h === height && r === ratio) return;
    width = w; height = h; ratio = r;
    if (stage) stage.resize(w * r, h * r);
    even();
  };

  // ---------- Words and labels ----------
  const put = (node, on) => { if (node.hidden === !on) return false; node.hidden = !on; return on; };
  // Two lines of the same length. Safari does not balance words that carry their own dark box
  const even = () => {
    const box = says.parentElement, set = more => { box.style.paddingInline = more ? `calc(var(--edge) + ${more}px)` : ''; }, rows = () => new Set([...says.getClientRects()].map(row => Math.round(row.top))).size;
    set(0); const many = rows(); if (many < 2) return;
    let low = 0, high = width * .3; for (let i = 0; i < 6; i++) { const middle = (low + high) / 2; set(middle); if (rows() > many) high = middle; else low = middle; }
    set(low);
  };
  const speak = (list, t) => {
    const found = list.find(([a, b]) => t >= a && t < b), [a, b, words, who = ''] = found || [0, 0, '', ''];
    if (words === line) return;
    line = words; says.textContent = words; says.className = who; even();
    if (words) { sounds.say(words, { seconds: b - a, who, heat: state.heat }); if (/^Mancanza/.test(words)) after(1300, () => sounds.laugh(1)); if (who === 'tu') sounds.pop(); }
  };
  const mark = (view, list) => {
    const wanted = stage && list ? list.filter(tag => tag.show > .01) : [];
    while (tags.children.length < wanted.length) tags.append(document.createElement('span'));
    [...tags.children].forEach((node, i) => {
      const tag = wanted[i]; node.hidden = !tag; if (!tag) return;
      const [x, y, far] = stage.project(view.camera, tag.at); if (node.textContent !== tag.text) node.textContent = tag.text; if (node.className !== tag.tone) node.className = tag.tone;
      node.style.opacity = far > 0 ? tag.show : 0; node.style.transform = `translate(${(clamp(x, .06, .94) * width).toFixed(1)}px, ${(clamp(y, .12, .86) * height).toFixed(1)}px) translate(-50%, -50%)`;
    });
  };
  const title = (name, words, note) => { if (!name) { label.hidden = true; return; } label.hidden = true; label.firstElementChild.textContent = name; label.lastElementChild.innerHTML = `${words}<small>${note}</small>`; void label.offsetWidth; label.hidden = false; };

  // ---------- What is heard: it follows the action, at the speed of the action ----------
  const listen = (e, passed) => {
    if (heard === null || Math.abs(e - heard) > .5 || e <= heard) { heard = e; return; }
    const rate = clamp((e - heard) / Math.max(.001, passed), .15, 1.2), over = at => heard < at && at <= e;
    if (over(WHEN.jump)) sounds.swing();
    if (over(WHEN.entry)) { sounds.plunge(rate); sounds.ooh(rate < .8 ? .5 : 1); }
    for (const at of STROKES) if (over(at)) notes.splash?.(.32 * rate);
    for (const at of STEPS) if (over(at)) notes.step?.(.5 * rate);
    heard = e;
  };

  // ---------- The film ----------
  const enter = shot => {
    forget(); state.shot = shot; heard = null;
    dialog.dataset.shot = shot.id;
    strip.classList.toggle('is-out', !['pagina', 'fermo'].includes(shot.id));
    if (shot.replay !== undefined) title(`Telecamera ${shot.replay + 1}`, NAMES[shot.replay][0], shot.slow < 1 ? `${NAMES[shot.replay][1]}, al rallentatore` : NAMES[shot.replay][1]); else if (shot.board) title('VAR', shot.board, 'ricostruzione in 3D'); else title();
    [third, chip, stats, speed].forEach(node => { node.hidden = true; });
    if (shot.third) { third.classList.toggle('is-viola', shot.id === 'arrivo'); third.firstElementChild.textContent = shot.third[2]; third.lastElementChild.textContent = shot.third[3]; }
    if (shot.chip) { $('em', chip).textContent = shot.chip[1]; chip.lastElementChild.textContent = shot.chip[2]; }
    put(el('tiles'), !!shot.tiles && !flat()); put(el('back'), !!shot.rewind); put(el('lines'), !!shot.rewind);
    sounds.under(shot.id === 'sotto');
    state.heat = HEAT[shot.id] ?? .35;
    sounds.excite(state.heat);
    if (shot.id === 'pagina') { sounds.whistle('stop'); sounds.boom(); }
    if (shot.rewind) sounds.rewind(3.2);
    if (shot.id === 'fuga') sounds.roar(.6);
    if (shot.id === 'riva') after(1250, () => sounds.whistle('short'));
    if (shot.id === 'sotto') sounds.bubbles(4);
    if (shot.id === 'linee') { after(700, () => sounds.draw()); after(1700, () => sounds.draw()); after(3100, () => sounds.pop(1.3)); }
    if (shot.id === 'distanze') { sounds.draw(); after(3100, () => sounds.draw()); }
    if (shot.id === 'numeri') [0, 1, 2, 3].forEach(i => after(350 + i * 420, () => sounds.pop(1 + i * .12)));
    if (flat()) photograph(shot.id);
  };
  const sweep = () => { wipe.classList.remove('is-on'); void wipe.offsetWidth; wipe.classList.add('is-on'); sounds.swoosh(); };
  let swept = null;
  const film = () => (flat() ? ALBUM : short ? FILM.slice(0, 2) : FILM);
  const duration = () => { const list = film(), end = list.at(-1); return end.from + end.span; };
  const roll = passed => {
    // The page stays still under the strip until everything is ready
    const waits = stage === undefined && state.t >= FILM[0].span - .1;
    if (!waits) state.t += passed;
    if (state.t >= duration()) return decide();
    const list = film(), index = Math.max(0, list.findLastIndex(shot => state.t >= shot.from)), shot = list[index], coming = list[index + 1], t = state.t - shot.from;
    if (coming?.wipe && !flat() && swept !== coming.id && state.t > coming.from - .36) { swept = coming.id; sweep(); }
    if (!coming && !flat() && swept !== 'review' && state.t > duration() - .2) swept = 'review';
    if (shot !== state.shot) enter(shot);
    speak(shot.say || [], t);
    if (shot.third) put(third, t > shot.third[0] && t < shot.third[1]);
    if (shot.chip) put(chip, t > shot.chip[0]);
    if (shot.stats) put(stats, t > .35);
    const e = shot.e ? shot.e(t) : TO;
    clock.textContent = time(e);
    if (shot.bare) return;
    picture.style.opacity = shot.id === 'fermo' ? smooth(part(t, 0, .4)) : 1;
    if (flat() || !stage) return;
    listen(e, passed);
    const aspect = width / height;
    if (shot.speed) { put(speed, e > WHEN.sprint); speed.firstElementChild.textContent = `${decimal(Math.max(0, (where(e)[2] - where(e + .08)[2]) / .08 * 3.6), 1)} km/h`; }
    if (shot.tiles) { stage.resize(width * ratio / 2, height * ratio / 2, 'tile'); for (let i = 0; i < 4; i++) stage.draw(watch(i, e, aspect), 'tile', [i % 2 / 2, i < 2 ? .5 : 0, .5, .5]); mark(null, null); return; }
    if (shot.monitor || shot.id === 'arbitro') { state.e = shot.monitor ? shot.monitor(t) : WHEN.dare + (t * .8) % 5; air(state.e); }
    const view = shot.paint(t, { aspect, spot: spot || { x: width / 2, y: height * .56, metre: 97 }, width, height });
    stage.draw(view);
    mark(view, shot.tags?.(t));
  };
  // The picture on the monitor changes at the pace of a television
  const air = e => { if (Math.abs(e - monitorAt) < .012) return; monitorAt = e; const fine = width < height ? 1.5 : 1; stage.resize(768 * fine, 442 * fine, 'monitor'); stage.draw(watch(0, e, 768 / 442, { turn: .3, rise: 1.02, far: 10.5 }), 'monitor'); }; // tall screens end up closer to it
  const time = e => { const all = 15 * 60 + 8 + Math.max(0, e); return `${Math.floor(all / 60)}:${String(Math.floor(all % 60)).padStart(2, '0')}`; };

  // ---------- The decision ----------
  const decide = () => {
    forget(); state.mode = 'review'; dialog.dataset.mode = 'review'; dialog.dataset.camera = 0; state.idle = 0; state.shot = null; heard = null;
    title(); speak([], 0); mark(null, null);
    [third, chip, stats, speed, el('tiles'), el('back'), el('lines')].forEach(node => { node.hidden = true; });
    strip.classList.add('is-out'); picture.style.opacity = 1; $('[data-do="next"]', dialog).hidden = true; $('[data-do="pause"]', dialog).hidden = true;
    review.hidden = false; review.classList.remove('is-busy'); el('seek').hidden = flat();
    sounds.under(false); sounds.excite(.45);
    choose(0);
  };
  const busy = () => { review.classList.add('is-busy'); state.idle = 0; hurry.hidden = true; };
  const choose = index => {
    state.camera = index; dialog.dataset.camera = index; heard = null; state.idle = 0; hurry.hidden = true;
    $$('[data-camera]', review).forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    sounds.under(index === 2);
    el('seek').style.opacity = index === 4 ? .35 : 1; seek.disabled = index === 4;
    if (flat()) photograph(['drone', 'boa', 'sotto', 'viola', 'linee'][index]);
  };
  const look = passed => {
    state.idle += passed;
    if (state.idle > 16 && hurry.hidden) { hurry.hidden = false; sounds.boo(.7); sounds.clap(8); }
    if (flat()) return;
    const aspect = width / height;
    if (state.camera === 4) {
      const { items, boats, level } = scene(4.86);
      const view = { items, boats, level, rings: [], foams: [], time: 4.86 + tide, event: 4.86, centre: [0, .3, 22], radius: 6.4, virtual: [0, 22.3, 130, 1], ink: offside(9), camera: { ...FILM.find(shot => shot.id === 'linee').paint(9, { aspect }).camera, ...sphere([.1, .45, 22.3], state.spun, state.high, state.near) } }, up = lifted(view);
      stage.draw(up); mark(up, FILM.find(shot => shot.id === 'linee').tags(9)); return;
    }
    if (state.rolling) { state.e += passed * .62; if (state.e > TO) { state.e = FROM; heard = null; } listen(state.e, passed); }
    seek.value = state.e; seek.style.setProperty('--at', `${(100 * part(state.e, FROM, TO)).toFixed(1)}%`); clock.textContent = time(state.e);
    stage.draw(lifted(watch(state.camera, state.e, aspect, { turn: state.turn, rise: state.rise, far: state.far }))); mark(null, null);
  };
  // The desk takes the lower part of the screen: the action moves up, into what is left
  let space = 0;
  const lifted = view => { const wants = clamp(review.offsetTop / height || 1, .4, 1); space = space ? space + (wants - space) * .12 : wants; const free = space, { camera } = view; return { ...view, camera: { ...camera, fov: 2 * Math.atan(Math.tan(camera.fov / 2) / Math.min(1, free * .98)), shift: [width > height ? .1 : 0, (1 - free) * .92] } }; };
  const sphere = (target, turn, rise, far) => ({ eye: [target[0] + Math.sin(turn) * Math.cos(rise) * far, target[1] + Math.sin(rise) * far, target[2] + Math.cos(turn) * Math.cos(rise) * far], look: target, up: [-Math.sin(turn) * Math.sin(rise), Math.cos(rise), -Math.cos(turn) * Math.sin(rise)] });

  // ---------- The sentence ----------
  const announce = kind => {
    forget(); sounds.quiet();
    state.kind = kind; state.mode = 'sentence'; dialog.dataset.mode = 'sentence'; state.t = 0; swept = null; review.hidden = true;
    ['next', 'pause'].forEach(name => { $(`[data-do="${name}"]`, dialog).hidden = false; });
    $('[data-do="next"]', dialog).setAttribute('aria-label', 'Vai alla decisione');
    if (!flat()) sweep();
    sounds.under(false); sounds.excite(.8); state.heat = .8;
    const { head, note, colour } = VERDICTS[kind];
    $('h2', verdict).textContent = head; $('p', verdict).textContent = kind === 'again' ? `${note}.` : `Taljabini. ${note}.`; $('i', verdict).hidden = !colour; $('i', verdict).style.setProperty('--c', kind === 'red' ? 'var(--red)' : '#ffd21a');
    $('[data-do="close"]', verdict).textContent = kind === 'again' ? 'Torna in canoa' : 'Torna in spiaggia';
    clock.textContent = time(TO);
    if (flat()) photograph('parla'); else air(state.e = Math.max(state.e, .1));
  };
  const cues = [
    [ACT.stop, () => sounds.whistle('short')], [ACT.frame, () => sounds.draw()], [ACT.framed, () => sounds.excite(.25)], [ACT.pocket, () => sounds.excite(1)],
    [ACT.card - .1, () => { sounds.swing(); sounds.boom(); sounds.whistle('stop'); if (state.kind === 'red') { sounds.roar(1); sounds.horn(); } else if (state.kind === 'yellow') sounds.boo(.9); else { sounds.ooh(1); sounds.laugh(.8); } if (flat()) photograph({ red: 'rosso', yellow: 'giallo', again: 'ripete' }[state.kind]); }],
    [ACT.fall + 1.6, () => { if (state.kind !== 'yellow') { sounds.boom(); notes.step?.(1); } }],
  ];
  const judge = passed => {
    const before = state.t; state.t += passed;
    // A short wipe covers the way from the picture back to the beach
    const t = flat() ? state.t : Math.max(0, state.t - .36);
    const was = flat() ? before : Math.max(0, before - .36);
    for (const [at, act] of cues) if (was < at && t >= at) act();
    speak(VERDICTS[state.kind].words, t);
    if (t >= JUDGED && verdict.hidden) { verdict.hidden = false; sounds.excite(.3); $('[data-do="next"]', dialog).hidden = $('[data-do="pause"]', dialog).hidden = true; }
    if (flat()) return;
    if (state.t < .36) { if (state.camera === 4) return; stage.draw(watch(state.camera, state.e, width / height, { turn: state.turn, rise: state.rise, far: state.far })); return; }
    const view = sentence(state.kind, Math.min(t, JUDGED + 30), { aspect: width / height });
    stage.draw(view); mark(null, null);
  };

  // ---------- Without 3D, or for who prefers still pictures: the same story in photographs ----------
  const ALBUM = [];
  const flatten = () => {
    let from = FILM[0].span; ALBUM.push(FILM[0]);
    for (const shot of FILM) if (['arrivo', 'provaci', 'tuffo', 'drone', 'boa', 'sotto', 'viola', 'linee', 'distanze', 'numeri', 'arbitro'].includes(shot.id)) { ALBUM.push({ ...shot, from, wipe: false, e: shot.e && (t => shot.e(t)) }); from += shot.span; }
    dialog.classList.add('is-flat'); el('tools').querySelector('[data-do="pause"]').hidden = false;
  };
  const photograph = id => {
    if (id === 'pagina') return;
    let image = $(`img[data-id="${id}"]`, picture);
    if (!image) { image = new Image(); image.alt = ''; image.dataset.id = id; image.src = url(`foto/${id}${matchMedia('(max-aspect-ratio: 9/10)').matches ? '-v' : ''}.webp`); picture.append(image); }
    image.decode().catch(() => {}).then(() => { $$('img', picture).forEach(other => other.classList.toggle('is-on', other === image)); });
  };

  // ---------- Hands on ----------
  const pause = (value = !state.paused) => { state.paused = value; dialog.classList.toggle('is-paused', value); const button = $('[data-do="pause"]', dialog); button.innerHTML = icon(value ? 'play' : 'pause'); button.setAttribute('aria-label', value ? 'Riprendi' : 'Pausa'); sounds.hold(value); };
  const restart = () => { sounds.quiet(); short = false; verdict.hidden = true; swept = null; state.mode = 'film'; dialog.dataset.mode = 'film'; state.shot = null; state.kind = null; state.t = film()[1].from; ['next', 'pause'].forEach(name => { $(`[data-do="${name}"]`, dialog).hidden = false; }); $('[data-do="next"]', dialog).setAttribute('aria-label', 'Vai al monitor'); spot = null; };
  const act = {
    pause, again: restart,
    next() { pause(false); forget(); sounds.quiet(); if (state.mode === 'film') { if (stage === undefined) return; decide(); } else if (state.mode === 'sentence') state.t = Math.max(state.t, state.t < ACT.speak ? ACT.speak + .3 : JUDGED + .3); },
    roll() { state.rolling = !state.rolling; const button = $('[data-do="roll"]', dialog); button.innerHTML = icon(state.rolling ? 'pause' : 'play'); button.setAttribute('aria-label', state.rolling ? 'Ferma l’azione' : 'Fai ripartire l’azione'); },
    close: () => leave(),
  };
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button) return;
    if (button.dataset.do) act[button.dataset.do](); else if (button.dataset.camera) { sounds.pop(1 + button.dataset.camera * .08); choose(+button.dataset.camera); busy(); } else if (button.dataset.verdict) announce(button.dataset.verdict);
  });
  seek.addEventListener('input', () => { state.e = +seek.value; busy(); if (state.rolling) act.roll(); heard = null; });
  let held = null;
  picture.addEventListener('pointerdown', event => { if (state.mode !== 'review') return; held = [event.clientX, event.clientY]; busy(); picture.setPointerCapture?.(event.pointerId); picture.classList.add('is-held'); });
  picture.addEventListener('pointermove', event => {
    if (!held) return; const x = event.clientX - held[0], y = event.clientY - held[1]; held = [event.clientX, event.clientY]; state.idle = 0;
    if (state.camera === 4) { state.spun -= x * .005; state.high = clamp(state.high + y * .004, .08, 1.5); } else if (state.camera === 0) { state.turn -= x * .006; state.rise = clamp(state.rise + y * .005, .14, 1.5); }
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => picture.addEventListener(name, () => { held = null; picture.classList.remove('is-held'); }));
  picture.addEventListener('wheel', event => { if (state.mode !== 'review') return; const k = Math.exp(clamp(event.deltaY, -60, 60) * .002); if (state.camera === 4) state.near = clamp(state.near * k, 4, 24); else state.far = clamp(state.far * k, 4.5, 22); }, { passive: true });
  dialog.addEventListener('keydown', event => {
    if (event.target.matches('button, input') && event.key !== 'Escape') return;
    if (event.key === ' ') { event.preventDefault(); if (state.mode === 'review') act.roll(); else pause(); }
    if (state.mode === 'film' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft') && stage !== undefined) { const list = film(), i = list.indexOf(state.shot); swept = null; sounds.quiet(); state.t = list[clamp(i + (event.key === 'ArrowRight' ? 1 : -1), 1, list.length - 1)].from; }
  });
  ['wheel', 'touchmove'].forEach(name => dialog.addEventListener(name, event => { if (event.cancelable) event.preventDefault(); }, { passive: false }));
  dialog.addEventListener('cancel', event => { event.preventDefault(); leave(); });

  // ---------- Frame by frame ----------
  const step = now => {
    if (gone) return;
    next = requestAnimationFrame(step);
    const passed = last ? Math.min(.1, (now - last) / 1000) : 0; last = now;
    if (document.hidden) return;
    if (stage?.lost()) { stage = null; canvas.remove(); flatten(); state.t = ALBUM.find(shot => shot.from >= Math.min(state.t, 20))?.from ?? 0; state.shot = null; }
    pace(passed); measure(); sounds.check();
    if (state.paused) return;
    if (state.mode === 'film') roll(passed); else if (state.mode === 'review') look(passed); else judge(passed);
  };
  next = requestAnimationFrame(step);
  const leave = () => {
    if (gone) return; gone = true; forget(); cancelAnimationFrame(next);
    const top = scrollY;
    ending?.(); sounds.close(.7); dialog.classList.add('is-leaving');
    setTimeout(() => { dialog.close(); dialog.remove(); root.classList.remove('var-on'); root.style.paddingRight = ''; if (scrollY !== top) jump(top); stage?.drop(); resolve(state.kind); }, still.matches ? 0 : 520);
  };
});
