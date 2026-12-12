import * as THREE from 'three';
import type { AtlasPlace } from '@/content/atlas';

const RAD = Math.PI / 180;
export function pointAt(place: AtlasPlace) {
  const lat = place.lat * RAD, lon = place.lon * RAD;
  return new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
}

function arcPoints(from: AtlasPlace, to: AtlasPlace) {
  const a = pointAt(from), b = pointAt(to);
  const angle = a.angleTo(b);
  return Array.from({ length: 121 }, (_, i) => {
    const t = i / 120;
    if (angle < .0001) return a.clone().multiplyScalar(1.025);
    return a.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle))
      .normalize().multiplyScalar(1.025 + .067 * Math.sin(Math.PI * t));
  });
}

function glowImage() {
  const image = document.createElement('canvas');
  image.width = image.height = 96;
  const ink = image.getContext('2d')!;
  const glow = ink.createRadialGradient(48, 48, 0, 48, 48, 48);
  glow.addColorStop(0, '#fff9df');
  glow.addColorStop(.09, '#ffdb98');
  glow.addColorStop(.25, '#ffa33188');
  glow.addColorStop(.51, '#f89a432a');
  glow.addColorStop(1, '#f89a4300');
  ink.fillStyle = glow;
  ink.fillRect(0, 0, 96, 96);
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createRoutes(stage: HTMLElement, places: readonly AtlasPlace[]) {
  const group = new THREE.Group();
  const amber = new THREE.MeshBasicMaterial({ color: 0xffedd2, transparent: true });
  const ring = new THREE.MeshBasicMaterial({ color: 0xffc96f, transparent: true, side: THREE.DoubleSide });
  const pinGeometry = new THREE.SphereGeometry(.009, 16, 10);
  const ringGeometry = new THREE.RingGeometry(.021, .0235, 44);
  const glow = new THREE.SpriteMaterial({ map: glowImage(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'atlas-leaders');
  svg.setAttribute('aria-hidden', 'true');
  stage.append(svg);
  const markers = places.map(place => {
    const normal = pointAt(place), point = normal.clone().multiplyScalar(1.022);
    const pin = new THREE.Mesh(pinGeometry, amber);
    const bezel = new THREE.Mesh(ringGeometry, ring);
    const halo = new THREE.Sprite(glow);
    pin.position.copy(point);
    halo.position.copy(point);
    halo.scale.setScalar(.118);
    bezel.position.copy(point);
    bezel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    group.add(pin, bezel, halo);
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.append(path);
    const button = stage.querySelector<HTMLButtonElement>(`[data-map-point="${place.id}"]`)!;
    return { point, button, path, place, x: 0, y: 0, width: 0, height: 0 };
  });
  const taiwan = places.find(p => p.id === 'taiwan')!;
  const route = new THREE.MeshBasicMaterial({ color: 0xf5cd87, transparent: true, depthWrite: false });
  for (const p of places.filter(p => p.id !== 'taiwan')) {
    const curve = new THREE.CatmullRomCurve3(arcPoints(taiwan, p));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, .0018, 6, false), route));
  }

  const beacon = glow.clone();
  const head = new THREE.Sprite(beacon);
  head.scale.setScalar(.24);
  const filament = new THREE.BufferGeometry();
  const vertices = new THREE.Float32BufferAttribute(new Float32Array(121 * 3), 3);
  filament.setAttribute('position', vertices);
  const tailMaterial = new THREE.LineBasicMaterial({ color: 0xffefc9, transparent: true, depthWrite: false });
  const tail = new THREE.Line(filament, tailMaterial);
  // A second draw of the same arc spreads the light along the curved flight
  // path. Its phase comes from the shot rather than a forward-only clock.
  const light = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { cursor: { value: 0 }, intensity: { value: 1 } },
    vertexShader: `
      uniform float cursor;
      varying float strength;
      void main() {
        strength = smoothstep(0., 1., 1. - (cursor - float(gl_VertexID)) / 41.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = 6. + 34. * strength;
      }
    `,
    fragmentShader: `
      uniform float intensity;
      varying float strength;
      void main() {
        float r = length(gl_PointCoord - .5);
        float glow = exp(-r * 11.) * .63 + exp(-r * 44.);
        gl_FragColor = vec4(1., .58, .16, intensity * strength * glow);
      }
    `,
  });
  const wake = new THREE.Points(filament, light);
  tail.frustumCulled = wake.frustumCulled = false;
  group.add(head, tail, wake);
  head.visible = tail.visible = wake.visible = false;
  let path: THREE.Vector3[] = [];
  let currentRoute = '';
  function trace(from?: AtlasPlace, to?: AtlasPlace, travel = 0) {
    head.visible = tail.visible = wake.visible = travel > 0 && travel < 1;
    if (!head.visible) return;
    const origin = from ?? (to === taiwan ? places.find(p => p.id === 'san-diego')! : taiwan);
    const destination = to ?? taiwan;
    const id = origin.id + destination.id;
    if (id !== currentRoute) {
      currentRoute = id;
      path = arcPoints(origin, destination);
      path.forEach((p, n) => vertices.setXYZ(n, p.x, p.y, p.z));
      vertices.needsUpdate = true;
    }
    const progress = travel * 120;
    const i = Math.floor(progress);
    light.uniforms.cursor.value = progress;
    head.position.lerpVectors(path[i], path[i + 1], progress - i);
    const start = Math.max(0, i - 41);
    filament.setDrawRange(start, i - start + 1);
  }

  const v = new THREE.Vector3();
  function resize() {
    // Batch layout reads here. The flight itself performs only compositor writes.
    for (const m of markers) m.button.hidden = false;
    for (const m of markers) {
      m.width = m.button.offsetWidth;
      m.height = m.button.offsetHeight;
    }
  }

  function update(camera: THREE.Camera, width: number, height: number, zoom: number, bank = 0, passage = 0) {
    const alpha = 1 - THREE.MathUtils.smoothstep(zoom, 1.16, 1.6);
    const transit = THREE.MathUtils.smoothstep(Math.abs(bank), .05, 2.3);
    const label = alpha * (1 - transit) * (1 - THREE.MathUtils.smoothstep(passage, .006, .16));
    group.visible = alpha > 0;
    amber.opacity = glow.opacity = alpha;
    light.uniforms.intensity.value = tailMaterial.opacity = beacon.opacity = transit * alpha;
    ring.opacity = alpha * .72;
    route.opacity = alpha * (.89 - transit * .56);
    const boxes: { left: number; top: number; right: number; bottom: number }[] = [];
    for (const marker of markers) {
      const { point, button, path, place, width: w, height: h } = marker;
      v.copy(point).applyMatrix4(group.matrixWorld);
      const behind = v.z < .08 || zoom > 1.36 || label < .06;
      if (button.hidden !== behind) button.hidden = behind;
      if (behind) {
        if (path.hasAttribute('d')) path.removeAttribute('d');
        continue;
      }
      v.project(camera);
      const x = (v.x + 1) * width / 2, y = (1 - v.y) * height / 2;
      marker.x = x;
      marker.y = y;
      const outer = x < width / 2 ? -1 : 1;
      const gap = width < 500 ? 11 : 19;
      const side = Math.min(x, width - x) > w + gap + 5 ? outer : -outer;
      const upper = place.id === 'shanghai' || place.id === 'maryland';
      const left = Math.round(THREE.MathUtils.clamp(x + (side < 0 ? -w - gap : gap), 2, width - w - 2));
      const clampY = (value: number) => Math.round(THREE.MathUtils.clamp(value, 2, height - h - 2));
      const start = y - h / 2 + (upper ? -1 : 1) * (width > 510 ? 20 : 15);
      const offsets = upper ? [0, -1, 1, -2, 2] : [0, 1, -1, 2, -2];
      const top = offsets.map(n => clampY(start + n * h)).find(py => !boxes.some(b =>
        b.right > left && b.left < left + w && b.bottom > py && b.top < py + h)) ?? clampY(start);
      boxes.push({ left, top, right: left + w, bottom: top + h });
      const edge = left + (side === 1 ? 1 : w - 1);
      const anchor = top + h * .5;
      button.style.transform = `translate3d(${left}px,${top}px,0)`;
      const direction = side > 0 ? 'right' : 'left';
      if (button.dataset.side !== direction) button.dataset.side = direction;
      button.style.opacity = String(label);
      const line = `M${x.toFixed(1)} ${y.toFixed(1)}L${edge - side * 6} ${anchor}H${edge}`;
      if (path.getAttribute('d') !== line) path.setAttribute('d', line);
    }
    svg.style.opacity = String(label);
  }

  return {
    group, resize, trace, update,
    nearest(x: number, y: number) {
      let match: AtlasPlace | undefined;
      let radius = 23;
      for (const m of markers) {
        if (m.button.hidden) continue;
        const distance = Math.hypot(m.x - x, m.y - y);
        if (distance < radius) { radius = distance; match = m.place; }
      }
      return match;
    },
    dispose() {
      svg.remove();
      glow.map?.dispose();
      [amber, glow, ring, route, tailMaterial, beacon, light].forEach(m => m.dispose());
    },
  };
}
