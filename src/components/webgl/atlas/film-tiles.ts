import * as THREE from 'three';

// A single projector looking straight down the local Y axis. All surfaces
// (including the river) use the same optical centre and physical scale.
// The encoded data is one texel per module, never a plane in front of the city.
export function filmInlay() {
  const uniforms = {
    filmGrid: { value: null as THREE.DataTexture | null },
    filmInk: { value: new THREE.Color() },
    filmDistance: { value: 1 },
    filmAngle: { value: 0 },
  };
  let current = '';
  function select(grid: string, ink: string) {
    if (current === grid) return;
    const n = Math.sqrt(grid.length);
    const cells = new Uint8Array(grid.length);
    for (let i = 0; i < cells.length; i++) {
      const x = i % n, y = Math.floor(i / n);
      // Each 7×7 finder and its one-module separator need even contrast.
      // A reflection crossing that border can look like an extra bar.
      const left = x >= 3 && x < 12, top = y >= 3 && y < 12;
      const finder = (left && (top || (y >= n - 12 && y < n - 3))) ||
        (top && x >= n - 12 && x < n - 3);
      cells[i] = grid[i] === '1' ? (finder ? 255 : 128) : (finder ? 32 : 0);
    }
    const texture = new THREE.DataTexture(cells, n, n, THREE.RedFormat);
    texture.needsUpdate = true;
    uniforms.filmGrid.value?.dispose();
    uniforms.filmGrid.value = texture;
    uniforms.filmInk.value.set(ink);
    current = grid;
  }
  return { uniforms, select, dispose: () => uniforms.filmGrid.value?.dispose() };
}

export const inlayShader = `
  uniform sampler2D filmGrid;
  uniform vec3 filmInk;
  uniform float filmDistance, filmAngle;
  vec3 inlay(vec3 surface, vec3 site) {
    if (filmAngle <= 0.) return surface;
    // Back-project each fragment through the overhead lens. A mark on
    // a spire must be smaller than the corresponding mark at sea level.
    vec2 uv = .5 + site.xz * (filmDistance / (filmDistance - site.y)) / 1.316;
    // Continue the enamel around the curved plinth. The clamped texture
    // edge is the blank quiet zone, so no square plate ever covers a roof.
    if (length(site.xz) > .937) return surface;
    float cell = texture2D(filmGrid, uv).r;
    vec2 bevel = abs(fract(uv * vec2(textureSize(filmGrid, 0))) - .5);
    float edge = smoothstep(.422, .497, max(bevel.x, bevel.y));
    float light = dot(surface, vec3(.2126,.7152,.0722));
    float luster = light / (light + .38);
    float roof = smoothstep(.025, .34, site.y);
    vec3 gold = vec3(1.,.59,.19) * (.36 + luster);
    vec3 patina = surface / (surface + vec3(.57));
    vec3 dark = filmInk * (.64 + .92 * luster) + gold * (.035 * roof + .029 * edge);
    vec3 ivory = vec3(.96,.864,.716) * (.94 - .28 * roof) + .26 * patina;
    if (cell > .08) ivory = vec3(.96,.88,.76);
    vec3 enamel = cell > .8 ? vec3(0.) : (cell > .2 ? dark : ivory);
    // The plaza reveals the plan before the roofs catch the light. Keep
    // the material's relief in both the light and the dark parts of the code.
    float street = 1. - smoothstep(.018,.082,site.y);
    float gild = smoothstep(0.,.28,filmAngle) * (.12 + street * .45);
    surface = mix(surface, gold, gild * step(.2,cell) * (.68 + edge * .32));
    float coat = smoothstep(.03 + .27 * (1. - street), .95, filmAngle);
    enamel = mix(enamel, surface, smoothstep(.865,.937,length(site.xz)));
    return mix(surface, enamel, coat);
  }
`;
