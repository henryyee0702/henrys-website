import * as THREE from 'three';
import type { AtlasPlace } from '@/content/atlas';
import { arrival, composeTour, duration, pose, sampleMove, shortLongitude, type GlobeView, type TourState } from './atlas-tour';
import { createEarth } from './atlas/earth';
import type { EarthMaps } from './atlas/maps';
import { createRoutes, pointAt } from './atlas/routes';
import { createMiniature, framing } from './atlas/miniature';
import { captureAngle, clampPitch, filmOrbit, nearestAxis, orbitMove, overhead } from './atlas/film-orbit';
import { DragMomentum } from './drag-momentum';

type AtlasEvents = {
  availability: (ready: boolean) => void;
  cue: (place?: AtlasPlace) => void;
  playback: (state: TourState) => void;
  progress: (time: number, total: number) => void;
  select: (place: AtlasPlace) => void;
  film: (place: AtlasPlace) => void;
  inlay: (place: AtlasPlace) => { grid: string; ink: string };
  launch: () => void;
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
  const pins = new Map(places.map(place => [place.id, pointAt(place)]));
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
  let pendingYaw = 0, pendingPitch = 0, lastSpin = 0;
  let manual = false;
  let handoff: { from: GlobeView; to: GlobeView; start: number; flight?: Move } | undefined;
  function takeCamera(start: number) {
    handoff = { from: { ...view }, to: { ...view }, start, flight: cut };
  }
  function stopOrbit(time = 0) {
    settle = undefined;
    spin.reset(time);
    pendingYaw = pendingPitch = lastSpin = 0;
  }
  let cut: Move | undefined;
  let tour: Tour | undefined;
  let caption: AtlasPlace | undefined;
  let playback: TourState = 'idle';
  let openingHold = 0;
  let width = 1, height = 1, half = 1, frame = 0, mouseX = 0, mouseY = 0;
  let visible = true, lost = false, disposed = false, presented = false;
  let pointer: { id: number; x: number; y: number; moving: boolean; braking: boolean } | undefined;
  let settle: ReturnType<typeof orbitMove> | undefined;
  let etched: AtlasPlace | undefined;
  let exposure: {
    screen: HTMLElement; opened: number; end?: () => void;
    controls: ReturnType<typeof filmOrbit>; reverse?: ReturnType<typeof orbitMove>;
    source: GlobeView; shot: GlobeView; move?: Animation;
  } | undefined;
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

  // Defer the first city's geometry and shadow allocation until the map
  // is interactive. Avoid competing with an ongoing gesture or deep link.
  let warmup = 0;
  function prime() {
    warmup = 0;
    if (disposed || lost || !visible || document.hidden || exposure || reduced.matches || cut || tour || pointer || spin.moving) return;
    miniature.prime();
  }

  function requestDraw() {
    if (!frame && (visible || exposure) && !lost && !disposed && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function setPlayback(state: TourState) {
    if (state !== 'playing' && openingHold) {
      window.clearTimeout(openingHold);
      openingHold = 0;
    }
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
    stopOrbit();
    if (playback !== 'playing') return;
    if (tour) tour.last = undefined;
    setPlayback('paused');
  }
  function chapterStart(place?: AtlasPlace) {
    if (!place) return 0;
    const leg = itinerary.find(l => l.to.subject === place)!;
    return leg.start + leg.duration * arrival;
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
  function toggleTour(opening = false) {
    if (lost || reduced.matches) return;
    stopOrbit();
    if (playback === 'playing') { pauseTour(); return; }
    if (manual && tour) takeCamera(performance.now());
    manual = false;
    if (!tour && !cut) startTour();
    setPlayback('playing');
    // Let the lettering resolve while the full globe moves into the
    // chapter layout. No repeated GL draws during this stationary beat.
    if (opening && !view.subject) {
      openingHold = window.setTimeout(() => {
        openingHold = 0;
        requestDraw();
      }, 1450);
    }
    requestDraw();
  }
  function direct() {
    if (!tour) return;
    const { elapsed, legs } = tour;
    const leg = legs.find(l => elapsed < l.start + l.duration) ?? legs[legs.length - 1];
    const t = clamp((elapsed - leg.start) / leg.duration, 0, 1);
    const flight = sampleMove(leg, t, view);
    if (handoff) Object.assign(handoff.to, view);
    routes.trace(leg.from.subject, leg.to.subject, flight);
    // Preassemble below the horizon, well before the first model draw.
    if (leg.to.subject) miniature.prepare(leg.to.subject.id);
    const place = t > leg.travel * (leg.from.subject ? .455 : .33) ? leg.to.subject : leg.from.subject;
    if (caption !== place) {
      caption = place;
      events.cue(place);
    }
    events.progress(elapsed, duration);
    if (elapsed === duration) { tour = undefined; setPlayback('ended'); }
  }
  function seek(fraction: number, now?: number) {
    if (lost || reduced.matches) return;
    stopOrbit();
    if (now === undefined) handoff = undefined;
    else if (manual || cut || (!tour && view.subject && !handoff)) takeCamera(now);
    manual = false;
    if (!tour) startTour(true);
    if (!tour) return;
    tour.elapsed = clamp(fraction, 0, 1) * duration;
    tour.last = undefined;
    setPlayback('paused');
    direct();
    if (now === undefined) {
      requestDraw();
      return;
    }
    // This call already runs inside the scroll RAF. A second RAF here
    // would leave the globe one frame behind the captions and playhead.
    cancelAnimationFrame(frame);
    draw(now);
  }

  function blendManualView(now: number) {
    if (!handoff) return;
    const { from, to, start, flight } = handoff;
    // While a city button is flying us across the globe, the native scroll
    // position is already at the destination. Keep sampling the moving shot
    // until it can blend into the user's scrub without skipping the approach.
    const left = flight ? Math.max(0, flight.start + flight.duration - start) : 0;
    const span = Math.max(410, left);
    const amount = ease(now - start, left * .52, span);
    if (amount >= 1) {
      Object.assign(view, to);
      handoff = undefined;
      return;
    }
    if (flight) sampleMove(flight, clamp((now - flight.start) / flight.duration, 0, 1), from);
    const { lerp } = THREE.MathUtils;
    view.lon = lerp(shortLongitude(to.lon, from.lon), to.lon, amount);
    view.lat = lerp(from.lat, to.lat, amount);
    view.yaw = to.yaw + Math.atan2(Math.sin(from.yaw - to.yaw), Math.cos(from.yaw - to.yaw)) * (1 - amount);
    view.pitch = lerp(from.pitch, to.pitch, amount);
    view.zoom = lerp(from.zoom, to.zoom, amount);
    view.bank = lerp(from.bank, to.bank, amount);
    view.subject = amount < .5 ? from.subject : to.subject;
    if (from.subject === to.subject) view.descent = lerp(from.descent, to.descent, amount);
    else view.descent = amount < .5 ? from.descent * (1 - ease(amount, 0, .5)) : to.descent * ease(amount, .5, 1);
  }

  // Borrow the same GL context, lights and geometry for the overhead shot.
  // The geographic playhead and the user's last rotation stay untouched.
  function showFilm(place: AtlasPlace, screen: HTMLElement) {
    if (lost || disposed || !presented || exposure) return;
    pauseTour();
    pointer = undefined;
    const source = view.subject === place && view.descent > .74 ? { ...view } : pose(place);
    // Opening mid-flight borrows the viewing angles, never a half-built
    // landmark or an off-axis geographic anchor. Keep view for the return.
    const shot = { ...pose(place, source.lon), pitch: source.pitch, yaw: source.yaw };
    const controls = filmOrbit(screen, shot, framing[place.id], reduced, requestDraw);
    const before = stage.getBoundingClientRect(), after = screen.getBoundingClientRect();
    const start = performance.now();
    exposure = { screen, source, shot, opened: start, controls };
    stage.removeAttribute('data-scannable');
    screen.append(canvas);
    observer.observe(screen);
    if (!reduced.matches && after.width > 0 && view.subject === place && view.descent > .74) {
      const x = before.left + before.width / 2 - after.left - after.width / 2;
      const y = before.top + before.height / 2 - after.top - after.height / 2;
      const scale = Math.min(before.width, before.height) / after.width;
      exposure.move = canvas.animate([
        { transform: `translate(${x}px,${y}px) scale(${scale})` },
        { transform: 'none' },
      ], { duration: 620, easing: 'cubic-bezier(.4,0,.16,1)' });
      exposure.move.onfinish = requestDraw;
    }
    resize();
  }

  function releaseFilm() {
    if (!exposure) return;
    const { screen, end, move, opened, controls } = exposure;
    exposure = undefined;
    move?.cancel();
    observer.unobserve(screen);
    controls.dispose();
    screen.removeAttribute('data-scannable');
    stage.prepend(canvas);
    const elapsed = performance.now() - opened;
    if (cut) cut.start += elapsed;
    if (handoff) handoff.start += elapsed;
    resize();
    end?.();
  }

  function hideFilm(done: () => void, immediate = false) {
    if (!exposure) { done(); return; }
    if (!exposure.end) {
      exposure.end = done;
      exposure.controls.dispose();
      exposure.reverse = orbitMove(exposure.shot, exposure.source, 560);
      exposure.move?.reverse();
    }
    if (immediate || lost || reduced.matches || document.hidden) releaseFilm();
    else requestDraw();
  }

  function drawFilm(film: NonNullable<typeof exposure>, now: number) {
    let moving = true;
    if (film.reverse) {
      if (!film.reverse(film.shot, now)) { releaseFilm(); return; }
      requestDraw();
    } else {
      moving = film.controls.step(now);
      if (moving) requestDraw();
      if (film.move?.playState === 'running') moving = true;
    }
    render(film.shot);
    const atTop = !moving && film.shot.pitch >= overhead - .0001;
    if (film.screen.hasAttribute('data-scannable') !== atTop) {
      film.screen.toggleAttribute('data-scannable', atTop);
      film.screen.setAttribute('aria-label', atTop ? '返回建築側面 · Side view' : '拖曳旋轉，點一下俯視 · Drag to orbit or tap for QR');
    }
  }

  function draw(time: number) {
    frame = 0;
    if (disposed || lost || document.hidden) return;
    if (exposure) { drawFilm(exposure, time); return; }
    if (!visible) return;
    if (pendingYaw || pendingPitch || spin.moving) {
      const dt = lastSpin ? clamp((time - lastSpin) / 1000, 0, .05) : 1 / 60;
      lastSpin = time;
      pendingYaw += spin.advance(dt, 1.74, .125);
      // Distribute coalesced touch events across display refreshes. Consume
      // the small remainder exactly, so resting scenes schedule no frames.
      const follow = -Math.expm1(-dt * 46);
      const dx = Math.abs(pendingYaw) < .00025 ? pendingYaw : pendingYaw * follow;
      const dy = Math.abs(pendingPitch) < .00025 ? pendingPitch : pendingPitch * follow;
      pendingYaw -= dx;
      pendingPitch -= dy;
      turn(dx, dy);
    }
    if (settle && !settle(view, time)) settle = undefined;
    if (playback === 'playing' && tour && !openingHold) {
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
    blendManualView(time);
    render(view);
    stage.toggleAttribute('data-turntable', !!view.subject && view.descent > .74 && (!tour || manual) && !cut);
    stage.toggleAttribute('data-scannable', !!view.subject && view.descent >= .91 && !settle && view.pitch >= overhead - .0001);
    if (settle || cut || handoff || pendingYaw || pendingPitch || spin.moving || (playback === 'playing' && !openingHold)) requestDraw();
  }

  function render(shot: GlobeView) {
    const { subject, descent, zoom, pitch } = shot;
    const normal = subject && pins.get(subject.id);
    const landing = ease(descent, .06, .94);
    // The same projection is available while turning an exhibit in place
    // and in the enlarged film viewer. It is never flashed during a flight.
    const angle = exposure ? .105 + .895 * ease(pitch, .18, overhead) : ease(pitch, .34, overhead);
    const film = subject ? ease(descent, .66, .91) * angle : 0;
    if (subject && film > 0 && subject !== etched) {
      const { grid, ink } = events.inlay(subject);
      miniature.setFilm(grid, ink);
      etched = subject;
    }
    let scale = ease(descent, 0, .85) * (1 + .087 * ease(film, .38, 1));
    let center = subject ? framing[subject.id].height * landing * (1 - ease(Math.sin(pitch), .28, .95)) : 0;
    if (subject && descent > .70) {
      const framed = miniature.frameCity(subject.id, pitch, scale, center);
      const weight = ease(descent, .70, .96) * (1 - ease(pitch, 1.22, overhead));
      scale = THREE.MathUtils.lerp(scale, framed.scale, weight);
      center = THREE.MathUtils.lerp(center, framed.center, weight);
    }
    const lift = .102 * scale * ease(descent, .045, .51);
    // Start inside the rising terrain, then uncover the knurled rim. The
    // site stays rooted in the map as the camera rolls toward the horizon.
    const level = 1.015 * zoom + lift + scale * THREE.MathUtils.lerp(-.041, .108, ease(descent, .09, .53));
    const tilt = (Math.PI / 2 - pitch) * ease(descent, 0, .28) * (1 - .12 * landing);
    globe.rotation.set(shot.lat * RAD - tilt, -Math.PI / 2 - shot.lon * RAD, 0, 'XYZ');
    globe.quaternion.premultiply(bank.setFromAxisAngle(sight, shot.bank * RAD));
    globe.scale.setScalar(zoom);
    globe.position.y = center - Math.sin(tilt) * level;
    globe.updateMatrixWorld();
    earth.shape(normal, scale * .963, lift, descent);
    const sun = 2.25 + shot.bank * .114 + mouseX * .19;
    key.position.set(Math.cos(sun) * 5, Math.sin(sun) * 5 + mouseY * 1.4, 1.9 + mouseX);
    earth.update(shot.zoom, globe.position.y, landing, half, width / height, sun, shot.lon * RAD);
    if (exposure) renderer.clear();
    else {
      routes.update(camera, width, height, shot.zoom, shot.bank, subject ? 1 : 0);
      renderer.render(scene, camera);
    }
    if (subject && normal && descent > 0) {
      anchor.copy(normal).multiplyScalar(level / zoom).applyMatrix4(globe.matrixWorld);
      miniature.draw(subject.id, anchor, camera, scale, descent, shot.yaw, pitch, descent * 4 + shot.yaw * 2, film);
    }
    if (!presented) {
      presented = true;
      events.availability(true);
      routes.resize();
      routes.update(camera, width, height, shot.zoom, shot.bank, subject ? 1 : 0);
      if (!subject && !warmup) {
        warmup = window.requestIdleCallback ? window.requestIdleCallback(prime, { timeout: 510 }) : window.setTimeout(prime, 120);
      }
    }
  }

  function resize() {
    const surface = exposure?.screen ?? stage;
    width = Math.max(1, surface.clientWidth);
    height = Math.max(1, surface.clientHeight);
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
    stopOrbit();
    pointer = undefined;
    manual = false;
    handoff = undefined;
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
    manual = true;
    handoff = undefined;
    cut = undefined;
    if (tour) {
      // Preserve the exact frame under the finger, even halfway up a tower.
      tour.last = undefined;
      setPlayback('paused');
    }
    routes.trace();
  }
  function onCity() { return view.subject && view.descent > .2; }
  function turn(yaw: number, pitch: number) {
    if (onCity()) {
      view.yaw += yaw;
      view.pitch = clampPitch(view.pitch + pitch);
    } else {
      view.lon -= yaw / RAD;
      view.lat = clamp(view.lat + pitch / RAD, -82, 82);
    }
  }
  function rotate(dx: number, dy: number, time?: number) {
    const city = onCity();
    const yaw = dx * (city ? 3.65 : 148 * RAD);
    const pitch = dy * (city ? (stage.hasAttribute('data-turntable') ? 3.0 : 1.21) : 100 * RAD);
    if (time !== undefined && !reduced.matches) {
      pendingYaw += yaw;
      pendingPitch += pitch;
      spin.track(yaw, time);
    } else turn(yaw, pitch);
    if (!city) events.rotated();
    requestDraw();
  }
  function down(e: PointerEvent) {
    handledTap = -Infinity;
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button,a,input')) return;
    const braking = spin.moving;
    stopOrbit(e.timeStamp);
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false, braking };
    stage.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (pointer?.id === e.pointerId) {
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
      if (!pointer.moving) {
        if (dx * dx + dy * dy < 12) return;
        if (e.pointerType === 'touch' && !stage.hasAttribute('data-turntable') && Math.abs(dy) > Math.abs(dx)) return;
        pointer.moving = true;
        interrupt();
      }
      const dimension = Math.min(width, height);
      const gesture = e.pointerType === 'touch' ? 1.36 : 1;
      const horizontal = dx / dimension * gesture;
      rotate(horizontal, dy / dimension, e.pointerType === 'touch' ? e.timeStamp : undefined);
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
    if (e.type !== 'pointerup') stopOrbit();
    if (e.pointerType === 'touch' && e.type === 'pointerup' && pointer.moving) handledTap = performance.now();
    if (pointer.moving && e.type === 'pointerup' && e.pointerType === 'touch' && !reduced.matches) {
      spin.release(e.timeStamp);
      lastSpin = performance.now();
      if (spin.moving) requestDraw();
    }
    if (pointer.moving && e.type === 'pointerup' && onCity() && view.pitch + pendingPitch >= captureAngle) {
      const yaw = nearestAxis(view.yaw + pendingYaw);
      stopOrbit();
      settle = orbitMove(view, { pitch: overhead, yaw }, reduced.matches ? 0 : 340);
      requestDraw();
    }
    if (!pointer.moving && e.type === 'pointerup' && !lost && presented) {
      const bounds = stage.getBoundingClientRect();
      const x = e.clientX - bounds.left, y = e.clientY - bounds.top;
      const place = routes.nearest(x, y);
      if (stage.closest('[data-opening]')) {
        if (!pointer.braking) events.launch();
      } else if (view.subject && view.descent > .72 && view.subject === caption && !pointer.braking &&
        Math.hypot(x - width / 2, y - height / 2) < .49 * Math.min(width, height)) {
        handledTap = performance.now();
        events.film(view.subject);
      } else if (place) {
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
    stopOrbit();
    interrupt();
    if (tour) { tour = undefined; setPlayback('idle'); }
    const dx = e.key === 'ArrowLeft' ? -.08 : e.key === 'ArrowRight' ? .08 : 0;
    const dy = e.key === 'ArrowUp' ? .15 : e.key === 'ArrowDown' ? -.15 : 0;
    rotate(view.subject ? dx : -dx, dy);
  }
  function onLoss(e: Event) {
    e.preventDefault();
    lost = true;
    releaseFilm();
    stopOrbit();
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
    focus, toggleTour, pauseTour, seek, showFilm, hideFilm,
    dispose() {
      disposed = true;
      window.clearTimeout(openingHold);
      releaseFilm();
      if (warmup) {
        if (window.cancelIdleCallback) window.cancelIdleCallback(warmup);
        else window.clearTimeout(warmup);
      }
      cancelAnimationFrame(frame);
      observer.disconnect();
      intersection.disconnect();
      listeners.abort();
      releaseScene();
    },
  };
}
