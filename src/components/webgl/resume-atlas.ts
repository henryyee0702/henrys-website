import * as THREE from 'three';
import type { AtlasPlace } from '@/content/atlas';
import { composeTour, duration, pose, sampleMove, type GlobeView, type TourState } from './atlas-tour';
import { createEarth } from './atlas/earth';
import type { EarthMaps } from './atlas/maps';
import { createRoutes, pointAt } from './atlas/routes';
import { createMiniature, framing } from './atlas/miniature';
import { DragMomentum } from './drag-momentum';

type AtlasEvents = {
  availability: (ready: boolean) => void;
  cue: (place?: AtlasPlace) => void;
  playback: (state: TourState) => void;
  progress: (time: number, total: number) => void;
  select: (place: AtlasPlace) => void;
  rotated: () => void;
  takeControl: () => void;
};
type Move = {
  from: GlobeView; to: GlobeView; start: number; duration: number;
  wide: number; lift: number; bank: number; arc: number; travel: number;
};
type Tour = {
  legs: ReturnType<typeof composeTour>; elapsed: number; last?: number;
};
const RAD = Math.PI / 180;
const { clamp, smoothstep: ease } = THREE.MathUtils;

export async function createResumeAtlas(stage: HTMLElement, places: readonly AtlasPlace[], maps: EarthMaps, events: AtlasEvents) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'atlas-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const earth = createEarth(renderer, maps);
  const scene = new THREE.Scene(), globe = new THREE.Group();
  const routes = createRoutes(stage, places);
  const miniature = createMiniature(renderer);
  const pins = new Map(places.map(place => [place.id, pointAt(place).multiplyScalar(1.022)]));
  const key = new THREE.DirectionalLight(0xffe1be, 3.2);
  const rim = new THREE.DirectionalLight(0x9ddaff, 1.67);
  rim.position.set(3.6, 1.2, -.64);
  globe.add(earth.sphere, routes.group);
  scene.add(globe, earth.stars, earth.atmosphere, earth.flare, key, rim, new THREE.HemisphereLight(0xcde7ff, 0x5a6981, .84));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20);
  camera.position.z = 5;
  camera.updateMatrixWorld();
  const bank = new THREE.Quaternion(), sight = new THREE.Vector3(0, 0, 1);
  const anchor = new THREE.Vector3();
  const view = pose();
  const itinerary = composeTour(pose(), places);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spin = new DragMomentum();
  let cut: Move | undefined;
  let tour: Tour | undefined;
  let caption: AtlasPlace | undefined;
  let playback: TourState = 'idle';
  let width = 1, height = 1, half = 1, frame = 0, mouseX = 0, mouseY = 0;
  let visible = true, lost = false, disposed = false, presented = false;
  let pointer: { id: number; x: number; y: number; moving: boolean } | undefined;
  let handledTap = -Infinity;
  function releaseScene() {
    const geometries = new Set<THREE.BufferGeometry>();
    scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points) geometries.add(o.geometry); });
    geometries.forEach(g => g.dispose());
    earth.dispose();
    routes.dispose();
    miniature.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  try {
    renderer.compile(scene, camera);
    await earth.ready;
  } catch (error) {
    releaseScene();
    throw error;
  }
  stage.prepend(canvas);

  function requestDraw() {
    if (!frame && visible && !lost && !disposed && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function setPlayback(state: TourState) {
    if (playback === state) return;
    playback = state;
    events.playback(state);
  }
  function cancelTour() {
    if (playback === 'idle') return;
    tour = undefined;
    routes.trace();
    setPlayback('idle');
    events.progress(0, duration);
  }
  function pauseTour() {
    spin.reset();
    if (playback !== 'playing') return;
    if (tour) tour.last = undefined;
    setPlayback('paused');
  }
  function chapterStart(place?: AtlasPlace) {
    if (!place) return 0;
    const leg = itinerary.find(l => l.to.subject === place)!;
    return leg.start + leg.duration * .88;
  }
  function startTour(seeking = false) {
    cut = undefined;
    mouseX = mouseY = 0;
    // Seeking always refers to the same edit. Play from a manually selected
    // exhibit continues from that chapter instead of flying back to Taiwan.
    const elapsed = seeking ? 0 : chapterStart(view.subject);
    const legs = composeTour(seeking || view.subject ? pose() : view, places);
    if (view.subject && !seeking) {
      const current = legs.findIndex(l => l.to.subject === view.subject);
      const leg = legs[current];
      leg.arc = 0;
      leg.to.yaw = view.yaw;
      leg.to.pitch = view.pitch;
    }
    tour = { legs, elapsed };
  }
  function toggleTour() {
    if (lost || reduced.matches) return;
    spin.reset();
    if (playback === 'playing') { pauseTour(); return; }
    if (!tour && !cut) startTour();
    setPlayback('playing');
    requestDraw();
  }
  function direct() {
    if (!tour) return;
    const { elapsed, legs } = tour;
    const leg = legs.find(l => elapsed < l.start + l.duration) ?? legs[legs.length - 1];
    const t = clamp((elapsed - leg.start) / leg.duration, 0, 1);
    const flight = sampleMove(leg, t, view);
    routes.trace(leg.from.subject, leg.to.subject, flight);
    // Preassemble below the horizon, well before the first model draw.
    if (leg.to.subject) miniature.prepare(leg.to.subject.id);
    const place = t > leg.travel * .5 ? leg.to.subject : leg.from.subject;
    if (caption !== place) {
      caption = place;
      events.cue(place);
    }
    events.progress(elapsed, duration);
    if (elapsed === duration) { tour = undefined; setPlayback('ended'); }
  }
  function seek(fraction: number) {
    if (lost || reduced.matches) return;
    spin.reset();
    if (!tour) startTour(true);
    if (!tour) return;
    tour.elapsed = clamp(fraction, 0, 1) * duration;
    tour.last = undefined;
    setPlayback('paused');
    direct();
    requestDraw();
  }

  let lastSpin = 0;
  function draw(time: number) {
    frame = 0;
    if (disposed || lost || !visible || document.hidden) return;
    if (spin.moving) {
      const delta = spin.advance(clamp((time - lastSpin) / 1000, 0, .1));
      lastSpin = time;
      if (view.subject) view.yaw += delta;
      else view.lon -= delta / RAD;
    }
    if (playback === 'playing' && tour) {
      if (tour.last !== undefined) tour.elapsed = Math.min(duration, tour.elapsed + clamp(time - tour.last, 0, 130));
      tour.last = time;
      direct();
    } else if (cut) {
      const t = clamp((time - cut.start) / cut.duration, 0, 1);
      const travel = sampleMove(cut, t, view);
      routes.trace(cut.from.subject, cut.to.subject, travel);
      if (t >= 1) {
        cut = undefined;
        // Playing mid-flight continues from the chosen city after landing.
        if (playback === 'playing') startTour();
      }
    }
    const landing = clamp((view.zoom - 1.09) / 1.45, 0, 1);
    const tilt = 1.219 * landing;
    const subject = view.subject;
    const heightOnScreen = subject ? framing[subject.id].height + .94 * Math.max(0, Math.sin(view.pitch) - .29) : 0;
    globe.rotation.set(view.lat * RAD - tilt, -Math.PI / 2 - view.lon * RAD, 0, 'XYZ');
    globe.quaternion.premultiply(bank.setFromAxisAngle(sight, view.bank * RAD));
    globe.scale.setScalar(view.zoom);
    globe.position.y = heightOnScreen * landing - Math.sin(tilt) * view.zoom * 1.022;
    globe.updateMatrixWorld();
    const sun = 2.25 + view.bank * .114 + mouseX * .19;
    key.position.set(Math.cos(sun) * 5, Math.sin(sun) * 5 + mouseY * 1.4, 1.9 + mouseX);
    earth.update(view.zoom, globe.position.y, landing, half, width / height, sun, view.lon * RAD);
    routes.update(camera, width, height, view.zoom, view.bank);
    renderer.render(scene, camera);
    if (subject && view.zoom > 1.23) {
      anchor.copy(pins.get(subject.id)!).applyMatrix4(globe.matrixWorld);
      miniature.draw(subject.id, anchor, half, width / height, ease(view.zoom, 1.23, 2.32),
        ease(view.zoom, 1.81, 2.54), view.yaw, view.pitch, (tour?.elapsed ?? 0) * .0011 + view.yaw * 2);
    }
    if (!presented) {
      presented = true;
      events.availability(true);
      routes.resize();
      routes.update(camera, width, height, view.zoom);
    }
    if (cut || spin.moving || playback === 'playing') requestDraw();
  }

  function resize() {
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, Math.max(2, Math.sqrt(3300000 / (width * height))));
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      renderer.setDrawingBufferSize(width, height, dpr);
    }
    const aspect = width / height;
    half = Math.max(1.11, 1.115 / aspect);
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    camera.updateProjectionMatrix();
    routes.resize();
    requestDraw();
  }

  function focus(place?: AtlasPlace, immediate = false) {
    spin.reset();
    pointer = undefined;
    cancelTour();
    caption = place;
    events.progress(chapterStart(place), duration);
    const to = pose(place, view.lon);
    mouseX = mouseY = 0;
    if (place) miniature.prepare(place.id);
    if (immediate || reduced.matches || (place && view.subject === place && view.zoom === to.zoom)) {
      Object.assign(view, to);
      cut = undefined;
      routes.trace();
    } else {
      const travel = Math.min(1, Math.abs(to.lon - view.lon) / 130);
      cut = {
        from: { ...view }, to, start: performance.now(), duration: 1170 + 510 * travel,
        wide: 1 - .16 * travel, lift: 16 * travel, bank: (to.lon < view.lon ? -8 : 8) * travel, arc: -.89, travel: 1,
      };
    }
    requestDraw();
  }

  function interrupt() {
    events.takeControl();
    const moving = cut || tour;
    cut = undefined;
    cancelTour();
    routes.trace();
    if (moving) {
      // A drag can take over a flight. Finish on the nearest usable viewpoint.
      if (view.subject && view.zoom > 1.72) Object.assign(view, { ...pose(view.subject, view.lon), yaw: view.yaw, pitch: view.pitch });
      else Object.assign(view, { subject: undefined, zoom: 1, bank: 0 });
      caption = view.subject;
      events.cue(caption);
      events.progress(chapterStart(caption), duration);
    }
  }
  function rotate(dx: number, dy: number) {
    if (view.subject) {
      view.yaw += dx * 3.65;
      view.pitch = clamp(view.pitch + dy * 1.21, .065, .81);
    } else {
      view.lon -= dx * 148;
      view.lat = clamp(view.lat + dy * 100, -82, 82);
      events.rotated();
    }
    requestDraw();
  }
  function down(e: PointerEvent) {
    handledTap = -Infinity;
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button,a,input')) return;
    spin.reset(e.timeStamp);
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
    stage.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (pointer?.id === e.pointerId) {
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
      if (!pointer.moving) {
        if (dx * dx + dy * dy < 12) return;
        if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) return;
        pointer.moving = true;
        interrupt();
      }
      const dimension = Math.min(width, height);
      const gesture = e.pointerType === 'touch' ? 1.2 : 1;
      const horizontal = dx / dimension * gesture;
      rotate(horizontal, dy / dimension);
      if (e.pointerType === 'touch') spin.track(horizontal * (view.subject ? 3.65 : 148 * RAD), e.timeStamp);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    } else if (e.pointerType === 'mouse' && !tour && !view.subject && !reduced.matches) {
      const bounds = stage.getBoundingClientRect();
      mouseX = (e.clientX - bounds.left) / width - .5;
      mouseY = .5 - (e.clientY - bounds.top) / height;
      requestDraw();
    }
  }
  function end(e: PointerEvent) {
    if (pointer?.id !== e.pointerId) return;
    if (e.pointerType === 'touch' && e.type === 'pointerup' && pointer.moving) handledTap = performance.now();
    if (pointer.moving && e.type === 'pointerup' && e.pointerType === 'touch' && !reduced.matches) {
      spin.release(e.timeStamp);
      lastSpin = performance.now();
      if (spin.moving) requestDraw();
    }
    if (!pointer.moving && e.type === 'pointerup' && !lost && presented) {
      const bounds = stage.getBoundingClientRect();
      const place = routes.nearest(e.clientX - bounds.left, e.clientY - bounds.top);
      if (place) {
        if (e.pointerType === 'touch') handledTap = performance.now();
        events.select(place);
      }
    }
    pointer = undefined;
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
  }
  function guardTap(e: MouseEvent) {
    // WebKit can retarget a canvas tap to a nearby label *after* the real
    // pin was picked on pointerup. Keep keyboard clicks and new taps intact.
    if (!e.detail || performance.now() - handledTap > 600) return;
    if (!(e.target as Element).closest('[data-map-point],[data-overview]')) return;
    e.preventDefault();
    e.stopPropagation();
    handledTap = -Infinity;
  }
  function leave() {
    if (!mouseX && !mouseY) return;
    mouseX = mouseY = 0;
    requestDraw();
  }
  function keydown(e: KeyboardEvent) {
    if (e.target !== stage || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    spin.reset();
    interrupt();
    const dx = e.key === 'ArrowLeft' ? -.08 : e.key === 'ArrowRight' ? .08 : 0;
    const dy = e.key === 'ArrowUp' ? .09 : e.key === 'ArrowDown' ? -.09 : 0;
    rotate(view.subject ? dx : -dx, dy);
  }
  function onLoss(e: Event) {
    e.preventDefault();
    lost = true;
    spin.reset();
    miniature.releaseTargets();
    presented = false;
    cancelAnimationFrame(frame);
    frame = 0;
    // Restore a usable shot and matching transport, even if the GPU was
    // interrupted halfway through a flight. Keep a manually turned model.
    if (cut || tour) focus(caption, true);
    else cancelTour();
    events.availability(false);
  }
  function onRestore() {
    lost = false;
    miniature.restore();
    resize();
  }
  function onVisibility() { if (document.hidden) pauseTour(); else requestDraw(); }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestDraw();
    else pauseTour();
  });
  intersection.observe(stage);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  stage.addEventListener('pointerdown', down, options);
  stage.addEventListener('click', guardTap, { ...options, capture: true });
  stage.addEventListener('pointermove', move, options);
  stage.addEventListener('pointerleave', leave, options);
  stage.addEventListener('pointerup', end, options);
  stage.addEventListener('pointercancel', end, options);
  stage.addEventListener('lostpointercapture', end, options);
  stage.addEventListener('keydown', keydown, options);
  document.addEventListener('visibilitychange', onVisibility, options);
  canvas.addEventListener('webglcontextlost', onLoss, options);
  canvas.addEventListener('webglcontextrestored', onRestore, options);
  resize();
  return {
    focus, toggleTour, pauseTour, seek,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      intersection.disconnect();
      listeners.abort();
      releaseScene();
    },
  };
}
