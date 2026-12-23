// The third boarding pass. Everything in this directory is loaded on demand, from this site only.
import { $, $$, clamp, mix, part, smooth, still } from '../kit.js';

const url = file => new URL(file, import.meta.url).href;
const ramp = (t, from, to) => smooth(part(t, from, to));
const limit = (job, ms) => Promise.race([job, new Promise(done => setTimeout(() => done(null), ms))]);
const FIRST = -3.65;
// Shot, start time in seconds, background, location and screen-reader description.
const film = [
  ['malpensa', 0, 'terminal', 'Milano Malpensa', 'Daniele controlla il suo biglietto e corre al gate con il trolley giallo.'],
  ['imbarco', 9, 'apron', 'Imbarco', 'Daniele sale la scaletta, si gira e saluta.'],
  ['decollo', 16.5, 'apron', 'Decollo', 'Decolla il volo DN 003. Sulla fiancata c’è scritto Nicolia.'],
  ['cielo', 24, 'cielo', 'In volo', 'L’aereo vira sul mare. La camera entra dal finestrino.'],
  ['fila-12', 32, null, 'Fila 12', 'Tre biglietti per tre Daniele. Una turbolenza sveglia quello con il cappellino.'],
  ['costa', 48, 'costa', 'Barcellona', 'Si alza la tendina. Dal finestrino si vede la costa di Barcellona.'],
  ['atterraggio', 53, 'apron', 'El Prat', 'Le ruote toccano la pista di El Prat.'],
  ['barcellona', 58, 'piazza', 'Barcellona', 'Davanti alla Sagrada Família Daniele ti lancia un aeroplanino di carta.'],
];
// A short, still version for reduced motion and devices without a 3D context.
const album = [0,1,3,4,5,7].map((i,j)=>{
  const [id,,,label,description] = film[i];
  return [id,[0,2.42,4.18,9.3,14.7,18.3][j],id==='cielo'?'sorvolo':id,label,description];
});
const END = 67, SHORT = 20.4;
const board = word => [...word].map(c => '<i>' + c + '</i>').join('');
const markup = `
  <div class="dn-frame" aria-hidden="true">
    <div class="dn-still"></div>
    <canvas></canvas>
    <div class="dn-haze"></div>
    <div class="dn-window"><div><i></i></div></div>
    <div class="dn-glass"></div>
    <div class="dn-light"></div>
  </div>
  <div class="dn-intro">
    <div class="dn-code" aria-hidden="true">
      <span class="dn-board">${board('MXP')}</span>
      <svg viewBox="0 0 64 40"><path fill="currentColor" d="M56 18Q64 20 56 22L39 23 25 39H20L27 23 11 22 6 28H2L5 20 2 12H6L11 18 27 17 20 1H25L39 17Z"/></svg>
      <span class="dn-board">${board('BCN')}</span>
    </div>
    <h2>Mamma mia, vuoi davvero<br> andare in <em>Spagna, eh?</em></h2>
    <div class="dn-check mono">Volo DN 003 · Ultima chiamata</div>
  </div>
  <div class="dn-top">
    <div class="dn-tag mono"><b>DN 003</b><span></span></div>
    <div class="dn-tools">
      <button type="button" class="dn-pause" aria-label="Pausa"><svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>
      <button type="button" class="dn-exit" aria-label="Chiudi il volo"><svg viewBox="0 0 24 24"><path d="m5 5 14 14m0-14L5 19" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
    </div>
  </div>
  <div class="dn-cue" aria-live="polite"></div>
  <div class="dn-seats" aria-hidden="true" hidden>
    <span><b>12A</b>Il clima.</span><span><b>12B</b>Il basket.</span><span><b>12C</b>Halloween.</span>
  </div>
  <div class="dn-route">
    MXP<i><input type="range" min="0" max="67" value="0" step=".1" aria-label="Posizione nel volo"><b></b><svg viewBox="0 0 64 40"><path fill="currentColor" d="M56 18Q64 20 56 22L39 23 25 39H20L27 23 11 22 6 28H2L5 20 2 12H6L11 18 27 17 20 1H25L39 17Z"/></svg></i>BCN
  </div>
  <section class="dn-landed" hidden>
    <p>E il ritorno?</p>
    <div class="dn-board" aria-label="Vediamo">${board('VEDIAMO')}</div>
    <div class="dn-actions">
      <a class="btn btn-solid" href="${url('fila-12.webp')}" download="Saluti-da-tutti-e-tre.webp">Salva la cartolina</a>
      <button class="btn btn-line" type="button">Torna ai biglietti</button>
    </div>
  </section>
  <p class="sr-only dn-narrator" aria-live="polite"></p>`;

// A single effects track. Start, skip and suspension are tied to the same clock as the camera.
function ambience(file, muted) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const context = new Audio(), gain = context.createGain();
  gain.connect(context.destination);
  gain.gain.value = muted ? 0 : .88;
  let clip, time = FIRST, source, paused = false, started;
  function sync() {
    source?.stop();
    source = null;
    if (!clip || paused || time - FIRST >= clip.duration) return;
    source = context.createBufferSource();
    source.buffer = clip;
    source.connect(gain);
    started = context.currentTime - time;
    source.start(0, time - FIRST);
  }
  file.then(buffer => buffer && context.decodeAudioData(buffer.slice(0))).then(value => {
    if (context.state !== 'closed') { clip = value; sync(); }
  }).catch(() => {});
  const resume = () => context.resume().catch(() => {});
  resume();
  return {
    mute(value) { gain.gain.setTargetAtTime(value ? 0 : .88, context.currentTime, .02); if (!value) resume(); },
    update(t, hold) {
      const changed = hold !== paused || (!hold && source && Math.abs(context.currentTime - started - t) > .18);
      time = t;
      paused = hold;
      if (changed) sync();
    },
    end() { context.close().catch(() => {}); },
  };
}

export function prepare() {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = url('flight.css');
  const styled = new Promise(resolve => {
    style.onload = () => resolve(true);
    style.onerror = () => resolve(false);
  });
  document.head.append(style);
  const loadImage = async image => {
    try { await image.decode(); } catch {
      // Reassigning the source retries transient connection failures.
      image.src = image.src;
      await image.decode().catch(() => null);
    }
  };
  const store = new Map(), audio = new Map();
  function load(pictures, filename) {
    for (const name of new Set([...pictures.map(row=>row[2]),'fila-12'])) {
      if (!name || store.has(name)) continue;
      const image = new Image();
      image.alt = '';
      const vertical = name === 'malpensa' && matchMedia('(max-aspect-ratio: 4/5)').matches;
      image.src = url(name + (vertical ? '-verticale' : '') + '.webp');
      store.set(name,{image,ready:loadImage(image)});
    }
    if (!audio.has(filename)) {
      audio.set(filename,fetch(url(filename)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null));
    }
    return audio.get(filename);
  }
  const motion = !still.matches && !!window.WebGL2RenderingContext;
  const engine = motion ? import('./jet.js').catch(() => null) : null;
  const fx = motion ? load(film,'volo.m4a') : load(album,'volo-breve.m4a');
  return { async play(guest) {
    if (!await limit(styled, 5000)) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'dn-film';
    dialog.setAttribute('aria-label', 'Volo DN 003 da Milano Malpensa a Barcellona');
    dialog.innerHTML = markup;
    const photos = $('.dn-still', dialog);
    const volume = $('.bar .volume'), copy = volume.cloneNode(true);
    const muted = () => volume.getAttribute('aria-pressed') !== 'true';
    $('.dn-tools', dialog).prepend(copy);
    document.body.append(dialog);
    let sound, jet, done = false, flat = !motion;
    const canvas = $('canvas', dialog);
    const cleanup = new AbortController();
    try {
      dialog.showModal();
      document.documentElement.classList.add('dn-flying');
      // Create the audio context in the third tear's activation, even if the driver is still starting.
      let selectTrack;
      const track = new Promise(resolve => { selectTrack = resolve; });
      try { sound = ambience(track, muted()); } catch { /* Silent playback in restricted browsers. */ }
      copy.onclick = () => {
        volume.click();
        copy.setAttribute('aria-pressed', String(!muted()));
        sound?.mute(muted());
      };
      const mount = () => {
        for (const {image} of store.values()) {
          if (!image.isConnected) { image.hidden = true; photos.append(image); }
        }
      };
      const fallback = () => {
        if (done || dialog.classList.contains('dn-static')) return;
        flat = true;
        dialog.classList.add('dn-static');
        selectTrack(load(album,'volo-breve.m4a'));
        mount();
      };
      mount();
      canvas.addEventListener('webglcontextlost', fallback, { once: true, signal: cleanup.signal });
      const ready = limit(Promise.resolve(engine),5000).then(async module => {
        if (done) return;
        if (!module || !canvas.getContext('webgl2', { alpha:true, antialias:true })) return fallback();
        // Keep the title painted while the browser compiles the shaders.
        selectTrack(fx);
        await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve,0)));
        if (done) return;
        jet = module.aeroplane(canvas);
        jet.draw('malpensa',0,9,0,1);
      }).catch(fallback).then(() => Promise.all(Array.from(store.values(),value=>value.ready)));
      const draw = (...args) => {
        try { if (!flat) jet?.draw(...args); } catch { fallback(); }
      };
      await project(dialog, store, ready, sound, draw, () => flat, cleanup.signal, guest);
    } finally {
      done = true;
      cleanup.abort();
      dialog.close();
      dialog.remove();
      for (const {image} of store.values()) image.remove();
      document.documentElement.classList.remove('dn-flying');
      sound?.end();
      jet?.dispose();
    }
  } };
}

function project(dialog, images, ready, sound, draw, fallback, signal, guest) {
  const el = selector => $(selector, dialog);
  const frame = el('.dn-frame'), canvas = el('canvas'), intro = el('.dn-intro');
  const pause = el('.dn-pause'), cue = el('.dn-cue'), route = el('.dn-route');
  const tag = el('.dn-tag span'), end = el('.dn-landed'), narration = el('.dn-narrator');
  const light = el('.dn-light'), haze = el('.dn-haze'), pane = el('.dn-window'), glass = el('.dn-glass');
  const flaps = $$('.dn-code i', dialog), row = el('.dn-seats'), seats = $$('span', row);
  const slider = el('.dn-route input');
  let flat = fallback(), duration = flat ? SHORT : END, shots = flat ? album : film;
  let t = FIRST, last, next, running = true, loaded = false, bank = 0, roll = 0, shot = '';
  let width, height, portrait, moved = true, scrubbing = false, touched = -10, acting = null;
  const resize = () => {
    width = frame.clientWidth;
    height = frame.clientHeight;
    portrait = width / height < 1;
    moved = true;
    if (t >= duration && !end.hidden) render();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(frame);
  limit(ready, 8500).then(() => { loaded = true; });
  const hold = () => !running || scrubbing || document.hidden || (!loaded && t >= -.45);
  const toggle = () => {
    running = !running;
    pause.setAttribute('aria-label', running ? 'Pausa' : 'Riprendi');
    $('path', pause).setAttribute('d', running ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M6 3l15 9-15 9z');
    sound?.update(t, hold());
    dialog.classList.toggle('dn-paused', !running);
  };
  pause.onclick = toggle;
  slider.max = duration;
  slider.onpointerdown = () => { scrubbing = true; };
  const release = () => { scrubbing = false; };
  dialog.addEventListener('pointerup', release);
  dialog.addEventListener('pointercancel', release);
  slider.onchange = slider.onblur = release;
  slider.oninput = () => {
    t = Math.min(duration-.1, Number(slider.value));
    touched = t-10;
    moved = true;
  };
  document.addEventListener('visibilitychange', () => { last = undefined; sound?.update(t, hold()); }, { signal });
  dialog.addEventListener('keydown', event => {
    if (event.target === slider) return;
    if (event.key === ' ' && event.target === dialog) { event.preventDefault(); toggle(); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') roll = event.key === 'ArrowLeft' ? -1 : 1;
    if (event.key === 'ArrowUp' && !event.repeat) touched = t;
  });
  dialog.addEventListener('keyup', () => { roll = 0; });
  const steer = e => { roll = clamp((e.clientX / width - .5) * 2.4, -1, 1); };
  frame.onpointermove = steer;
  frame.onpointerdown = e => { steer(e); if(t-touched>.39) touched = t; };
  frame.onpointerup = frame.onpointercancel = frame.onpointerleave = () => { roll = 0; };

  // A camera cut, never stretching a face. In portrait three individual close-ups precede the group shot.
  const compose = (image, scale, x = .5, y = .5, fit = 0) => {
    const ratio = image.naturalWidth / image.naturalHeight || 1.5;
    const w = mix(Math.max(width, height * ratio), width, fit) * scale, h = w / ratio;
    const left = clamp(width * .5 - w * x, width - w, 0);
    const top = h < height ? (height - h) * .46 : clamp(height * .5 - h * y, height - h, 0);
    image.style.width = w + 'px';
    image.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
  };
  const start = () => {
    const elapsed = t - FIRST;
    intro.style.opacity = 1 - ramp(t, -.45, .05);
    if (!flat) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      flaps.forEach((f, index) => {
        const word = 'MXPBCN', wind = Math.max(0, elapsed - .32 - index * .085);
        const turn = Math.floor(wind * 16);
        const c = turn > 10 ? word[index] : alphabet[(turn * 5 + index) % 26];
        if (f.textContent !== c) f.textContent = c;
        f.style.transform = turn > 10 ? '' : 'rotateX(' + (wind * 16 % 1 * 72 - 36) + 'deg)';
      });
    }
  };
  function render() {
    if (t <= .1) start();
    if (t <= -.45) return;
    if (flat !== fallback()) {
      // If the graphics context goes away, continue at the corresponding still.
      flat = true;
      const i = film.findLastIndex(([id,a]) => t >= a);
      t = t < 0 ? t : album.findLast(([,a,,title]) => title === film[i][3])?.[1]
        ?? (t < 24 ? 4.18 : 18.3);
      duration = SHORT;
      slider.max = duration;
      shots = album;
      shot = '';
    }
    const index = Math.max(0,shots.findLastIndex(([,a]) => t >= a));
    const [id,from,picture,name,label] = shots[index], to = shots[index+1]?.[1] ?? duration;
    const image = images.get(picture)?.image;
    const local = Math.max(0,t-from), span = to-from, p = part(local,0,span);
    const changed = id !== shot;
    if (changed) {
      shot = id;
      dialog.dataset.shot = id;
      tag.textContent = name;
      narration.textContent = label;
      for(const entry of images.values()) entry.image.hidden = entry.image !== image;
      canvas.style.visibility = flat ? 'hidden' : 'visible';
      row.hidden = id !== 'fila-12';
      pane.hidden = glass.hidden = id !== 'costa' || flat;
      haze.hidden = id !== 'cielo' || flat;
      cue.textContent = '';
      cue.className = 'dn-cue';
      touched = -10;
    }
    if (t > .05) intro.hidden = true;
    const broken = image && image.complete && !image.naturalWidth;
    if (broken) image.hidden = true;
    frame.style.opacity = ramp(t, -.45, .32);
    route.style.setProperty('--along', 100 * part(t, 0, duration) + '%');
    if (!scrubbing) slider.value = Math.max(0,t);
    if (changed) slider.setAttribute('aria-valuetext', name);
    const heading = (line, a, b, hint=false) => {
      if (cue.textContent !== line) cue.textContent = line;
      cue.classList.toggle('dn-hint',hint);
      cue.style.opacity = ramp(local, a, a + .31) * (1 - ramp(local, b - .28, b));
    };
    if (flat) {
      if (image && !broken) compose(image,1,.5,id==='barcellona'?.26:.5,portrait && ['fila-12','cielo'].includes(id) ? 1:0);
      if (broken) {
        cue.textContent = label;
        cue.style.opacity = 1;
        cue.classList.add('dn-missing');
      }
      row.hidden = true;
      light.style.opacity = 0;
      return;
    }
    draw(id, local, span, bank, part(t-touched,0,id==='malpensa'?.69:1.04), acting);
    let glow = 0;
    if (id === 'malpensa') {
      compose(image, 1.21, .433+.153*p, .523);
      if (local < 3) heading('Malpensa', 0, 2.64);
      else if (local < 5.59) heading('Ultima chiamata', 3.61, 5.56, true);
      else heading('Tocca per saltare', 5.73, 8.53, true);
      glow = .26*ramp(p,.953,1);
    } else if (id === 'imbarco') {
      compose(image,1.235,.56-.128*p,.565-.116*p);
      glow = .26*(1-ramp(local,0,.285))+.63*ramp(p,.923,1);
    } else if (id === 'decollo' || id === 'atterraggio') {
      const up = id==='decollo';
      compose(image,1.428,up?.641-.275*p:.597-.241*p,up?.623-.254*p:.562+.015*p);
      glow = (up?.63:.36)*(1-ramp(local,0,.38))+.794*ramp(p,.919,1);
    } else if (id === 'cielo') {
      compose(image,1.237-.16*p,.6-.22*p,.58-.12*p);
      haze.style.transform = 'translateX(' + (p * 175 - 94) + '%)';
      heading('Trascina per virare', .61, 5.44, true);
      glow = .794*(1-ramp(local,0,.81));
      frame.style.opacity = 1-ramp(p,.956,1);
    } else if (id === 'fila-12') {
      frame.style.opacity = ramp(local,0,.29);
      row.style.opacity = ramp(local,8.52,9.23)*(1-ramp(local,14.01,14.66));
      seats.forEach((seat,i) => { seat.style.opacity = ramp(local,8.73+i*.26,9.08+i*.26); });
      if(local<2.96) heading('12A  ·  Tocca per svegliarlo',.12,2.9,true);
      else if(local<5.96) heading('12B  ·  Nicolia',3,5.91,true);
      else if(local<8.76) heading('12C  ·  Sempre Nicolia',6,8.676,true);
      else cue.style.opacity = 0;
      glow = ramp(local,15.51,15.821);
    } else if (id === 'costa') {
      compose(image, 1.32-.213*p, .35+.25*p,.45+.07*p);
      pane.style.setProperty('--open', 100*ramp(p,.01,.35) + '%');
      pane.style.transform = 'scale(' + (1 + 2.74 * ramp(p, .38, 1)) + ')';
      glass.style.opacity = 1-ramp(p,.63,1);
      glow = 1-ramp(local,0,.41)+.36*ramp(p,.909,1);
    } else {
      compose(image,1+.064*Math.sin(p*Math.PI),portrait?.34+.037*p:.508,.493);
      if (local < 3.22) heading('Barcellona',.13,3.21);
      else heading('Tocca per salutare',3.3,5.31,true);
      glow = .794*(1-ramp(local,0,.4))+.413*ramp(local,6.859,7.026)*(1-ramp(local,7.022,7.33));
    }
    light.style.opacity = glow;
  }
  return new Promise((resolve, reject) => {
    const finish = error => {
      cancelAnimationFrame(next);
      observer.disconnect();
      if (error) reject(error); else resolve();
    };
    dialog.oncancel = e => { e.preventDefault(); finish(); };
    el('.dn-exit').onclick = el('.dn-actions button').onclick = () => finish();
    let finished = false, rendered, settle = 0;
    const land = () => {
      end.hidden = false;
      pause.hidden = route.hidden = cue.hidden = true;
      const link = el('.dn-actions a'), photo = images.get('fila-12')?.image;
      if (photo?.naturalWidth) postcard(link, photo, signal);
      else link.hidden = true;
    };
    const tick = now => {
      const delta = last ? (now - last) / 1000 : 0;
      last = now;
      // Tolerate slow frames without repeatedly restarting the sound on software renderers.
      if (!hold() && !finished) t = Math.min(duration,t+Math.min(.8,delta));
      // Finish the wave behind the postcard buttons, then let the renderer go idle.
      if (finished && !flat && !document.hidden) {
        settle += Math.min(.8,delta);
        if (!acting) t = duration + Math.min(Math.floor(settle*24)/24, 5);
        else if (!acting.away) t = duration + settle;
      }
      if (!loaded) t = Math.min(t,-.45);
      if (!hold()) bank = mix(bank,roll,1-Math.exp(-7*delta));
      if (!finished) sound?.update(t,hold());
      if (moved || rendered !== t || fallback() !== flat) {
        moved = false;
        rendered = t;
        try { render(); } catch (error) { finish(error); return; }
      }
      if (t >= duration && !finished) {
        finished = true;
        const runaway = !flat && guest?.();
        if (runaway) {
          // He gets out by himself, then the card appears over an empty square.
          acting = {};
          runaway.escape({ dialog, acting, end: duration, land, seek: value => { t = value; moved = true; } }).then(() => { acting.still = true; });
        } else land();
      }
      if (!finished || (!flat && (acting ? !acting.still : settle<5))) next = requestAnimationFrame(tick);
    };
    next = requestAnimationFrame(tick);
  });
}

// A postcard from all three passengers. Never upload the picture or the date.
function postcard(link, photo, signal) {
  if (!photo.naturalWidth) return; // the button can still save the unframed picture
  const paper = document.createElement('canvas');
  paper.width = 1664; paper.height = 1344;
  const ctx = paper.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#fff6e2';
  ctx.fillRect(0, 0, paper.width, paper.height);
  ctx.save();
  ctx.translate(0, 1344);
  ctx.transform(1, 0, -.62, 1, 0, 0);
  for (let x = -30; x < 1664; x += 116) {
    ctx.fillStyle = '#b93820';
    ctx.fillRect(x, -18, 38, 18);
    ctx.fillStyle = '#164353';
    ctx.fillRect(x + 58, -18, 38, 18);
  }
  ctx.restore();
  ctx.drawImage(photo, 64, 64, 1536, 1024);
  ctx.fillStyle = '#143640';
  ctx.font = 'italic 86px Georgia, serif';
  ctx.fillText('Saluti da tutti e tre.', 70, 1207);
  ctx.font = 'bold 26px monospace';
  const date = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' });
  ctx.fillText('MILANO  →  BARCELLONA     /     ' + date.format(new Date()), 75, 1273);
  ctx.save();
  ctx.translate(1385, 1209);
  ctx.rotate(-.07);
  ctx.strokeStyle = ctx.fillStyle = '#b93820';
  ctx.lineWidth = 5;
  ctx.strokeRect(-199, -74, 398, 148);
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px monospace';
  ctx.fillText('DN 003 · BCN', 0, -6);
  ctx.font = 'bold 29px monospace';
  ctx.fillText('12A  /  12B  /  12C', 0, 43);
  ctx.restore();
  paper.toBlob(blob => {
    if (!blob || signal.aborted) return;
    const address = URL.createObjectURL(blob);
    link.href = address;
    link.download = 'Saluti-da-tutti-e-tre.jpg';
    signal.addEventListener('abort', () => URL.revokeObjectURL(address), { once: true });
  }, 'image/jpeg', .94);
}
