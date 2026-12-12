import * as THREE from 'three';

// Sample the actual architecture once, in the dial's coordinates. The ends
// of the trails are corners of buildings, lamps and structural members.
export function survey(city: THREE.Group, material: THREE.ShaderMaterial) {
  const vertices: number[] = [];
  const transform = new THREE.Matrix4(), p = new THREE.Vector3();
  for (const mesh of city.children) {
    if (!(mesh instanceof THREE.InstancedMesh)) continue;
    const attribute = mesh.geometry.getAttribute('position');
    const stride = Math.max(1, Math.floor(attribute.count / 9));
    for (let instance = 0; instance < mesh.count; instance++) {
      mesh.getMatrixAt(instance, transform);
      for (let i = 0; i < attribute.count; i += stride) {
        p.fromBufferAttribute(attribute, i).applyMatrix4(transform);
        if (p.y > .015) vertices.push(p.x, p.y, p.z);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function constellation() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { phase: { value: 0 }, resolution: { value: 1 } },
    vertexShader: `
      uniform float phase, resolution;
      varying vec3 light;
      varying float intensity;
      void main() {
        float id = float(gl_VertexID);
        float seed = fract(id * .61803399);
        float lane = mod(id, 3.);
        float height = clamp(position.y * .76, 0., 1.);
        float arrival = .35 + height * .43 + seed * .075;
        float drift = 1. - smoothstep(arrival - .38, arrival, phase);
        float a = 2.0944 * lane + 2.7 * seed + 4.4 * drift + phase * 3.2;
        // Lift fragments from the same circumference being cut into the land.
        float rise = smoothstep(.025, .4, phase);
        float radius = .93 + rise * (.24 * seed + .08 * sin(a * 2.));
        vec3 orbit = vec3(cos(a) * radius, .01 + rise * (.14 + .57 * seed + .13 * sin(a)), sin(a) * radius);
        vec3 at = mix(position, orbit, drift);
        // Draw from the bottom up. Let the metal take over before a point
        // can shine through a finished window or the back of the model.
        intensity = smoothstep(.045, .34, phase) * (1. - smoothstep(arrival - .08, arrival + .11, phase));
        vec4 eye = modelViewMatrix * vec4(at, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((.018 + .052 * pow(seed, 6.)) * resolution * projectionMatrix[1][1] / -eye.z, 1., 44.);
        light = mix(vec3(.42,.72,1.), vec3(1.,.64,.27), step(.5, lane));
        intensity *= .49 + .31 * drift;
      }
    `,
    fragmentShader: `
      varying vec3 light;
      varying float intensity;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float core = 1. - smoothstep(.04, .24, r);
        float halo = pow(max(0., 1. - r), 4.);
        gl_FragColor = vec4(light + core * .22, intensity * (core * .64 + halo * .38));
      }
    `,
  });
}
