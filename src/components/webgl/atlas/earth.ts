import * as THREE from 'three';
import type { EarthMaps } from './maps';

function createStars() {
  const positions = new Float32Array(720 * 3);
  let seed = 2731;
  for (let i = 0; i < positions.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    positions[i] = seed / 4294967296;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const offset = new THREE.Vector2();
  const density = { value: 1 };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    uniforms: { offset: { value: offset }, density },
    vertexShader: `
      uniform vec2 offset;
      uniform float density;
      varying float intensity;
      void main() {
        vec2 p = (position.xy - .5) * 2.34 + offset * (.28 + .72 * position.z);
        float falloff = 1. - smoothstep(.62, .99, max(abs(p.x),abs(p.y)));
        intensity = (.08 + .73 * pow(position.z, 5.)) * falloff;
        gl_Position = vec4(p, .99, 1.);
        gl_PointSize = max(1., density * (.61 + 1.21 * position.z * position.z));
      }
    `,
    fragmentShader: `
      varying float intensity;
      void main() {
        float core = 1. - smoothstep(.04, .49, distance(gl_PointCoord, vec2(.5)));
        gl_FragColor = vec4(.89, .88, .82, core * intensity);
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = -12;
  points.frustumCulled = false;
  return { points, offset, density };
}

export function createEarth(renderer: THREE.WebGLRenderer, images: EarthMaps) {
  // Decode and upload each full-size map as it arrives. The sphere and its
  // shaders can be prepared while the network is still delivering the relief.
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const color = new THREE.Texture(), height = new THREE.Texture(), cities = new THREE.Texture();
  color.colorSpace = THREE.SRGBColorSpace;
  async function upload(map: THREE.Texture, image: HTMLImageElement) {
    await image.decode();
    map.image = image;
    map.anisotropy = anisotropy;
    map.wrapS = THREE.RepeatWrapping;
    map.needsUpdate = true;
    if (!document.hidden && !renderer.getContext().isContextLost()) renderer.initTexture(map);
  }
  const nightMap = { value: cities };
  const ready = Promise.allSettled([
    upload(color, images.relief), upload(height, images.height), upload(cities, images.lights),
  ]).then(([day, terrain, night]) => {
    if (day.status === 'rejected' || terrain.status === 'rejected') throw new Error('Atlas relief unavailable');
    if (night.status === 'rejected') {
      cities.dispose();
      nightMap.value = new THREE.DataTexture(new Uint8Array(4), 1, 1);
      nightMap.value.needsUpdate = true;
    }
  });
  const sun = { value: new THREE.Vector2(-.622, .783).normalize() };
  const stars = createStars();
  const landing = { value: 0 };
  const span = { value: new THREE.Vector2(1, 1) };
  const viewport = { value: new THREE.Vector2() };
  const world = { value: new THREE.Vector2(0, 1) };
  const surface = new THREE.MeshStandardMaterial({
    map: color, bumpMap: height, bumpScale: .066, displacementMap: height, displacementScale: .021,
    roughness: .57, metalness: .33, transparent: true,
  });
  surface.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { sun, landing, viewport, world, nightMap });
    shader.vertexShader = 'varying vec3 radial;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      radial = normalMatrix * normal;
    `);
    shader.fragmentShader = `
      varying vec3 radial;
      uniform sampler2D nightMap;
      uniform vec2 sun;
      uniform vec2 viewport;
      uniform vec2 world;
      uniform float landing;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 pole = normalize(radial);
      float daylight = smoothstep(-.45, .81, dot(pole, vec3(sun, -.21)));
      float land = smoothstep(.034, .15, diffuseColor.g);
      vec2 gridUV = vMapUv * vec2(24., 12.);
      vec2 grid = abs(fract(gridUV + .5) - .5) / max(fwidth(gridUV), vec2(.00001));
      float engraved = (1. - smoothstep(.02, .76, min(grid.x, grid.y))) * smoothstep(.04, .26, pole.z);
      float lights = texture2D(nightMap, vMapUv).r;
      float haze = texture2D(nightMap, vMapUv, 2.6).r;
      diffuseColor.rgb *= mix(vec3(.6, .85, 1.), vec3(1., .965, .907), land);
    `).replace('#include <opaque_fragment>', `
      float rim = 1. - clamp(pole.z, 0., 1.);
      float orbit = clamp(dot(pole.xy, sun), 0., 1.);
      float scatter = pow(orbit, 11.);
      outgoingLight *= .18 + .94 * daylight;
      outgoingLight += vec3(.0023,.007,.014) * (.53 + .25 * land);
      float ridges = clamp(dot(normal - pole, vec3(-.7, .58, .25)), -.4, .44);
      outgoingLight *= 1. + ridges * 1.54;
      outgoingLight += (1. - land) * diffuseColor.rgb * vec3(.22,.31,.36);
      outgoingLight += vec3(.015, .034, .047) * pow(rim, 2.) * (1. - daylight);
      outgoingLight = mix(outgoingLight, vec3(.15, .17, .18), engraved * .14);
      vec3 tungsten = mix(vec3(1., .365, .063), vec3(1.34, .87, .39), lights);
      outgoingLight += (tungsten * lights * 1.26 + vec3(.40,.127,.018) * haze) * (1.12 - daylight * .62);
      outgoingLight += vec3(.14,.32,.56) * (.2 + daylight) * pow(rim, 10.);
      outgoingLight += vec3(1.24,.73,.32) * scatter * (.08 * pow(rim, 2.) + 3.4 * pow(rim, 11.));
      outgoingLight += vec3(.68,.88,.98) * pow(rim, 34.) * (.3 + 1.7 * daylight);
      outgoingLight *= 1. - landing * .81;
      vec2 screen = abs(gl_FragCoord.xy / viewport * 2. - 1.);
      float matte = (1. - smoothstep(.62, 1., screen.x)) * (1. - smoothstep(.66, 1., screen.y));
      diffuseColor.a *= mix(1., matte, smoothstep(1., 1.33, world.y));
      #include <opaque_fragment>
    `);
  };
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 288, 180), surface);
  sphere.renderOrder = -5;

  // A backlit limb and engraved degree marks share the planet's physical
  // radius. The corona stays on the light axis when the visitor turns Earth.
  const atmosphere = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    uniforms: { span, world, sun, landing },
    vertexShader: `
      varying vec2 frame;
      void main() {
        frame = position.xy;
        gl_Position = vec4(position.xy, .999, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 frame;
      uniform vec2 span, world, sun;
      uniform float landing;
      float tick(float d, float w) { return 1. - smoothstep(.0, w, abs(d)); }
      void main() {
        vec2 p = (frame * span - vec2(0., world.x)) / world.y;
        float r = length(p);
        if (r < .99 || r > 1.47) discard;
        float d = max(0., r - 1.003);
        float light = pow(max(0., dot(p/r, sun)), 10.);
        float px = max(.0006, length(fwidth(p)));
        float axis = atan(p.y, p.x) / 6.283185307;
        float ring = tick(r - 1.057, px * .74) * .4 + tick(r - 1.084, px * .6) * .13;
        float major = tick((fract(axis * 12. + .5) - .5) * .54, px);
        float minor = tick((fract(axis * 120. + .5) - .5) * .054, px);
        ring += (minor * .6 + major) * smoothstep(1.061, 1.063, r) * (1. - smoothstep(1.071 + major * .021, 1.073 + major * .021, r));
        vec3 rgb = vec3(.34,.50,.73) * (.42 * exp(-d * 61.) + .16 * exp(-d * 14.));
        rgb += vec3(1.,.62,.27) * light * (.81 * exp(-d * 15.) + .6 * exp(-d * 61.));
        rgb += vec3(.81,.7,.5) * ring * .59 * (1. - landing);
        float crop = smoothstep(0., .102, 1. - max(abs(frame.x), abs(frame.y)));
        float alpha = clamp(max(max(rgb.r,rgb.g),rgb.b), 0., 1.);
        gl_FragColor = vec4(rgb / max(alpha, .001), alpha * crop * (1. - landing * .56));
      }
    `,
  }));
  atmosphere.renderOrder = -10;
  atmosphere.frustumCulled = false;
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { landing },
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv - .5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 p;
      uniform float landing;
      void main() {
        vec2 q = vec2(p.x, p.y * .53);
        float r = length(q);
        float streak = exp(-abs(q.x) * 10.) * exp(-abs(q.y) * 630.);
        vec3 glow = vec3(1.,.57,.21) * (.44 * exp(-r * 17.) + .63 * exp(-r * 51.));
        glow += vec3(1.,.84,.55) * (1.65 * exp(-r * 151.) + .84 * streak);
        glow += vec3(1.) * exp(-r * 340.);
        float a = clamp(glow.r, .001, 1.);
        gl_FragColor = vec4(glow / a, a * (1. - smoothstep(.19,.265,r)) * (1. - landing));
      }
    `,
  }));
  flare.renderOrder = 5;
  return {
    ready, sphere, flare, atmosphere, stars: stars.points,
    update(zoom: number, y: number, blend: number, half: number, aspect: number, angle: number, longitude: number) {
      landing.value = blend;
      sun.value.set(Math.cos(angle), Math.sin(angle));
      span.value.set(half * aspect, half);
      renderer.getDrawingBufferSize(viewport.value);
      stars.offset.set(Math.sin(longitude) * .11, Math.cos(longitude) * .025 + .11 * blend);
      stars.density.value = Math.min(renderer.getPixelRatio(), viewport.value.y / 560);
      world.value.set(y, zoom);
      flare.scale.set(1.2 * zoom, .636 * zoom, 1);
      flare.position.set(sun.value.x * zoom * 1.008, sun.value.y * zoom * 1.008 + y, 2.9);
    },
    dispose() {
      surface.dispose(); color.dispose(); height.dispose(); nightMap.value.dispose();
      atmosphere.material.dispose(); flare.material.dispose(); stars.points.material.dispose();
    },
  };
}
