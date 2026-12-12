import * as THREE from 'three';
import type { HonorArtifactConfig } from '@/content/achievements';
import { IdleTracker } from '@/lib/adaptive-render';
import { createHonorMesh } from './honor-artifact-materials';
import { foldBooklet } from './honor-booklet';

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

  const loader = new THREE.TextureLoader();
  const textures = new Map<string, Promise<THREE.Texture>>();
  const meshes = new Map<HonorArtifactConfig, ReturnType<typeof createHonorMesh>>();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const target = new THREE.Vector2();
  const offset = new THREE.Vector2();
  const lastPoint = new THREE.Vector2();
  const idle = new IdleTracker();
  let selected: HonorArtifactConfig | undefined;
  let active: HonorArtifactConfig | undefined;
  let pointerId: number | null = null;
  let disposed = false;
  let visible = false;
  let contextLost = false;
  let raf = 0;
  let timer = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let hinge = .13;
  let hingeTarget = .13;
  let raking = false;
  let lightMix = 0;

  function textureFor(url: string) {
    const cached = textures.get(url);
    if (cached) return cached;
    const pending = loader.loadAsync(url).then((texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = anisotropy;
      return texture;
    }).catch((error) => {
      textures.delete(url);
      throw error;
    });
    textures.set(url, pending);
    return pending;
  }

  function updateCamera() {
    if (!active) return;
    const portrait = active.orientation === 'portrait';
    const mesh = meshes.get(active);
    if (!mesh) return;
    const halfWidth = mesh.geometry.parameters.width * mesh.scale.x / 2;
    const fitWidth = halfWidth * 1.08 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    camera.position.z = Math.max(active.cameraDistance ?? (portrait ? 5.2 : 4.5), fitWidth);
    camera.updateProjectionMatrix();
  }

  function resize() {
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
    clearTimeout(timer);
    timer = 0;
    if (!raf && canDraw()) raf = requestAnimationFrame(draw);
  }

  function stop() {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    timer = raf = lastFrame = 0;
  }

  function wake() {
    idle.ping();
    clearTimeout(timer);
    timer = 0;
    scheduleFrame();
  }

  function draw(now: number) {
    raf = 0;
    if (!canDraw() || !active) return;
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 1 / 60;
    lastFrame = now;
    elapsed += dt;
    const ease = 1 - Math.pow(0.9, dt * 60);
    const lightEase = 1 - Math.pow(0.92, dt * 60);
    if (active.recipe === 'shanghai-finalist' && Math.abs(hingeTarget - hinge) > .0001) {
      hinge += (hingeTarget - hinge) * ease;
      const booklet = meshes.get(active);
      if (booklet) {
        foldBooklet(booklet.geometry, hinge);
        booklet.position.z = -Math.sin(hinge) * booklet.geometry.parameters.width / 4;
      }
    }
    macro.rotation.x += (target.x - macro.rotation.x) * ease;
    macro.rotation.y += (target.y - macro.rotation.y) * ease;
    micro.rotation.x += (offset.y * 0.15 - micro.rotation.x) * ease;
    micro.rotation.y += (offset.x * 0.15 - micro.rotation.y) * ease;
    const wave = Math.sin(elapsed * 1.5);
    micro.position.y = wave * (active.floatingAmplitude ?? 0.05);
    lightMix = THREE.MathUtils.lerp(lightMix, raking ? 1 : 0, lightEase);
    main.position.set(3 - 7.6 * lightMix, 2 - 1.35 * lightMix, 4 - 2.1 * lightMix);
    hemi.intensity = .6 - .12 * lightMix;
    warm.intensity = .4 + .36 * lightMix;
    foil.position.x += (wave * 1.5 + offset.x * 3 - 2.7 * lightMix - foil.position.x) * lightEase;
    foil.position.y += (Math.cos(elapsed) + offset.y * 3 + .45 * lightMix - foil.position.y) * lightEase;
    foil.position.z = 3.5 - 1.8 * lightMix;
    renderer.render(scene, camera);
    if (idle.idle) {
      timer = window.setTimeout(scheduleFrame, 25);
    } else {
      scheduleFrame();
    }
  }

  function pointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    pointerId = event.pointerId;
    lastPoint.set(event.clientX, event.clientY);
    mount.setPointerCapture(pointerId);
    wake();
  }

  function pointerMove(event: PointerEvent) {
    if (!visible || !event.isPrimary) return;
    const rect = mount.getBoundingClientRect();
    offset.set(
      THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1),
      THREE.MathUtils.clamp(1 - (event.clientY - rect.top) / rect.height * 2, -1, 1),
    );
    if (event.pointerId === pointerId) {
      target.y += (event.clientX - lastPoint.x) * 0.01;
      target.x = THREE.MathUtils.clamp(target.x + (event.clientY - lastPoint.y) * 0.01, -0.5, 0.5);
      lastPoint.set(event.clientX, event.clientY);
    }
    wake();
  }

  function pointerEnd(event: PointerEvent) {
    if (pointerId !== event.pointerId) return;
    pointerId = null;
    if (mount.hasPointerCapture(event.pointerId)) mount.releasePointerCapture(event.pointerId);
  }

  function keyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    target.y += event.key === 'ArrowLeft' ? -Math.PI / 6 : Math.PI / 6;
    wake();
  }

  function syncVisibility() {
    if (canDraw()) scheduleFrame();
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
    resize();
    onContextChange(true);
    wake();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncVisibility();
  });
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
    setRakingLight(enabled: boolean) { raking = enabled; wake(); },
    setClosed(closed: boolean) {
      if (active?.recipe !== 'shanghai-finalist') return;
      hingeTarget = closed ? 1.52 : .13;
      target.y = closed ? 1.42 : active.baseRotationY ?? -.10;
      wake();
    },
    async show(artifact: HonorArtifactConfig) {
      selected = artifact;
      let mesh = meshes.get(artifact);
      if (!mesh) {
        const [front, back] = await Promise.all([
          textureFor(artifact.frontTextureUrl),
          artifact.backTextureUrl ? textureFor(artifact.backTextureUrl) : undefined,
        ]);
        if (disposed || selected !== artifact) return;
        mesh = meshes.get(artifact) ?? createHonorMesh(artifact, front, back);
        meshes.set(artifact, mesh);
      }
      micro.clear();
      micro.add(mesh);
      active = artifact;
      if (artifact.recipe === 'shanghai-finalist') {
        hinge = hingeTarget = .13;
        foldBooklet(mesh.geometry, hinge);
        mesh.position.z = -Math.sin(hinge) * mesh.geometry.parameters.width / 4;
      }
      target.set(artifact.baseRotationX ?? 0.05, artifact.baseRotationY ?? (artifact.initialFace === 'back' ? Math.PI : 0));
      macro.rotation.set(target.x, target.y, 0);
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
      for (const mesh of meshes.values()) {
        mesh.geometry.dispose();
        mesh.material.forEach((material) => material.dispose());
      }
      // A download can finish after the viewer unmounts.
      for (const texture of textures.values()) void texture.then((value) => value.dispose(), () => {});
      plane.geometry.dispose();
      plane.material.dispose();
      main.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
