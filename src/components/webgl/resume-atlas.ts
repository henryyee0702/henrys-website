import * as THREE from 'three';
import { atlasOverview, type AtlasPlace } from '@/content/atlas';
import { composeTour, sampleTour, shortLongitude, type GlobeView, type TourState } from './atlas-tour';
import reliefUrl from '@/assets/atlas/earth-relief.webp?url';
import heightUrl from '@/assets/atlas/earth-height.webp?url';

const RAD = Math.PI / 180;
const at = (lat: number, lon: number) => new THREE.Vector3(Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.sin(lat * RAD), -Math.cos(lat * RAD) * Math.sin(lon * RAD));
function arcPoints(from: THREE.Vector3, to: THREE.Vector3) {
  const angle = from.angleTo(to);
  return Array.from({length:121}, (_, index) => {
    const t = index / 120;
    if (angle < .0001) return from.clone().multiplyScalar(1.027);
    return from.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(to, Math.sin(t * angle))
      .normalize().multiplyScalar(1.027 + .08 * Math.sin(Math.PI * t));
  });
}

type AtlasEvents = {
  availability: (ready: boolean) => void;
  cue: (place?: AtlasPlace) => void;
  playback: (state: TourState) => void;
};
export async function createResumeAtlas(stage: HTMLElement, places: readonly AtlasPlace[], events: AtlasEvents) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'atlas-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const loader = new THREE.TextureLoader();
  const loaded = await Promise.allSettled([loader.loadAsync(reliefUrl), loader.loadAsync(heightUrl)]);
  if (loaded[0].status !== 'fulfilled' || loaded[1].status !== 'fulfilled') {
    loaded.forEach(result => { if (result.status === 'fulfilled') result.value.dispose(); });
    renderer.dispose();
    renderer.forceContextLoss();
    throw new Error('Atlas textures unavailable');
  }
  const color = loaded[0].value, height = loaded[1].value;
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = height.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene(), globe = new THREE.Group();
  scene.add(globe);
  const surface = new THREE.MeshStandardMaterial({ map: color, bumpMap: height, bumpScale: 0.044,
    displacementMap: height, displacementScale: 0.018, roughness: 0.48, metalness: 0.16 });
  surface.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 gridUV = vMapUv * vec2(24., 12.);
      vec2 grid = abs(fract(gridUV + .5) - .5) / max(fwidth(gridUV), vec2(.00001));
      float engraved = 1. - smoothstep(.05, .85, min(grid.x, grid.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .185, .19), engraved * .22);
    `).replace('#include <opaque_fragment>', `
      float edge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
      float keySide = .38 + .62 * smoothstep(-.72, .86, dot(normal, normalize(vec3(-.6,.8,.08))));
      outgoingLight += vec3(.43,.48,.52) * pow(edge, 36.) * keySide;
      #include <opaque_fragment>
    `);
  };
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(1, 256, 160), surface));
  scene.add(new THREE.HemisphereLight(0xedf5fa, 0x707279, 1.12));
  const key = new THREE.DirectionalLight(0xfff4e4, 2.1); key.position.set(-3.7, 4.5, 3.1);
  const rim = new THREE.DirectionalLight(0xc6e1f3, 1.65); rim.position.set(3.4, 2.7, -1.2);
  scene.add(key, rim);
  const amber = new THREE.MeshBasicMaterial({ color: 0xffdea1 });
  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xcc9c58, transparent: true, opacity: 0.76, side: THREE.DoubleSide });
  const pinGeometry = new THREE.SphereGeometry(0.009, 16, 10), ringGeometry = new THREE.RingGeometry(.016, .0185, 40);
  const glowImage = document.createElement('canvas');
  glowImage.width = glowImage.height = 64;
  const ink = glowImage.getContext('2d')!;
  const light = ink.createRadialGradient(32,32,0,32,32,32);
  light.addColorStop(0,'rgba(255,241,203,1)'); light.addColorStop(.22,'rgba(255,206,117,.72)');
  light.addColorStop(.53,'rgba(246,163,65,.17)'); light.addColorStop(1,'rgba(232,149,55,0)');
  ink.fillStyle = light; ink.fillRect(0,0,64,64);
  const glowTexture = new THREE.CanvasTexture(glowImage);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  const glowMaterial = new THREE.SpriteMaterial({map:glowTexture,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const markers = places.map(place => {
    const unit = at(place.lat, place.lon);
    const point = unit.clone().multiplyScalar(1.022);
    const pin = new THREE.Mesh(pinGeometry, amber); pin.position.copy(point);
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.position.copy(point); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), unit);
    const halo = new THREE.Sprite(glowMaterial);
    halo.position.copy(point); halo.scale.setScalar(.060);
    globe.add(pin, ring, halo);
    return { point, button: stage.querySelector<HTMLButtonElement>(`[data-map-point="${place.id}"]`)!, place };
  });
  const taiwan = places.find(p => p.id === 'taiwan')!;
  const start = at(taiwan.lat, taiwan.lon);
  const routeMaterial = new THREE.MeshBasicMaterial({ color: 0xe3c18a, transparent: true, opacity: .88 });
  for (const p of places.filter(p => p.id !== 'taiwan')) {
    const path = arcPoints(start, at(p.lat, p.lon));
    globe.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),120,.00155,5,false),routeMaterial));
  }
  // A single travelling point of light carries the eye from Taiwan to the other places and home.
  const tracer = new THREE.Group();
  const head = new THREE.Sprite(glowMaterial); head.scale.setScalar(.108);
  const filament = new THREE.BufferGeometry();
  filament.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(121 * 3),3));
  const filamentMaterial = new THREE.LineBasicMaterial({color:0xffe9bd,transparent:true,depthWrite:false});
  const tail = new THREE.Line(filament,filamentMaterial); tail.frustumCulled = false;
  tracer.add(head,tail); tracer.visible = false; globe.add(tracer);
  let tracePath: THREE.Vector3[] = [];
  const bank = new THREE.Quaternion(), sight = new THREE.Vector3(0,0,1);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 5; camera.updateMatrixWorld();
  const projected = new THREE.Vector3();
  const view: GlobeView = {...atlasOverview, zoom: 1, bank: 0};
  let cut: { from: GlobeView; to: GlobeView; start: number; duration: number } | undefined;
  let tour: { legs: ReturnType<typeof composeTour>; elapsed: number; last?: number; activeLeg: number; cued: number } | undefined;
  let playback: TourState = 'idle';
  let width = 1, viewHeight = 1, frame = 0, visible = true, lost = false, disposed = false;
  let pointer: { id: number; x: number; y: number } | undefined;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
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
    tour = undefined; tracer.visible = false; setPlayback('idle'); requestDraw();
  }
  function pauseTour() {
    if (playback !== 'playing' || !tour) return;
    tour.last = undefined; setPlayback('paused');
  }
  function toggleTour() {
    if (lost || reduced.matches) return;
    if (playback === 'playing') { pauseTour(); return; }
    key.position.set(-3.7,4.5,3.1);
    if (!tour) {
      cut = undefined;
      tour = {legs:composeTour(view,places),elapsed:0,activeLeg:-1,cued:-1};
    }
    setPlayback('playing'); requestDraw();
  }
  function direct(time: number) {
    if (!tour) return;
    tour.elapsed += tour.last === undefined ? 0 : Math.min(160, time - tour.last);
    tour.last = time;
    const legs = tour.legs;
    const last = legs.length - 1;
    const elapsed = tour.elapsed;
    const index = legs.findIndex(leg => elapsed < leg.start + leg.duration);
    const i = index < 0 ? last : index, leg = legs[i];
    const t = THREE.MathUtils.clamp((tour.elapsed - leg.start) / leg.duration, 0, 1);
    if (tour.activeLeg !== i) {
      tour.activeLeg = i;
      const from = leg.origin ?? taiwan, to = leg.place ?? taiwan;
      tracePath = arcPoints(at(from.lat,from.lon), at(to.lat,to.lon));
      const vertices = filament.getAttribute('position');
      tracePath.forEach((p,n) => vertices.setXYZ(n,p.x,p.y,p.z));
      vertices.needsUpdate = true; tracer.visible = true;
    }
    const travel = sampleTour(leg,t,view);
    const position = travel * (tracePath.length - 1), begin = Math.floor(position);
    head.position.lerpVectors(tracePath[begin], tracePath[Math.min(begin+1,120)], position - begin);
    const tailStart = Math.max(0,begin-16);
    filament.setDrawRange(tailStart,begin-tailStart+1);
    filamentMaterial.opacity = .8 * (1 - THREE.MathUtils.smoothstep(t,leg.travelling,1));
    if (tour.cued !== i && t >= leg.travelling * .64) {
      tour.cued = i; events.cue(leg.place);
    }
    if (i === last && t >= 1) {
      tracer.visible = false; tour = undefined; setPlayback('ended');
    }
  }
  function draw(time: number) {
    frame = 0;
    if (playback === 'playing') direct(time);
    else if (cut) {
      const progress = Math.min(1, (time - cut.start) / cut.duration);
      // Ease out of the previous close-up, track across the Pacific, then settle on the new place.
      const ease = THREE.MathUtils.smootherstep(progress, .06, .92);
      view.lon = THREE.MathUtils.lerp(cut.from.lon, cut.to.lon, ease);
      view.bank = THREE.MathUtils.lerp(cut.from.bank, 0, ease);
      const travel = Math.min(1, Math.abs(cut.to.lon - cut.from.lon) / 130);
      view.lat = THREE.MathUtils.lerp(cut.from.lat, cut.to.lat, ease) + Math.sin(ease * Math.PI) * 9 * travel;
      const wide = Math.min(cut.from.zoom, cut.to.zoom, 1) - .055 * travel;
      view.zoom = THREE.MathUtils.lerp(cut.from.zoom, wide, THREE.MathUtils.smootherstep(progress, 0, .38));
      view.zoom = THREE.MathUtils.lerp(view.zoom, cut.to.zoom, THREE.MathUtils.smootherstep(progress, .4, 1));
      if (progress >= 1) cut = undefined;
    }
    globe.rotation.set(view.lat * RAD, -Math.PI / 2 - view.lon * RAD, 0, 'XYZ');
    globe.quaternion.premultiply(bank.setFromAxisAngle(sight,view.bank * RAD));
    globe.scale.setScalar(view.zoom);
    globe.updateMatrixWorld();
    renderer.render(scene, camera);
    for (const { point, button, place } of markers) {
      projected.copy(point).applyMatrix4(globe.matrixWorld);
      button.hidden = projected.z < 0.025;
      if (button.hidden) continue;
      projected.project(camera);
      const x = (projected.x + 1) * width / 2, y = (1 - projected.y) * viewHeight / 2;
      const upper = place.id === 'shanghai' || place.id === 'maryland';
      const labelWidth = button.offsetWidth, labelHeight = button.offsetHeight;
      const left = THREE.MathUtils.clamp(x + (x < width / 2 ? -labelWidth - 10 : 10), 3, width - labelWidth - 3);
      const top = THREE.MathUtils.clamp(y + (upper ? -labelHeight - 4 : 5), 2, viewHeight - labelHeight - 2);
      button.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    }
    if (cut || playback === 'playing') requestDraw();
  }
  function resize() {
    width = Math.max(1, stage.clientWidth); viewHeight = Math.max(1, stage.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, Math.max(2, Math.sqrt(3300000 / (width * viewHeight))));
    renderer.setDrawingBufferSize(width, viewHeight, dpr);
    const aspect = width / viewHeight, half = Math.max(1.09, 1.10 / aspect);
    Object.assign(camera, {left: -half * aspect, right: half * aspect, top: half, bottom: -half});
    camera.updateProjectionMatrix(); requestDraw();
  }
  function focus(place?: AtlasPlace, immediate = false) {
    cancelTour();
    const target = place ?? atlasOverview;
    const lon = shortLongitude(view.lon,target.lon), lonDelta = lon - view.lon;
    const to = { lat: target.lat, lon, zoom: place ? 1.36 : 1, bank: 0 };
    if (immediate || reduced.matches) { Object.assign(view, to); cut = undefined; }
    else cut = { from: {...view}, to, start: performance.now(), duration: 680 + Math.abs(lonDelta) * 3.1 };
    requestDraw();
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button,a')) return;
    cancelTour(); cut = undefined; pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    stage.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.isPrimary && playback !== 'playing' && !reduced.matches) {
      const box = stage.getBoundingClientRect();
      const u = (e.clientX - box.left) / width - .5, v = (e.clientY - box.top) / viewHeight - .5;
      key.position.set(-3.7 + u * 2.2, 4.5 - v * 1.5, 3.1);
      requestDraw();
    }
    if (pointer?.id !== e.pointerId) return;
    view.lon -= (e.clientX - pointer.x) * 130 / Math.min(width,viewHeight);
    view.lat = THREE.MathUtils.clamp(view.lat + (e.clientY - pointer.y) * 95 / Math.min(width,viewHeight), -82,82);
    pointer.x = e.clientX; pointer.y = e.clientY; requestDraw();
  }
  function end(e: PointerEvent) {
    if (pointer?.id !== e.pointerId) return;
    pointer = undefined;
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
  }
  function leave() {
    if (playback === 'playing' || reduced.matches) return;
    key.position.set(-3.7,4.5,3.1); requestDraw();
  }
  function keydown(e: KeyboardEvent) {
    if (e.target !== stage || !e.key.startsWith('Arrow')) return;
    e.preventDefault(); cancelTour(); cut = undefined;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') view.lon += e.key === 'ArrowRight' ? 12 : -12;
    else view.lat = THREE.MathUtils.clamp(view.lat + (e.key === 'ArrowUp' ? 9 : -9), -82,82);
    requestDraw();
  }
  function onLoss(e: Event) { e.preventDefault(); lost = true; cancelTour(); events.availability(false); }
  function onRestore() { lost = false; resize(); events.availability(true); }
  function onVisibility() { if (document.hidden) pauseTour(); else requestDraw(); }
  const observer = new ResizeObserver(resize); observer.observe(stage);
  const intersection = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) requestDraw(); else pauseTour(); });
  intersection.observe(stage);
  stage.addEventListener('pointerdown',down); stage.addEventListener('pointermove',move);
  stage.addEventListener('pointerleave',leave);
  stage.addEventListener('pointerup',end); stage.addEventListener('pointercancel',end);
  stage.addEventListener('lostpointercapture',end); stage.addEventListener('keydown',keydown);
  document.addEventListener('visibilitychange',onVisibility);
  canvas.addEventListener('webglcontextlost',onLoss); canvas.addEventListener('webglcontextrestored',onRestore);
  resize(); events.availability(true);
  return { focus, toggleTour, pauseTour, dispose() {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect();
    stage.removeEventListener('pointerdown',down);stage.removeEventListener('pointermove',move);
    stage.removeEventListener('pointerleave',leave);
    stage.removeEventListener('pointerup',end);stage.removeEventListener('pointercancel',end);stage.removeEventListener('keydown',keydown);
    stage.removeEventListener('lostpointercapture',end);document.removeEventListener('visibilitychange',onVisibility);
    canvas.removeEventListener('webglcontextlost',onLoss);canvas.removeEventListener('webglcontextrestored',onRestore);
    const geometries = new Set<THREE.BufferGeometry>();
    globe.traverse(object => { if (object instanceof THREE.Mesh || object instanceof THREE.Line) geometries.add(object.geometry); });
    geometries.forEach(g => g.dispose());
    [surface, amber, ringMaterial, routeMaterial, glowMaterial, glowTexture, filamentMaterial, color, height].forEach(r => r.dispose());
    renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
  }};
}
