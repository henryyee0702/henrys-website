import * as THREE from 'three';
import type { HonorArtifactConfig } from '@/content/achievements';
import { createHonorMesh } from './honor-artifact-materials';
import { presentBooklet } from './honor-booklet';
import { DragMomentum } from './drag-momentum';

export function createHonorScene(mount: HTMLDivElement, onContextChange: (available: boolean) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  mount.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050505');
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
  hemi.position.set(0, 20, 0);
  const main = new THREE.DirectionalLight(0xffffff, 0.7);
  main.position.set(3, 2, 4);
  main.castShadow = true;
  main.shadow.mapSize.set(2048, 2048);
  Object.assign(main.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 15 });
  main.shadow.camera.updateProjectionMatrix();
  main.shadow.bias = -0.0005;
  main.shadow.radius = 32;
  const warm = new THREE.DirectionalLight(0xfff0dd, 0.4);
  warm.position.set(2.5, 3.0, 4.0);
  const cool = new THREE.DirectionalLight(0xeef5ff, 0.2);
  cool.position.set(-2, -2, 3.5);
  const foil = new THREE.PointLight(0xfff8ee, 1.2, 20);
  foil.position.set(0, 0, 3.5);
  scene.add(hemi, main, warm, cool, foil);

  const plane = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.5 }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -2;
  plane.receiveShadow = true;
  const macro = new THREE.Group();
  const micro = new THREE.Group();
  macro.add(micro);
  scene.add(plane, macro);

  type Print = { texture: THREE.Texture; ready: Promise<void> };
  type Exhibit = { mesh: ReturnType<typeof createHonorMesh>; ready: Promise<unknown> };
  const textures = new Map<string, Print>();
  const meshes = new Map<HonorArtifactConfig, Exhibit>();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const target = new THREE.Vector2();
  const rotation = new THREE.Vector2();
  const offset = new THREE.Vector2();
  const lastPoint = new THREE.Vector2();
  const momentum = new DragMomentum();
  let touchDrag = false;
  let engaged = false;
  let sensitivity = .01;
  let bounds: DOMRect | undefined;
  let lastActivity = performance.now();
  let selected: HonorArtifactConfig | undefined;
  let active: HonorArtifactConfig | undefined;
  let firstFrame: (() => void) | undefined;
  let pointerId: number | null = null;
  let disposed = false;
  let visible = false;
  let contextLost = false;
  let restoring = false;
  let raf = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let centerVisible = false;
  let restingDistance = 0;
  let opening: { mesh: Exhibit['mesh']; seconds: number } | undefined;

  function textureFor(url: string, uploadEarly: boolean, poster?: HTMLImageElement | null) {
    const cached = textures.get(url);
    if (cached) return cached;
    const image = poster ?? new Image();
    if (!poster) {
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.src = url;
    }
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    const ready = image.decode().then(() => {
      if (disposed) return;
      texture.needsUpdate = true;
      // Upload the two faces independently as they decode. The first visible
      // render no longer has to upload both scans and generate their mipmaps.
      if (uploadEarly && !contextLost && !document.hidden) renderer.initTexture(texture);
    }).catch((error) => {
      textures.delete(url);
      texture.dispose();
      throw error;
    });
    const print = { texture, ready };
    textures.set(url, print);
    return print;
  }

  function disposeMesh(mesh: Exhibit['mesh']) {
    mesh.geometry.dispose();
    mesh.material.forEach((material) => material.dispose());
  }

  function prepare(artifact: HonorArtifactConfig, poster: HTMLImageElement | null) {
    const cached = meshes.get(artifact);
    if (cached) return cached;
    const cover = artifact.recipe === 'shanghai-finalist';
    const front = textureFor(artifact.front.src, !!artifact.backTextureUrl, cover ? null : poster);
    const back = artifact.backTextureUrl ? textureFor(artifact.backTextureUrl, true, cover ? poster : null) : undefined;
    const mesh = createHonorMesh(artifact, front.texture, back?.texture);
    // The build supplies the original dimensions. Compile the actual materials
    // while the browser downloads and decodes both full-resolution faces.
    const ready = Promise.all([front.ready, back?.ready]).catch(error => {
      if (!disposed) disposeMesh(mesh);
      meshes.delete(artifact);
      throw error;
    });
    if (!meshes.size) renderer.compile(plane, camera, scene);
    renderer.compile(mesh, camera, scene);
    const exhibit = { mesh, ready };
    meshes.set(artifact, exhibit);
    return exhibit;
  }

  function updateCamera() {
    if (!active) return;
    const portrait = active.orientation === 'portrait';
    const mesh = meshes.get(active)?.mesh;
    if (!mesh) return;
    const halfWidth = mesh.geometry.parameters.width * mesh.scale.x / 2;
    const fitWidth = halfWidth * 1.08 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    restingDistance = Math.max(active.cameraDistance ?? (portrait ? 5.2 : 4.5), fitWidth);
    camera.position.z = restingDistance;
    camera.updateProjectionMatrix();
  }

  function resize() {
    bounds = undefined;
    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    // The largest desktop card is 44rem × 48rem at 2x. Smaller cards can use native phone density.
    const maxPixels = 704 * 768 * 4;
    const dpr = Math.min(window.devicePixelRatio || 1, Math.max(2, Math.sqrt(maxPixels / (width * height))));
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      renderer.setDrawingBufferSize(width, height, dpr);
    }
    camera.aspect = width / height;
    updateCamera();
    scheduleFrame();
  }

  function canDraw() {
    return active && selected === active && visible && !document.hidden && !disposed && !contextLost;
  }

  function scheduleFrame() {
    if (!raf && canDraw()) raf = requestAnimationFrame(draw);
  }

  function stop() {
    stopGesture();
    cancelAnimationFrame(raf);
    raf = lastFrame = 0;
  }

  function wake() {
    lastActivity = performance.now();
    scheduleFrame();
  }

  function draw(now: number) {
    raf = 0;
    if (!canDraw() || !active) return;
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 1 / 60;
    lastFrame = now;
    const idleTime = now - lastActivity;
    // Settle at display cadence instead of alternating a timer and a refresh tick.
    const motion = 1 - THREE.MathUtils.smootherstep(idleTime, 3500, 5500);
    elapsed += dt * motion;
    const ease = 1 - Math.pow(0.9, dt * 60);
    if (momentum.moving) target.y += momentum.advance(dt);
    const follow = 1 - Math.exp(-dt * (touchDrag ? 48 : pointerId === null ? 13 : 39));
    const lightEase = 1 - Math.pow(0.92, dt * 60);
    rotation.lerp(target, follow);
    macro.rotation.set(rotation.x, rotation.y, 0);
    if (opening) {
      // A preload or a sliver entering the viewport must not spend the reveal.
      if (!firstFrame && centerVisible) opening.seconds += dt;
      const shot = presentBooklet(opening.mesh, opening.seconds);
      macro.position.x = shot.pan;
      macro.rotation.y += shot.yaw;
      camera.position.z = restingDistance * shot.distance;
      if (shot.complete) {
        opening = undefined;
        mount.removeAttribute('data-unfolding');
      }
    }
    // Keep the foil responsive to touch without adding a second rotation
    // when a finger lands on the opposite side to catch a moving print.
    const parallax = touchDrag ? 0 : .15;
    micro.rotation.x += (offset.y * parallax - micro.rotation.x) * ease;
    micro.rotation.y += (offset.x * parallax - micro.rotation.y) * ease;
    const wave = Math.sin(elapsed * 1.5);
    micro.position.y = wave * (active.floatingAmplitude ?? 0.05);
    foil.position.x += (wave * 1.5 + offset.x * 3 - foil.position.x) * lightEase;
    foil.position.y += (Math.cos(elapsed) + offset.y * 3 - foil.position.y) * lightEase;
    renderer.render(scene, camera);
    if (restoring) {
      restoring = false;
      onContextChange(true);
    }
    firstFrame?.();
    firstFrame = undefined;
    if (motion > 0 || momentum.moving || (opening && centerVisible)) scheduleFrame();
    else lastFrame = 0;
  }

  function stopGesture() {
    const id = pointerId;
    pointerId = null;
    engaged = false;
    if (momentum.moving || id !== null) target.copy(rotation);
    momentum.reset();
    if (id !== null && mount.hasPointerCapture(id)) mount.releasePointerCapture(id);
  }

  function pointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    stopGesture();
    bounds = mount.getBoundingClientRect();
    touchDrag = event.pointerType === 'touch';
    sensitivity = touchDrag ? THREE.MathUtils.clamp(4.95 / bounds.width, .0108, .0168) : .01;
    momentum.reset(event.timeStamp);
    pointerId = event.pointerId;
    lastPoint.set(event.clientX, event.clientY);
    mount.setPointerCapture(pointerId);
    wake();
  }

  function pointerMove(event: PointerEvent) {
    if (!visible || !event.isPrimary) return;
    if (event.pointerType === 'touch' && event.pointerId !== pointerId) return;
    if (event.pointerId === pointerId) {
      const dx = event.clientX - lastPoint.x;
      const dy = event.clientY - lastPoint.y;
      // Leave native pan-y and pinch-zoom to the browser. Don't nudge the
      // exhibit while iOS is still deciding whether this is a page scroll.
      if (touchDrag && !engaged && (Math.abs(dx) < 2 || Math.abs(dx) < Math.abs(dy))) return;
      engaged = true;
      target.y += dx * sensitivity;
      target.x = THREE.MathUtils.clamp(target.x + dy * (touchDrag ? .006 : .01), -.5, .5);
      if (touchDrag) momentum.track(dx * sensitivity, event.timeStamp);
      lastPoint.set(event.clientX, event.clientY);
    } else if (event.pointerType === 'mouse') {
      touchDrag = false;
    }
    const rect = pointerId !== null && bounds ? bounds : mount.getBoundingClientRect();
    offset.set(
      THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1),
      THREE.MathUtils.clamp(1 - (event.clientY - rect.top) / rect.height * 2, -1, 1),
    );
    wake();
  }

  function pointerEnd(event: PointerEvent) {
    if (pointerId !== event.pointerId) return;
    if (event.type !== 'pointerup') { stopGesture(); return; }
    if (touchDrag && engaged) momentum.release(event.timeStamp);
    pointerId = null;
    if (mount.hasPointerCapture(event.pointerId)) mount.releasePointerCapture(event.pointerId);
    if (momentum.moving) wake();
  }

  function keyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    stopGesture();
    target.y += event.key === 'ArrowLeft' ? -Math.PI / 6 : Math.PI / 6;
    wake();
  }

  function syncVisibility() {
    if (canDraw()) wake();
    else stop();
  }

  function lost(event: Event) {
    event.preventDefault();
    contextLost = true;
    stop();
    onContextChange(false);
  }
  function restored() {
    contextLost = false;
    restoring = true;
    resize();
    wake();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    centerVisible = entry.intersectionRatio >= .55;
    syncVisibility();
  }, { threshold: [0, .55] });
  intersection.observe(mount);
  const observer = new ResizeObserver(resize);
  observer.observe(mount);
  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', syncVisibility);
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  mount.addEventListener('pointerdown', pointerDown);
  mount.addEventListener('pointermove', pointerMove, { passive: true });
  mount.addEventListener('pointerup', pointerEnd);
  mount.addEventListener('pointercancel', pointerEnd);
  mount.addEventListener('lostpointercapture', pointerEnd);
  mount.addEventListener('keydown', keyDown);

  return {
    async show(artifact: HonorArtifactConfig, poster: HTMLImageElement | null, onPresent: () => void) {
      stopGesture();
      touchDrag = false;
      selected = artifact;
      const { mesh, ready } = prepare(artifact, poster);
      await ready;
      if (disposed || selected !== artifact) return;
      firstFrame = onPresent;
      micro.clear();
      micro.add(mesh);
      active = artifact;
      opening = artifact.recipe === 'shanghai-finalist' ? { mesh, seconds: 0 } : undefined;
      mount.toggleAttribute('data-unfolding', !!opening);
      macro.position.x = 0;
      target.set(artifact.baseRotationX ?? 0.05, artifact.baseRotationY ?? (artifact.initialFace === 'back' ? Math.PI : 0));
      rotation.copy(target);
      micro.rotation.set(0, 0, 0);
      micro.position.set(0, 0, 0);
      offset.set(0, 0);
      updateCamera();
      wake();
    },
    dispose() {
      disposed = true;
      stop();
      observer.disconnect();
      intersection.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', syncVisibility);
      mount.removeEventListener('pointerdown', pointerDown);
      mount.removeEventListener('pointermove', pointerMove);
      mount.removeEventListener('pointerup', pointerEnd);
      mount.removeEventListener('pointercancel', pointerEnd);
      mount.removeEventListener('lostpointercapture', pointerEnd);
      mount.removeEventListener('keydown', keyDown);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      firstFrame = undefined;
      for (const { mesh } of meshes.values()) disposeMesh(mesh);
      for (const { texture } of textures.values()) texture.dispose();
      plane.geometry.dispose();
      plane.material.dispose();
      main.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
