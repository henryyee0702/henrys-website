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
        float arrival = .46 + height * .26 + seed * .08;
        float drift = 1. - smoothstep(arrival - .38, arrival, phase);
        float a = 2.0944 * lane + 2.7 * seed + 4.4 * drift + phase * 3.2;
        float radius = 1.04 + .32 * seed + .12 * sin(a * 2.);
        vec3 orbit = vec3(cos(a) * radius, .16 + .71 * seed + .14 * sin(a), sin(a) * radius);
        vec3 at = mix(position, orbit, drift);
        // Draw from the bottom up. Let the metal take over before a point
        // can shine through a finished window or the back of the model.
        intensity = smoothstep(.06, .36, phase) * (1. - smoothstep(arrival - .08, arrival + .11, phase));
        vec4 eye = modelViewMatrix * vec4(at, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((.018 + .052 * pow(seed, 6.)) * resolution * projectionMatrix[1][1] / -eye.z, 1., 44.);
        light = mix(vec3(.42,.72,1.), vec3(1.,.64,.27), step(.5, lane));
        intensity *= .55 + .4 * drift;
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

// Bridge the change in scale from a point on the globe to a brass pedestal.
// Etched circles contract around the dial as the buildings start to rise.
export function landingRings() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { phase: { value: 0 } },
    vertexShader: `
      varying vec2 local;
      void main() {
        local = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 local;
      uniform float phase;
      float stroke(float delta, float w) {
        return 1. - smoothstep(0., w, abs(delta));
      }
      void main() {
        float r = length(local), w = max(.0016, fwidth(r));
        float angle = atan(local.y, local.x) - phase * 4.3;
        float arc = .5 + .5 * cos(2. * angle);
        float major = pow(.5 + .5 * cos(angle * 12.), 4.);
        float marks = stroke(fract(angle * 19.0986 + .5) - .5, min(.48, w * 21.));
        float d = abs(r - .81);
        float ticks = smoothstep(.826, .838, r) * (1. - smoothstep(.854 + major * .06, .86 + major * .06, r));
        float ink = stroke(d, w * 1.45) + .44 * stroke(d - .036, w) + marks * ticks;
        float bloom = exp(-d * 23.) * (.12 + pow(arc, 16.));
        float intensity = smoothstep(0., .09, phase) * (1. - smoothstep(.22, .62, phase));
        gl_FragColor = vec4(1., .66, .27, intensity * (ink * (.3 + arc) + bloom));
      }
    `,
  });
  const rings = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  rings.rotation.x = -Math.PI / 2;
  rings.position.y = -.035;
  return rings;
}
