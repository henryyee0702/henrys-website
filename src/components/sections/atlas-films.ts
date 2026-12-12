import type { AtlasPlace } from '@/content/atlas';
import type { createResumeAtlas } from '@/components/webgl/resume-atlas';

type Viewer = Awaited<ReturnType<typeof createResumeAtlas>>;

// A printable vector proof from exactly the same cells used by WebGL.
// Also the live fallback if a device loses or cannot create its GL context.
function print(grid: string, ink: string) {
  const n = Math.sqrt(grid.length);
  const path = Array.from(grid, (bit, i) => bit === '1' ? `M${i % n} ${Math.floor(i / n)}h1v1h-1z` : '').join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n * 24}" height="${n * 24}" viewBox="0 0 ${n} ${n}"><rect width="${n}" height="${n}" fill="#fff4dd"/><path fill="${ink}" d="${path}"/></svg>`;
  return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
}

export function filmRoom(atlas: HTMLElement, viewer: () => Viewer | undefined, takeControl: () => void) {
  const room = atlas.querySelector<HTMLDialogElement>('[data-film-room]')!;
  const frame = room.querySelector<HTMLElement>('[data-composition]')!;
  const opener = atlas.querySelector<HTMLButtonElement>('[data-film-open]')!;
  let url = '', opened = 0;
  function inlay(place: AtlasPlace) {
    const template = atlas.querySelector<HTMLTemplateElement>(`[data-film="${place.id}"]`)!;
    return { template, grid: template.dataset.grid!, ink: template.dataset.ink! };
  }
  function open(place: AtlasPlace) {
    if (room.open) return;
    const { template, grid, ink } = inlay(place);
    takeControl();
    frame.replaceChildren(template.content.cloneNode(true));
    room.dataset.city = place.id;
    const screen = frame.querySelector<HTMLElement>('[data-film-screen]')!;
    url = print(grid, ink);
    frame.querySelector<HTMLImageElement>('[data-film-print]')!.src = url;
    frame.querySelector<HTMLAnchorElement>('[data-film-save]')!.href = url;
    opened = performance.now();
    room.showModal();
    room.scrollTop = 0;
    viewer()?.showFilm(place, screen);
    if (!screen.querySelector('canvas')) screen.setAttribute('aria-label', '關閉 · Close');
  }
  function hide(immediate = false) {
    if (!room.open) return;
    room.dataset.leaving = '';
    const done = () => {
      room.close();
      frame.replaceChildren();
      room.removeAttribute('data-leaving');
      URL.revokeObjectURL(url);
      if (!opener.hidden) opener.focus({ preventScroll: true });
    };
    const current = viewer();
    if (current) current.hideFilm(done, immediate);
    else done();
  }
  room.addEventListener('cancel', event => { event.preventDefault(); hide(); });
  room.addEventListener('pointerdown', () => { opened = -Infinity; });
  room.addEventListener('click', event => {
    // WebKit can retarget the click that opened the room to the new
    // poster underneath it. Only a new press should open the external URL.
    if (event.detail && performance.now() - opened < 650) {
      event.preventDefault();
      return;
    }
    if (!(event.target instanceof Element)) return;
    const dial = event.target.closest('[data-film-screen]');
    if (dial && !dial.querySelector('canvas')) { hide(); return; }
    const control = event.target.closest('[data-film-close]');
    if (!control && event.target !== room) return;
    hide();
  }, true);
  window.addEventListener('pagehide', () => hide(true));
  return { open, hide, inlay, get visible() { return room.open; } };
}
