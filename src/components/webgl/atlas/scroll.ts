import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Dolly } from './dolly';

// CSS holds the stage in place. The native scrollbar, keyboard, trackpad and
// touch gestures all address the same take as the play button and range input.
export function createAtlasScroll(root: HTMLElement, seek: (fraction: number, time: number) => void, finished: () => void) {
  gsap.registerPlugin(ScrollTrigger);
  const track = root.querySelector<HTMLElement>('[data-track]')!;
  let distance = track.offsetHeight;
  const dolly = new Dolly();
  let destination = 0;
  let frame = 0, last = 0, written = -1;
  let sampling = false;
  let touching = false;
  const listeners = new AbortController();
  const passive = { passive: true, signal: listeners.signal };
  const touch = (e: TouchEvent) => { touching = e.touches.length === 1; };
  window.addEventListener('touchstart', touch, passive);
  window.addEventListener('touchend', touch, passive);
  window.addEventListener('touchcancel', touch, passive);

  function cancel() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    dolly.stop();
    root.removeAttribute('data-scrubbing');
  }

  function sample(now: number) {
    const dt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const beyond = window.scrollY > distance + window.innerHeight * .25;
    const settled = beyond || dolly.follow(destination, dt, touching, distance);
    if (beyond) dolly.stop(destination);
    // Schedule first so the next scroll sample supersedes any pending
    // camera blend in the viewer instead of drawing twice on the same tick.
    if (!settled) frame = requestAnimationFrame(sample);
    sampling = true;
    seek(dolly.position, now);
    sampling = false;
    if (settled) {
      cancel();
      finished();
    }
  }

  function scroll() {
    const y = Math.max(0, window.scrollY);
    if (Math.abs(y - written) < 1 || !distance || distance !== track.offsetHeight) return;
    written = -1;
    const position = Math.min(1, y / distance);
    if (position === destination && (frame || position === dolly.position)) return;
    destination = position;
    if (!frame) {
      root.dataset.scrubbing = '';
      frame = requestAnimationFrame(sample);
    }
  }

  // Explicit navigation should leave the reader at that chapter. Mark our
  // own scrolls so the delayed scroll event can't turn a click into a seek.
  function align(fraction: number) {
    if (sampling) return;
    cancel();
    dolly.stop(fraction);
    destination = fraction;
    written = Math.round(fraction * distance);
    if (Math.abs(window.scrollY - written) >= 1) window.scrollTo({ top: written, behavior: 'instant' });
  }

  const trigger = ScrollTrigger.create({
    start: 0, end: () => distance, onUpdate: scroll,
  });
  const resize = new ResizeObserver(() => {
    const next = track.offsetHeight;
    if (!next || next === distance) return;
    const reading = window.scrollY <= distance + 1;
    distance = next;
    if (reading) align(dolly.position);
    trigger.refresh();
  });
  resize.observe(track);

  // Stagger the rows in space. Keep text at full contrast even if the
  // reader stops halfway through the portrait's aperture reveal.
  const notes = gsap.context(() => {
    for (const row of root.querySelectorAll('.atlas-notes details')) {
      gsap.from(row, {
        y: 26, ease: 'power2.out',
        scrollTrigger: { trigger: row, start: 'top bottom', end: 'top 78%', scrub: true },
      });
    }
    const portrait = root.querySelector('.atlas-portrait')!;
    const reveal = gsap.timeline({
      scrollTrigger: { trigger: portrait, start: 'top 97%', end: 'top 47%', scrub: true },
    });
    reveal.from(portrait, { clipPath: 'circle(7% at 50% 47%)', ease: 'power2.inOut', duration: 1 }, 0)
      .from('.atlas-portrait img', { scale: 1.22, ease: 'power2.out', duration: 1 }, 0)
      .from('.atlas-portrait i', { scale: .42, opacity: 0, duration: .72 }, .28)
      .from('.atlas-resume dl > div', { y: 24, duration: .5, stagger: .14 }, .18);
  }, root);
  const refresh = () => ScrollTrigger.refresh();
  const details = root.querySelectorAll('.atlas-notes details');
  details.forEach(row => row.addEventListener('toggle', refresh));
  return {
    align, cancel, read: scroll,
    update(fraction: number) {
      // A real gesture between frames always wins over automatic playback.
      if (!sampling && !frame && Math.abs(window.scrollY - written) < 1) align(fraction);
    },
    dispose() {
      cancel();
      listeners.abort();
      trigger.kill();
      resize.disconnect();
      details.forEach(row => row.removeEventListener('toggle', refresh));
      notes.revert();
    },
  };
}
