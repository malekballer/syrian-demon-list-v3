import { createSpring } from './liquent-spring';
import { createOptics } from './optics';

export function startLiquidGlass() {
  const body = document.body;
  const controller = new AbortController();
  const { signal } = controller;
  const optics = createOptics();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = matchMedia('(prefers-contrast: more), (forced-colors: active)');
  const cores = navigator.hardwareConcurrency;
  const memory = navigator.deviceMemory;
  const limited = cores <= 2 || memory <= 2 || navigator.connection?.saveData;
  let slow = false;

  function quality() {
    const solid = contrast.matches;
    body.toggleAttribute('data-solid', solid);
    body.toggleAttribute('data-simple', solid || limited || slow || !CSS.supports('filter', 'url("#x")'));
    body.toggleAttribute('data-economy', cores <= 4 || memory <= 4);
    optics.schedule();
  }
  contrast.addEventListener('change', quality, { signal });
  quality();

  const nav = document.querySelector('header .desktop-nav');
  const tab = document.createElement('span');
  tab.dataset.liquidTab = '';
  tab.setAttribute('aria-hidden', 'true');
  tab.hidden = true;
  nav?.append(tab);
  let center = 0;
  let width = 1;
  let stretch = 1;
  let lastLink;
  function renderTab() {
    tab.style.width = Math.max(1, width) + 'px';
    tab.style.transform = 'translate3d(' + (center - width / 2) + 'px,-50%,0) scale(' + stretch + ',' + (1 - (stretch - 1) * .45) + ')';
  }
  const slide = createSpring(0, 410, 36, value => { center = value; renderTab(); });
  const span = createSpring(1, 390, 34, value => { width = value; renderTab(); });
  const pull = createSpring(1, 340, 27, value => { stretch = value; renderTab(); });
  function move(link, instant = false) {
    tab.hidden = !link;
    if (!link) return;
    const nextWidth = link.offsetWidth;
    const nextCenter = link.offsetLeft + nextWidth / 2;
    if (lastLink !== link && !instant) pull.set(1, false, Math.min(4, Math.abs(center - nextCenter) / 46));
    lastLink = link;
    slide.set(nextCenter, instant);
    span.set(nextWidth, instant);
  }
  const reset = () => move(nav?.querySelector('a.active'));
  const navChanges = new MutationObserver(reset);
  let navFrame = 0;
  const navSize = new ResizeObserver(() => {
    cancelAnimationFrame(navFrame);
    navFrame = requestAnimationFrame(() => move(nav.querySelector('a.active'), true));
  });
  if (nav) {
    navSize.observe(nav);
    navChanges.observe(nav, { attributes: true, attributeFilter: ['class'], subtree: true });
    for (const name of ['pointerover', 'focusin']) {
      nav.addEventListener(name, event => {
        const link = event.target.closest('a');
        if (link) move(link);
      }, { signal });
    }
    for (const name of ['pointerleave', 'focusout']) nav.addEventListener(name, reset, { signal });
    move(nav.querySelector('a.active'), true);
  }

  let imageNode;
  const samples = new Map();
  const controls = 'button:not(:disabled),.syrian-cta,.editor-card,.stat-pill,.drawer-link,.info-page__button';
  function sampleArtwork() {
    const hero = document.querySelector('.hero-bg');
    if (!hero || hero === imageNode || body.hasAttribute('data-simple')) return;
    imageNode = hero;
    const url = hero.style.backgroundImage.split(/["']/)[1];
    if (!url?.startsWith('https://raw.githubusercontent.com/')) return;
    function apply(light) {
      if (signal.aborted || !hero.isConnected) return;
      hero.parentElement.style.setProperty('--art-shade', (.24 + .49 * light).toFixed(2));
      hero.parentElement.style.setProperty('--art-blur', (2 + light * 7).toFixed(1) + 'px');
    }
    if (samples.has(url)) return apply(samples.get(url));
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (signal.aborted || !hero.isConnected) return;
      const canvas = document.createElement('canvas');
      canvas.width = 12;
      canvas.height = 6;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(image, 0, 0, 12, 6);
      const pixels = context.getImageData(0, 0, 12, 6).data;
      const luminance = [];
      for (let i = 0; i < pixels.length; i += 4) {
        luminance.push((pixels[i] * .213 + pixels[i + 1] * .715 + pixels[i + 2] * .072) / 255);
      }
      const light = luminance.sort((a, b) => a - b)[56];
      if (samples.size >= 32) samples.delete(samples.keys().next().value);
      samples.set(url, light);
      apply(light);
    };
    image.src = url;
  }

  const presses = new Map();
  let pressed;
  function release() {
    pressed?.set(1, false, .68);
    pressed = undefined;
  }
  document.addEventListener('pointerdown', event => {
    if (reducedMotion.matches || event.button !== 0) return;
    const node = event.target.closest('[data-run-row]') || event.target.closest(controls);
    if (!node) return;
    release();
    let spring = presses.get(node);
    if (!spring) {
      spring = createSpring(1, 490, 30, value => {
        if (value === 1) {
          node.style.removeProperty('--lg-press');
          node.removeAttribute('data-lg-press');
          presses.delete(node);
        } else {
          node.setAttribute('data-lg-press', '');
          node.style.setProperty('--lg-press', value + ' ' + (1 + (value - 1) * 1.35));
        }
      });
      presses.set(node, spring);
    }
    pressed = spring;
    pressed.set(.964, false, -.9);
  }, { signal });
  for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, release, { signal });

  let highlighted;
  let pointer;
  const surfaces = controls + ',header.dark,.hero-level-card,.admin-hero,.search-bar';
  function clearHighlight() {
    pointer = undefined;
    if (!highlighted) return;
    highlighted.style.removeProperty('--x');
    highlighted.style.removeProperty('--y');
    highlighted = undefined;
  }
  window.addEventListener('blur', clearHighlight, { signal });
  document.addEventListener('visibilitychange', clearHighlight, { signal });
  document.addEventListener('pointercancel', clearHighlight, { signal });
  document.addEventListener('pointerout', event => {
    const current = highlighted || pointer?.target.closest(surfaces);
    if (current && (!(event.relatedTarget instanceof Node) || !current.contains(event.relatedTarget))) clearHighlight();
  }, { signal, passive:true });
  let scroll = 0;
  let frame = 0;
  let delayCount = 0;
  function draw() {
    if (frame || reducedMotion.matches || body.hasAttribute('data-simple')) return;
    const requested = performance.now();
    frame = requestAnimationFrame(() => {
      frame = 0;
      delayCount = performance.now() - requested > 32 ? delayCount + 1 : Math.max(0, delayCount - 1);
      if (delayCount > 12) {
        slow = true;
        quality();
      }
      const surface = pointer?.target.closest(surfaces);
      const point = pointer;
      if (highlighted && highlighted !== surface) clearHighlight();
      if (surface?.isConnected) {
        highlighted = surface;
        const rect = surface.getBoundingClientRect();
        surface.style.setProperty('--x', Math.round(point.clientX - rect.left) + 'px');
        surface.style.setProperty('--y', Math.round(point.clientY - rect.top) + 'px');
      }
      if (scroll && nav) nav.closest('header')?.style.setProperty('--glint', Math.round(50 + 43 * Math.sin(scroll / 450)) + '%');
      pointer = undefined;
      scroll = 0;
    });
  }
  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !body.hasAttribute('data-simple') && !reducedMotion.matches) { pointer = event; draw(); }
  }, { signal, passive: true });
  document.addEventListener('scroll', event => {
    clearHighlight();
    if (event.target !== document) return;
    scroll = window.scrollY + 1;
    draw();
  }, { signal, passive: true, capture: true });
  for (const name of ['pointerover', 'pointerout']) {
    document.addEventListener(name, event => {
      const row = event.target.closest('.list td.level button');
      if (row && (!(event.relatedTarget instanceof Node) || !row.contains(event.relatedTarget))) optics.schedule();
    }, { signal });
  }

  const relevant = '.hero-bg,.mobile-tab-switcher,.search-bar,.list,.stat-pill,.roulette-card';
  const content = new MutationObserver(records => {
    const changed = records.some(record => record.type === 'attributes' ||
      [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (node.matches(relevant) || node.querySelector(relevant))
      ));
    if (changed) {
      optics.schedule();
      sampleArtwork();
    }
  });
  content.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  sampleArtwork();

  return () => {
    clearHighlight();
    controller.abort();
    content.disconnect();
    navSize.disconnect();
    navChanges.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(navFrame);
    [slide, span, pull].forEach(spring => spring.stop());
    for (const [node, spring] of presses) {
      spring.stop();
      node.style.removeProperty('--lg-press');
      node.removeAttribute('data-lg-press');
    }
    tab.remove();
    optics.dispose();
    for (const attr of ['data-solid', 'data-simple', 'data-economy']) body.removeAttribute(attr);
  };
}
