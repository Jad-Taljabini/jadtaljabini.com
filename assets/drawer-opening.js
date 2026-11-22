(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.querySelector('.drawer-opening');
  const navigation = performance.getEntriesByType('navigation')[0];
  if (typeof dialog.showModal !== 'function' || !dialog.animate) return;

  // Remember the first home visit before playback, even if the visitor leaves mid-intro.
  const seenKey = 'objectDrawerIntroSeen';
  try {
    if (localStorage.getItem(seenKey) === '1') return;
    localStorage.setItem(seenKey, '1');
  } catch {
    // When the browser cannot remember the visit, keep navigation immediate.
    return;
  }
  const returningFromSite = document.referrer && new URL(document.referrer).origin === location.origin;
  if (location.hash || navigation?.type === 'back_forward' || returningFromSite || motion.matches) return;

  const prints = dialog.querySelector('.opening-prints');
  const pictures = ['beacon-print', 'game-stones-print', 'water-glass-print', 'room-key'];
  for (const picture of pictures) {
    const frame = document.createElement('div');
    frame.className = 'opening-print';
    const image = new Image();
    image.alt = '';
    image.src = 'assets/objects/' + picture + '.jpg';
    frame.append(image);
    prints.append(frame);
  }

  let delivery;
  let finishTimer;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  function finish() {
    clearTimeout(delivery);
    clearTimeout(finishTimer);
    listeners.abort();
    if (dialog.open) dialog.close();
    dialog.remove();
  }

  // Move the key from the open drawer into the actual print on the page.
  function fileKey() {
    const key = prints.lastElementChild;
    const hero = document.querySelector('[data-object="hostario"] .print-front img');
    const photo = hero.getBoundingClientRect();
    const target = photo.top < innerHeight * .76 && photo.bottom > 0
      ? hero : document.querySelector('[data-select="hostario"] img');
    const end = target.getBoundingClientRect();
    const start = key.getBoundingClientRect();
    const width = key.offsetWidth;
    const height = key.offsetHeight;
    const angle = getComputedStyle(key).getPropertyValue('--angle');
    const endAngle = target === hero ? '-2deg' : '0deg';
    function pose(rect, rotation, scaleX, scaleY) {
      return 'translate(' + (rect.left + rect.width / 2) + 'px,' + (rect.top + rect.height / 2) + 'px) ' +
        'rotate(' + rotation + ') scale(' + scaleX + ',' + scaleY + ') translate(-50%,-50%)';
    }
    key.setAttribute('aria-hidden', 'true');
    key.className = 'opening-flight';
    key.style.width = width + 'px';
    dialog.append(key);
    dialog.classList.add('is-filing');
    const destination = pose(end, endAngle, target.offsetWidth / width, target.offsetHeight / height);
    key.animate([
      { transform: pose(start, angle, 1, 1), opacity: 1 },
      { transform: destination, opacity: 1, offset: .88 },
      { transform: destination, opacity: 0 }
    ], { duration: 780, easing: 'cubic-bezier(.48,.04,.23,1)', fill: 'forwards' });
  }

  dialog.addEventListener('cancel', finish, options);
  window.addEventListener('pagehide', finish, options);
  motion.addEventListener('change', finish, options);
  dialog.showModal();
  delivery = setTimeout(fileKey, 1620);
  finishTimer = setTimeout(finish, 2420);
})();
