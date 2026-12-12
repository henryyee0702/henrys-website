import * as THREE from 'three';

export function cityFinishes() {
  const descent = { value: 1 };
  // The camera pass, shadow pass and mirrored pass share the same slots.
  // Only the instance translation changes. Windows and normals keep their
  // proportions even when just the lantern of a tower clears the ground.
  const lift = `
    attribute vec3 rise;
    uniform float descent;
    float remaining() {
      return rise.x * (1. - smoothstep(rise.y, rise.z, descent));
    }
  `;
  function rising(source: string) {
    const project = THREE.ShaderChunk.project_vertex.replace('instanceMatrix', 'raised');
    const world = THREE.ShaderChunk.worldpos_vertex.replace('instanceMatrix', 'raised');
    return lift + source.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mat4 raised = instanceMatrix;
      raised[3].y -= remaining();
    `).replace('#include <project_vertex>', project).replace('#include <worldpos_vertex>', world);
  }
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = shader => {
    shader.uniforms.descent = descent;
    shader.vertexShader = rising(shader.vertexShader);
  };
  const resolution = { value: 1 };
  const pulse = { value: 0 };
  const foundation = { value: 1 };
  const gilding = { value: 0 };
  const metal = new THREE.MeshStandardMaterial();
  metal.onBeforeCompile = shader => {
    shader.uniforms.descent = descent;
    shader.uniforms.pulse = pulse;
    shader.uniforms.foundation = foundation;
    shader.uniforms.gilding = gilding;
    const attributes = `
      varying vec3 vSite;
      varying float vDrop, vLandmark;
      varying vec4 vFinish;
      varying vec2 vCells, vPanel;
    `;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute vec4 finish;
      attribute vec2 panes;
      ${attributes}
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vSite = (raised * vec4(position, 1.)).xyz;
      vDrop = remaining();
      vLandmark = step(.0001, rise.x);
      vFinish = finish;
      vCells = panes * step(abs(normal.y), .8);
      vPanel = uv;
    `);
    shader.vertexShader = rising(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      ${attributes}
      uniform float pulse, foundation, gilding;
      float noiseAt(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      // Let the brass perimeter reveal the map from the rim inward.
      // Hidden foundations must not be visible to the reflected camera.
      float radius = length(vSite.xz);
      if (vDrop > 0. && vSite.y < .003) discard;
      float edge = radius + foundation - 1.;
      if (edge < 0.) discard;
      float trim = (1. - smoothstep(0., .031, edge)) * (1. - smoothstep(.78, 1., foundation));
      float base = (1. - smoothstep(.003, .034, vSite.y)) * smoothstep(.0, .08, vDrop);
      totalEmissiveRadiance += vec3(1., .51, .12) * (.69 * trim + base * .42) + diffuseColor.rgb * vFinish.z;
      if (vFinish.y > .58 && vSite.y > .002 && vSite.y < .021) {
        float wave = length(vSite.xz) - pulse;
        totalEmissiveRadiance += vec3(1., .55, .12) * exp(-wave * wave * 1100.);
      }
      float windowPane = 0.;
      if (vCells.x > 0.) {
        vec2 cell = vPanel * vCells;
        vec2 stroke = min(vec2(.32), max(fwidth(cell), vec2(.004)));
        vec2 pane = smoothstep(vec2(.04, .12) - stroke * .45, vec2(.04, .12) + stroke * .55, .5 - abs(fract(cell) - .5));
        windowPane = pane.x * pane.y;
        float random = noiseAt(floor(cell) + vec2(vFinish.w * 17., 0.));
        float occupied = smoothstep(.72, .90, random);
        vec3 glass = diffuseColor.rgb * (.48 + .64 * random);
        diffuseColor.rgb = mix(vec3(.024, .032, .043), glass, windowPane);
        vec3 interior = mix(vec3(1., .52, .175), vec3(.76, .91, 1.), step(.96, random));
        totalEmissiveRadiance += interior * occupied * windowPane * (.16 + .58 * noiseAt(floor(cell)));
      }
    `).replace('#include <roughnessmap_fragment>', `
      float roughnessFactor = mix(vFinish.x, .17, windowPane);
    `).replace('#include <metalnessmap_fragment>', `
      float metalnessFactor = vFinish.y;
    `).replace('#include <opaque_fragment>', `
      // Long strip lights in the studio roll across glass and brushed metal
      // as the visitor turns the model. Stone and brick retain a diffuse finish.
      vec3 eye = normalize(vViewPosition);
      vec3 r = reflect(-eye, normal);
      float fresnel = pow(1. - clamp(dot(eye, normal), 0., 1.), 4.);
      float soft = roughnessFactor * roughnessFactor;
      float leftPanel = 1. - smoothstep(.025, .122 + soft, abs(r.x + .56 + r.y * .35));
      float rightPanel = 1. - smoothstep(.015, .08 + soft, abs(r.x - .79 + r.y * .12));
      float horizon = 1. - smoothstep(.025, .23 + soft, abs(r.y - .11));
      vec3 studio = vec3(1., .81, .54) * leftPanel + vec3(.74, .88, 1.) * rightPanel;
      studio += vec3(.32, .45, .59) * (.42 + horizon + .5 * r.y);
      vec3 coating = mix(vec3(.045), diffuseColor.rgb, metalnessFactor);
      outgoingLight += studio * (coating + .29 * fresnel) * (1. - roughnessFactor);
      float grain = noiseAt(floor(vSite.xz * 860.) + floor(vSite.y * 630.));
      outgoingLight *= 1. + (grain - .5) * .14 * roughnessFactor;
      outgoingLight *= mix(.72, 1., smoothstep(0., .14, vSite.y));
      // Windows in the tiny twelve-o'clock relief can be misread as QR
      // finders. Let the building catch a continuous gold reflection.
      if (gilding * vLandmark > 0.) {
        float highlight = dot(outgoingLight, vec3(.21,.72,.07));
        float sheenWeight = highlight / (highlight + .26);
        vec3 foil = mix(vec3(.54,.325,.12),vec3(.97,.55,.21),sheenWeight);
        outgoingLight = mix(outgoingLight, foil, gilding);
      }
      #include <opaque_fragment>
    `);
  };
  const glow = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { descent, resolution },
    vertexShader: `
      ${lift}
      uniform float resolution;
      attribute float radius;
      varying float activeLight;
      void main() {
        vec3 lamp = position;
        lamp.y -= remaining();
        activeLight = smoothstep(.001, .003, lamp.y);
        vec4 eye = modelViewMatrix * vec4(lamp, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(radius * 10. * projectionMatrix[1][1] * resolution / -eye.z, 1., 124.);
      }
    `,
    fragmentShader: `
      varying float activeLight;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float alpha = pow(max(0., 1. - d), 3.);
        gl_FragColor = vec4(1., .63, .19, alpha * activeLight * .83);
      }
    `,
  });
  return { metal, glow, depth, descent, resolution, pulse, foundation, gilding };
}

export function reflectionSurface(foundation: THREE.IUniform<number>) {
  const buffer = new THREE.WebGLRenderTarget(640, 640, { depthBuffer: true, generateMipmaps: false });
  const view = new THREE.Matrix4();
  const time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { reflection: { value: buffer.texture }, reflectedView: { value: view }, time, foundation },
    vertexShader: `
      uniform mat4 reflectedView;
      varying vec4 projected;
      varying vec2 p;
      void main() {
        p = vec2(position.x, -position.y);
        projected = reflectedView * modelMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D reflection;
      uniform float time, foundation;
      varying vec4 projected;
      varying vec2 p;
      void main() {
        if (p.y < .224 || length(p) + foundation < 1.) discard;
        vec2 uv = projected.xy / projected.w * .5 + .5;
        float ripple = sin(p.y * 177. + 1.4 * sin(p.x * 22. + time) + time);
        ripple += .55 * sin(p.y * 461. + p.x * 17. + time * 1.7);
        ripple += .27 * sin(p.y * 773. - 22. * p.x + time * 2.8);
        vec2 offset = vec2(.005, .013) * ripple * (.3 + p.y);
        vec3 mirrored = texture2D(reflection, uv + offset).rgb;
        vec3 water = vec3(.005, .016, .027) + vec3(.016, .031, .051) * (.51 + .33 * ripple);
        water += vec3(.098, .067, .033) * smoothstep(1.23, 1.77, ripple);
        gl_FragColor = vec4(water + .55 * mirrored, 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const plane = new THREE.Mesh(new THREE.CircleGeometry(.894, 144), material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = .005;
  return { buffer, view, time, plane };
}
