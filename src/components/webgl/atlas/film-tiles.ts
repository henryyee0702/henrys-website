import * as THREE from 'three';

// Each dark cell leaves a point on the actual landmark, arcs above the
// contracting skyline, then lands on the enamel plate. The camera sees
// the tops of the tiles head-on at rest. There is no screen-space QR layer.
export function filmTiles(outline: THREE.Points, grid: string, ink: string) {
  const points = outline.geometry.getAttribute('position');
  const n = Math.sqrt(grid.length);
  const width = 1.30;
  const step = width / n;
  const starts: number[] = [], ends: number[] = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== '1') continue;
    const source = Math.floor((i * .61803398875 % 1) * points.count);
    starts.push(points.getX(source), points.getY(source), points.getZ(source));
    const x = i % n, y = Math.floor(i / n);
    // Reserve a solid optical black for the three finders, including
    // when a high-density screen resolves the seams between tiles.
    const finder = (x < 11 && (y < 11 || y >= n - 11)) || (x >= n - 11 && y < 11);
    ends.push((x + .5 - n / 2) * step, (y + .5 - n / 2) * step, Number(finder));
  }
  const box = new THREE.BoxGeometry();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(box.index);
  geometry.setAttribute('position', box.getAttribute('position'));
  geometry.setAttribute('normal', box.getAttribute('normal'));
  geometry.setAttribute('launch', new THREE.InstancedBufferAttribute(new Float32Array(starts), 3));
  geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(ends), 3));
  geometry.instanceCount = ends.length / 3;
  const phase = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { phase, stepSize: { value: step }, ink: { value: new THREE.Color(ink) } },
    vertexShader: `
      uniform float phase, stepSize;
      attribute vec3 launch;
      attribute vec3 cell;
      varying float flight, shade, glint, finder;
      varying vec2 facet;
      void main() {
        float seed = fract(float(gl_InstanceID) * .61803399);
        float delay = .045 + .12 * seed + .12 * clamp(1. - launch.y, 0., 1.);
        float t = smoothstep(delay, .69 + .18 * length(cell.xy) + .09 * seed, phase);
        float arc = sin(t * 3.14159265);
        vec3 p = mix(launch, vec3(cell.x,.055,cell.y), t);
        p.y += arc * (.20 + .52 * seed);
        float twist = arc * (.3 + seed);
        mat2 spin = mat2(cos(twist),sin(twist),-sin(twist),cos(twist));
        p.xz = spin * p.xz;
        finder = cell.z;
        facet = position.xz;
        vec3 tile = position;
        tile.xz = spin * tile.xz;
        tile.y *= mix(.5 + seed * 3., .38, t);
        float size = smoothstep(delay - .034, delay + .06, phase);
        p += stepSize * tile * size * (.29 + .716 * smoothstep(.32,.99,t));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
        shade = .68 + dot(normal,vec3(.135,.32,.09));
        flight = smoothstep(.58,1.,t);
        glint = arc * (1. + .45 * cos(seed * 12. + phase * 10.));
      }
    `,
    fragmentShader: `
      uniform vec3 ink;
      varying float flight, shade, glint, finder;
      varying vec2 facet;
      void main() {
        vec3 gold = vec3(1.,.50,.095) * (1. + glint * 1.7);
        // A shallow bevel catches the key light. Keep even the lit edge
        // dark enough to read at the scale of a phone camera.
        float bevel = smoothstep(.385,.49,max(abs(facet.x),abs(facet.y)));
        vec3 enamel = ink + bevel * vec3(.034,.022,.009) * (.6 - facet.x - facet.y);
        gl_FragColor = vec4(mix(gold,enamel * (1. - finder),flight) * shade,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const tiles = new THREE.Mesh(geometry, material);
  tiles.frustumCulled = false;
  // The four-module border is included in the grid. No ornament crosses it.
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(width, .028, width),
    new THREE.MeshBasicMaterial({ color: 0xfff4dd }),
  );
  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(width + .028, .018, width + .028),
    new THREE.MeshStandardMaterial({ color: 0xe1ad61, roughness: .26, metalness: .76 }),
  );
  const group = new THREE.Group();
  group.add(tiles, plate, lip);
  return {
    group,
    update(t: number) {
      phase.value = t;
      const growth = THREE.MathUtils.smoothstep(t, .34, .76);
      group.visible = t > .01;
      plate.visible = lip.visible = growth > 0;
      plate.scale.set(growth, 1, growth);
      lip.scale.copy(plate.scale);
      plate.position.y = .013 + .014 * growth;
      lip.position.y = plate.position.y - .008;
    },
    dispose() {
      group.removeFromParent();
      for (const item of [tiles, plate, lip]) {
        item.geometry.dispose();
        item.material.dispose();
      }
    },
  };
}
