import * as THREE from 'three';
import type { AtlasPlace } from '@/content/atlas';
import { Model, BRASS, DARK, GOLD, INK, SILVER, TAU } from './model';
import { kaohsiung, shanghai } from './waterfront';
import { maryland, sanDiego } from './campus';
import { cityFinishes, reflectionSurface } from './finishes';
import { constellation, survey } from './constellation';

const focal = 5.35;

type Place = AtlasPlace['id'];
const builders = { taiwan: kaohsiung, maryland, 'san-diego': sanDiego, shanghai };

export const framing = {
  taiwan: { yaw: -.23, pitch: .21, height: -.54 },
  maryland: { yaw: -.39, pitch: .26, height: -.52 },
  'san-diego': { yaw: .44, pitch: .28, height: -.36 },
  shanghai: { yaw: .16, pitch: .19, height: -.54 },
};

function makeDial() {
  const m = new Model();
  m.cylinder([0, -.077, 0], .91, .08, DARK, .958, 144);
  m.cylinder([0, -.042, 0], .965, .045, BRASS, .965, 144);
  m.cylinder([0, -.021, 0], .965, .017, INK, .965, 144);
  m.cylinder([0, -.008, 0], .96, .013, BRASS, .95, 144);
  m.cylinder([0, -.005, 0], .941, .012, INK, .94, 144);
  m.ring([0, .001, 0], .891, .0027, GOLD);
  m.ring([0, -.096, 0], .931, .007, SILVER);
  for (let i = 0; i < 180; i++) {
    const a = TAU * i / 180;
    const x = Math.sin(a), z = Math.cos(a);
    m.box([.966 * x, -.043, .966 * z], [.014, .032, .003], DARK, [0, a, .155]);
    m.box([.917 * x, .002, .917 * z], [.003, .002, i % 5 ? .012 : .032], i % 5 ? SILVER : GOLD, [0, a, 0]);
  }
  return m;
}

// The same harbour occupies the direct camera and the reflected camera.
// Render the water only on waterfront stops, never in the establishing shot.
export function createMiniature(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const mount = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(25, 1, .08, 220);
  const reflectedCamera = camera.clone();
  const materials = cityFinishes();
  const dial = makeDial().build(materials.metal, materials.glow);
  const water = reflectionSurface(materials);
  const exhibits = new Map<Place, THREE.Group>();
  const starlight = constellation();
  const outlines = new Map<Place, THREE.Points>();
  const profiles = new Map<Place, Float32Array>();
  const hemi = new THREE.HemisphereLight(0xd8e8ff, 0x9b754f, 1.25);
  const key = new THREE.DirectionalLight(0xffefd2, 2.68);
  key.position.set(-2.1, 3.1, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { top: 1.53, bottom: -1.05, left: -1.1, right: 1.1, near: .1, far: 8 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .002;
  key.shadow.bias = -.00015;
  key.shadow.autoUpdate = false;
  const rim = new THREE.DirectionalLight(0xa4d6ff, 3.22);
  rim.position.set(1.7, 1.3, -1.4);
  const bounce = new THREE.PointLight(0xffbd79, .32, 2.4);
  bounce.position.set(.85, .61, .98);
  scene.add(mount, rim, hemi, bounce);
  mount.add(dial, key, key.target, water.plane);
  const size = new THREE.Vector2();
  let current: Place | undefined;

  function prepare(id: Place) {
    if (exhibits.has(id)) return;
    const m = new Model();
    builders[id](m);
    const city = m.build(materials.metal, materials.glow, materials.depth);
    const outline = survey(city, starlight);
    outlines.set(id, outline);
    // Store the widest radius at each height once. This envelope covers
    // every yaw, so a tall off-axis spire never makes the camera hunt.
    const profile = new Float32Array(48);
    const points = outline.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const band = Math.min(profile.length - 1, Math.floor(points.getY(i) * 30));
      profile[band] = Math.max(profile[band], Math.hypot(points.getX(i), points.getZ(i)));
    }
    profiles.set(id, profile);
    city.add(outline);
    city.visible = false;
    exhibits.set(id, city);
    mount.add(city);
  }

  function frameCity(id: Place, pitch: number, scale: number, center: number) {
    prepare(id);
    const profile = profiles.get(id)!;
    const sin = Math.sin(pitch), cos = Math.cos(pitch);
    const project = (y: number, z: number) =>
      (y * cos - z * sin) * scale / (1 - (y * sin + z * cos) * scale / focal);
    // Bound the perspective silhouette, including the underside of the rim.
    const top = () => {
      let high = project(0, -.97);
      for (let i = 0; i < profile.length; i++) {
        const r = profile[i];
        if (r) high = Math.max(high, project((i + 1) / 30, r), project((i + 1) / 30, -r));
      }
      return high;
    };
    const vertical = top() - project(-.117, .97);
    if (vertical > 2.04) scale *= 2.04 / vertical;
    center = THREE.MathUtils.clamp(center, -1.034 - project(-.117, .97), 1.034 - top());
    return { scale, center };
  }

  function fitMirror() {
    renderer.getDrawingBufferSize(size);
    const factor = Math.min(.66, 1100 / Math.max(size.x, size.y));
    water.buffer.setSize(Math.floor(size.x * factor), Math.floor(size.y * factor));
  }

  // Warm the two actual render paths after the first globe frame. The
  // reflection is drawn offscreen, at the same resolution as in the shot.
  function prime() {
    if (current) return;
    prepare('taiwan');
    renderer.compile(scene, camera);
    fitMirror();
    const city = exhibits.get('taiwan')!;
    const target = renderer.getRenderTarget();
    reflectedCamera.position.set(0, -2, 5);
    reflectedCamera.lookAt(0, 0, 0);
    water.plane.visible = dial.visible = false;
    city.visible = key.shadow.needsUpdate = true;
    try {
      renderer.setRenderTarget(water.buffer);
      renderer.render(scene, reflectedCamera);
    } finally {
      renderer.setRenderTarget(target);
      dial.visible = true;
      city.visible = false;
    }
  }

  function draw(id: Place, position: THREE.Vector3, globeCamera: THREE.OrthographicCamera,
    scale: number, descent: number, yaw: number, pitch: number, time: number, exposure: number) {
    const { smoothstep } = THREE.MathUtils;
    const foundation = smoothstep(descent, .19, .518);
    if (foundation <= 0) return;
    prepare(id);
    if (current !== id) {
      if (current) exhibits.get(current)!.visible = false;
      current = id;
      exhibits.get(id)!.visible = true;
      key.shadow.needsUpdate = true;
    }
    const waterfront = id === 'shanghai' || id === 'taiwan';
    // Only refresh the full shadow map while the skyline is moving.
    const previous = materials.descent.value;
    if (previous !== descent && Math.min(previous, descent) < .95) key.shadow.needsUpdate = true;
    materials.descent.value = descent;
    materials.film.uniforms.filmAngle.value = exposure;
    dial.scale.y = .04 + .96 * smoothstep(descent, .235, .608);
    mount.rotation.y = yaw;
    renderer.getDrawingBufferSize(size);
    const phase = THREE.MathUtils.clamp((descent - .3) / .66, 0, 1);
    outlines.get(id)!.visible = phase > .045 && phase < .97;
    starlight.uniforms.phase.value = phase;
    starlight.uniforms.resolution.value = size.y;
    materials.resolution.value = size.y;
    materials.foundation.value = foundation;
    materials.pulse.value = THREE.MathUtils.euclideanModulo(time * .71, 1.46) - .15;
    const half = globeCamera.top;
    const distance = focal / scale;
    materials.film.uniforms.filmDistance.value = distance;
    camera.position.set(0, Math.sin(pitch) * distance, Math.cos(pitch) * distance);
    camera.lookAt(0, 0, 0);
    camera.aspect = globeCamera.right / half;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / focal));
    camera.updateProjectionMatrix();
    // Project the optical centre onto the location pin even while the world tilts.
    camera.projectionMatrix.elements[8] = -position.x / globeCamera.right;
    camera.projectionMatrix.elements[9] = -position.y / half;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    water.plane.visible = false;
    if (waterfront && foundation > .10) {
      fitMirror();
      water.time.value = time;
      reflectedCamera.copy(camera);
      reflectedCamera.position.y *= -1;
      reflectedCamera.lookAt(0, 0, 0);
      reflectedCamera.updateMatrixWorld();
      water.view.multiplyMatrices(reflectedCamera.projectionMatrix, reflectedCamera.matrixWorldInverse);
      dial.visible = false;
      renderer.setRenderTarget(water.buffer);
      renderer.render(scene, reflectedCamera);
      renderer.setRenderTarget(null);
      dial.visible = water.plane.visible = true;
    }
    // Share the planet's existing depth. The miniature uses perspective
    // for the buildings and reflections, while the atlas is orthographic.
    // At the tangent point match both depth and its local derivative.
    // A point z units closer projects to z * focal / (focal - z).
    const ortho = globeCamera.projectionMatrix.elements;
    const pinDepth = ortho[10] * (position.z - globeCamera.position.z) + ortho[14];
    const projection = camera.projectionMatrix;
    projection.elements[10] = ortho[10] * focal - pinDepth;
    projection.elements[14] = ortho[10] * focal * distance;
    camera.projectionMatrixInverse.copy(projection).invert();
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = true;
  }

  return {
    prepare,
    frameCity,
    setFilm: materials.film.select,
    prime,
    draw,
    releaseTargets() {
      // The static fallback has different dimensions. Detach the old GL
      // handles while the context is lost, before setSize runs on restore.
      water.buffer.dispose();
      key.shadow.dispose();
    },
    restore() { key.shadow.needsUpdate = true; },
    dispose() {
      materials.film.dispose();
      mount.traverse(o => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose();
      });
      water.buffer.dispose();
      water.plane.material.dispose();
      materials.glow.dispose();
      materials.depth.dispose();
      starlight.dispose();
      materials.metal.dispose();
      key.shadow.dispose();
    },
  };
}
