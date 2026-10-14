/* Shared progressive motion. Native DOM stays readable without this enhancement. */
(() => {
  'use strict';
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const precise = matchMedia('(hover: hover) and (pointer: fine)');
  const forced = matchMedia('(forced-colors: active)');
  const tokens = getComputedStyle(root);
  const duration = parseFloat(tokens.getPropertyValue('--motion-enter')) || 480;
  const ease = tokens.getPropertyValue('--motion-ease').trim() || 'ease-out';
  const activeAnimations = new Map();
  const seen = new WeakSet();
  let observer;
  let pointerFrame = 0;
  let scrollFrame = 0;
  let activeSurface = null;
  let point = null;
  const surfaces = [...document.querySelectorAll('.project-surface, .solution-stage')];
  surfaces.forEach(surface => surface.classList.add('motion-surface'));
  document.querySelectorAll('.solution-stage').forEach(surface => surface.classList.add('motion-depth'));

  function clearPointer() {
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    if (activeSurface) {
      activeSurface.classList.remove('is-lit');
      ['--light-x', '--light-y', '--surface-rx', '--surface-ry'].forEach(property => activeSurface.style.removeProperty(property));
    }
    activeSurface = null;
    point = null;
  }

  function paintPointer() {
    pointerFrame = 0;
    if (!activeSurface || !point || reduced.matches || forced.matches || document.hidden) return;
    const rect = activeSurface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(1, (point.x - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (point.y - rect.top) / rect.height));
    activeSurface.style.setProperty('--light-x', `${(x * 100).toFixed(2)}%`);
    activeSurface.style.setProperty('--light-y', `${(y * 100).toFixed(2)}%`);
    activeSurface.style.setProperty('--surface-rx', `${((.5 - y) * 3).toFixed(2)}deg`);
    activeSurface.style.setProperty('--surface-ry', `${((x - .5) * 3).toFixed(2)}deg`);
    activeSurface.classList.add('is-lit');
  }

  document.addEventListener('pointermove', event => {
    if (!precise.matches || reduced.matches || forced.matches || event.pointerType === 'touch' || document.hidden) return;
    const surface = event.target.closest?.('.motion-surface');
    if (surface !== activeSurface) { clearPointer(); activeSurface = surface; }
    if (!surface) return;
    point = { x: event.clientX, y: event.clientY };
    if (!pointerFrame) pointerFrame = requestAnimationFrame(paintPointer);
  }, { passive: true });
  document.addEventListener('pointerout', event => {
    if (activeSurface && (!event.relatedTarget || !activeSurface.contains(event.relatedTarget))) clearPointer();
  }, { passive: true });
  document.addEventListener('pointercancel', clearPointer, { passive: true });

  function updatePosition() {
    scrollFrame = 0;
    if (document.hidden) return;
    header?.classList.toggle('is-scrolled', scrollY > 18);
    const distance = Math.max(0, root.scrollHeight - innerHeight);
    const progress = distance > 0 ? Math.min(1, Math.max(0, scrollY / distance)) : 0;
    header?.style.setProperty('--reading-progress', progress.toFixed(4));
  }
  function schedulePosition() {
    if (!scrollFrame && !document.hidden) scrollFrame = requestAnimationFrame(updatePosition);
  }
  window.addEventListener('scroll', () => { clearPointer(); schedulePosition(); }, { passive: true });
  window.addEventListener('resize', () => { clearPointer(); schedulePosition(); }, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(schedulePosition).observe(document.body);

  function finishAnimations() {
    activeAnimations.forEach(animation => animation.cancel());
    activeAnimations.clear();
  }
  function reveal(element, delay) {
    seen.add(element);
    if (element.contains(document.activeElement) || !element.animate) return;
    const distance = innerWidth <= 760 ? 8 : 16;
    const animation = element.animate([
      { opacity: .25, translate: `0 ${distance}px` },
      { opacity: 1, translate: '0 0' }
    ], { duration, delay, easing: ease, fill: 'backwards' });
    activeAnimations.set(element, animation);
    const release = () => activeAnimations.delete(element);
    animation.onfinish = release;
    animation.oncancel = release;
  }
  const candidateSelector = 'main h1, main h2, .hero-actions, .studio-intro .intro-copy, .solution-stage, .project, .feature-grid > article, .resource-grid > article, .web-type-grid > article, .about-values > article, .process-rail > article, .booking-steps > article, .plan-card, .price-card, .founder-card';
  const candidates = [...document.querySelectorAll(candidateSelector)].filter(element =>
    !element.closest('.legal-page, form, .cookie-banner') &&
    !element.parentElement.closest(candidateSelector)
  );
  function configureMotion() {
    observer?.disconnect();
    clearPointer();
    finishAnimations();
    if (reduced.matches || forced.matches || !('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(entries => {
      let order = 0;
      entries.forEach(entry => {
        if (!entry.isIntersecting || document.hidden) return;
        observer.unobserve(entry.target);
        if (seen.has(entry.target)) return;
        reveal(entry.target, Math.min(order++ * 45, 140));
      });
    }, { threshold: .06, rootMargin: '0px 0px -24px 0px' });
    candidates.forEach(element => { if (!seen.has(element)) observer.observe(element); });
  }
  // Keyboard navigation and locale changes must never wait for an entrance effect.
  document.addEventListener('focusin', event => {
    clearPointer();
    activeAnimations.forEach((animation, element) => {
      if (element.contains(event.target)) { animation.cancel(); activeAnimations.delete(element); }
    });
  });
  window.addEventListener('lumisland:locale', () => { finishAnimations(); schedulePosition(); });
  reduced.addEventListener('change', configureMotion);
  forced.addEventListener('change', configureMotion);
  precise.addEventListener('change', clearPointer);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearPointer(); finishAnimations(); cancelAnimationFrame(scrollFrame); scrollFrame = 0; }
    else { configureMotion(); schedulePosition(); }
  });
  window.addEventListener('pagehide', () => { clearPointer(); finishAnimations(); observer?.disconnect(); cancelAnimationFrame(scrollFrame); scrollFrame = 0; });
  window.addEventListener('pageshow', () => { configureMotion(); schedulePosition(); });
  configureMotion();
  updatePosition();
})();
