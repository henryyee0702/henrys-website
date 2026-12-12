import * as THREE from 'three';
import { BRASS, DARK, GLASS, GOLD, INK, IVORY, Model, SILVER, TAU, type Finish, type Point } from './model';

const jade: Finish = [0x135755, .23, .47];
const bronze: Finish = [0x9f6948, .36, .48];
const pearl: Finish = [0xa63155, .24, .45];
const quartz: Finish = [0x6aa1b2, .16, .55];

function quay(m: Model) {
  m.lift(.08, .345, .55);
  m.box([0, .014, .18], [1.67, .03, .083], DARK);
  m.box([0, .031, .203], [1.68, .004, .01], GOLD);
  for (let i = -13; i <= 13; i++) {
    const x = i * .063;
    m.box([x, .015, .222], [.014, .034, .01], BRASS);
    m.beam([x, .03, .195], [x, .068, .195], .002, SILVER);
    m.lamp([x, .069, .195], .0036);
  }
  // The horizon alternates towers, mechanical penthouses and setbacks.
  for (let row = 0; row < 3; row++) {
    const z = -.52 + row * .16;
    const n = 5 + row;
    for (let i = -n; i <= n; i++) {
      const x = i * .107 + .022 * (m.random() - .5);
      if (row === 2 && Math.abs(x) < .38) continue;
      const h = .07 + (.29 + Math.abs(x) * .32) * (.28 + m.random() * .65);
      const offset = .075 * Math.abs(x) + row * .021;
      m.lift(h + .062, .355 + offset, .61 + offset);
      const w = .056 + m.random() * .046;
      const finish = [DARK, GLASS, INK, quartz][Math.floor(4 * m.random())];
      m.box([x, h / 2, z], [w, h, .111], finish, [0, .04 * i, 0], [6, Math.round(h * 44)]);
      m.box([x, h + .009, z], [w * .7, .018, .078], SILVER);
      if (m.random() > .45) {
        m.beam([x, h, z], [x, h + .046, z], .002, GOLD);
        m.lamp([x, h + .046, z], .0028);
      }
    }
  }
  // A low two-deck ferry gives the river and the skyline a common scale.
  m.lift(.14, .47, .73);
  const z = .49;
  m.box([-.12, .016, z], [.265, .035, .065], INK, [0, -.08, 0]);
  m.box([-.12, .036, z], [.251, .009, .069], GOLD, [0, -.08, 0]);
  m.box([-.128, .053, z], [.198, .032, .057], IVORY, [0, -.08, 0], [15, 1]);
  m.box([-.11, .073, z], [.218, .008, .067], SILVER, [0, -.08, 0]);
  m.box([-.073, .084, z], [.072, .018, .048], BRASS, [0, -.08, 0], [6, 1]);
  m.beam([-.11, .078, z], [-.11, .122, z], .003, SILVER);
  m.lamp([-.11, .122, z], .003);
  for (let i = 0; i < 8; i++) m.lamp([-.208 + i * .024, .058, z + .032 + .002 * i], .002);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const dx = .012 * i;
      m.box([-.27 - dx, .011, z - .021 + side * (.032 + dx * .48)], [.012, .0009, .0018], SILVER, [0, side * .44, 0]);
    }
  }
}

function crane(m: Model, x: number, z: number, h: number) {
  const p = (dx: number, y: number, dz = 0): Point => [x + dx * h, y * h, z + dz * h];
  for (const side of [-.12, .12]) {
    m.beam(p(-.24, 0, side), p(-.14, .54, side), .014, bronze);
    m.beam(p(.24, 0, side), p(.14, .54, side), .014, bronze);
    m.beam(p(.12, .54, side), p(-.04, 1, side), .009, GOLD);
    m.beam(p(-.19, .54, side), p(-.04, 1, side), .008, BRASS);
    m.beam(p(-.04, 1, side), p(-.85, .85, side), .002, SILVER);
    m.beam(p(-.04, 1, side), p(.45, .405, side), .002, SILVER);
    m.beam(p(-.85, .85, side), p(.45, .405, side), .012, bronze);
  }
  m.box(p(0, .54), [h * .52, .022, h * .41], GOLD);
  m.box(p(.12, .60), [h * .22, h * .16, h * .28], DARK, [0, 0, 0], [3, 1]);
  m.beam(p(-.68, .79), p(-.68, .28), .0018, GOLD);
  m.box(p(-.68, .27), [.031, .01, .033], BRASS);
  m.lamp(p(-.04, 1), .005);
}

export function kaohsiung(m: Model) {
  quay(m);
  // Tuntex, seen across the harbour. The through-opening, raised eaves and
  // paired shoulders follow the proportions of the owner's 85 Tower film.
  m.lift(1.43, .39, .94);
  const z = -.035;
  m.box([0, .092, z], [.55, .184, .311], bronze, [0, 0, 0], [14, 10]);
  for (let i = 0; i < 5; i++) m.box([0, .036 + i * .036, z], [.56, .006, .32], BRASS);
  for (let i = -4; i <= 4; i++) m.box([.061 * i, .091, .123], [.008, .184, .012], bronze);
  for (const sign of [-1, 1]) {
    const x = sign * .145;
    m.box([x, .433, z], [.18, .5, .226], GLASS, [0, 0, 0], [11, 29]);
    for (const dx of [-.077, .077]) {
      m.box([x + dx, .435, z], [.029, .507, .232], jade);
      m.box([x + dx, .435, z + .117], [.002, .505, .002], GOLD);
    }
    for (const y of [.24, .54, .631]) m.box([x, y, z], [.185, .012, .23], DARK);
    for (let i = 0; i < 11; i++) {
      const lift = .045 * Math.pow((i + 1) / 11, 2.3);
      m.box([sign * (.137 + i * .0091), .68 + lift / 2, z], [.0092, lift + .008, .219], jade);
    }
  }
  m.box([0, .617, z], [.118, .135, .193], GLASS, [0, 0, 0], [6, 7]);
  m.box([0, .548, z], [.112, .006, .194], GOLD);
  m.box([0, .965, z], [.194, .566, .2], GLASS, [0, 0, 0], [13, 39]);
  for (const x of [-.083, .083]) {
    m.box([x, .968, z], [.03, .58, .206], jade);
    for (const side of [-1, 1]) {
      m.box([x, .97, z + side * .104], [.003, .58, .003], BRASS);
      m.box([x, 1.264, z + side * .087], [.033, .045, .034], jade);
      m.lamp([x, 1.287, z + side * .087], .003);
    }
  }
  for (const s of [-1, 1]) {
    m.box([s * .098, .966, z], [.008, .564, .133], GLASS, [0, 0, 0], [11, 39]);
    m.box([s * .238, .433, z], [.008, .495, .152], GLASS, [0, 0, 0], [10, 29]);
    m.box([s * .241, .433, z + .08], [.003, .496, .004], BRASS);
  }
  for (const y of [.92, 1.079, 1.183]) m.box([0, y, z], [.198, .012, .202], INK);
  m.cylinder([0, 1.26, z], .085, .023, BRASS, .054, 8);
  for (let i = 0; i < 4; i++) m.cylinder([0, 1.277 + i * .012, z], .045 - i * .008, .013, i % 2 ? SILVER : jade, .036 - i * .008, 10);
  m.cylinder([0, 1.361, z], .006, .083, SILVER, .002, 10);
  m.lamp([0, 1.406, z], .005);
  m.lift(.32, .41, .71);
  crane(m, -.54, .06, .30);
  crane(m, -.395, .066, .235);
  m.lift(.27, .46, .755);
  // Concert hall and stepped terraces at the edge of the water.
  for (let i = 0; i < 9; i++) {
    const h = .076 + .16 * Math.exp(-(((i - 3) / 2.6) ** 2));
    const x = .321 + i * .05;
    m.box([x, h / 2, .052], [.046, h, .175], SILVER, [0, 0, -.13], [3, 6]);
    m.box([x + h * .067, h, .05], [.051, .006, .185], IVORY);
    m.lamp([x, .05, .144], .004);
  }
}

// A stack of rotated, tapering rounded triangles. Wrap the duplicate seam
// vertex at u=1 so the glass facade continues through the final bay.
function twist() {
  const points: number[] = [], uv: number[] = [], indices: number[] = [];
  const levels = 38, segments = 51;
  for (let j = 0; j <= levels; j++) {
    const v = j / levels;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const r = (.133 - .054 * v) * (1 + .107 * Math.cos(u * TAU * 3));
      const angle = u * TAU - 2.09 * v;
      points.push(Math.cos(angle) * r, v * 1.335 + .054 * Math.cos(u * TAU) * v ** 15, Math.sin(angle) * r);
      uv.push(u, v);
      if (i < segments && j < levels) {
        const n = i + (segments + 1) * j;
        indices.push(n, n + segments + 1, n + 1, n + 1, n + segments + 1, n + segments + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function shanghai(m: Model) {
  quay(m);
  m.lift(1.20, .37, .84);
  const x = -.411, z = .014;
  for (let i = 0; i < 3; i++) {
    const a = TAU * i / 3 + .28, dx = Math.cos(a), dz = Math.sin(a);
    m.beam([x + dx * .158, 0, z + dz * .158], [x + dx * .031, .231, z + dz * .031], .027, IVORY);
    m.cylinder([x + dx * .031, .549, z + dz * .031], .013, .737, SILVER, .013, 12);
  }
  for (const [y, r] of [[.263, .117], [.82, .082], [.967, .034]]) {
    m.ball([x, y, z], r, pearl);
    for (const f of [-.44, -.12, .13, .4]) {
      m.cylinder([x, y + f * r, z], Math.sqrt(1 - f * f) * r + .002, r * .103, f > 0 ? GOLD : DARK);
    }
    for (let j = 0; j < 24; j++) m.lamp([x + Math.cos(j * TAU / 24) * r, y + r * .2, z + Math.sin(j * TAU / 24) * r], r * .026);
  }
  for (let i = 0; i < 5; i++) {
    m.cylinder([x, .436 + i * .059, z], .048, .02, i % 2 ? pearl : BRASS);
    m.cylinder([x, .445 + i * .059, z], .049, .003, GOLD);
    for (const side of [-1, 1]) {
      m.beam([x + side * .027, .39 + .059 * i, z + .029], [x - side * .027, .449 + .059 * i, z + .029], .0025, SILVER);
    }
  }
  m.cylinder([x, 1.033, z], .014, .287, SILVER, .003);
  m.lamp([x, 1.18, z], .005);
  // The World Financial Center has a real trapezoidal aperture.
  m.lift(1.10, .415, .89);
  const tx = -.084, tz = -.24;
  m.box([tx, .47, tz], [.163, .94, .104], GLASS, [0, 0, 0], [10, 52]);
  for (const s of [-1, 1]) {
    m.beam([tx + s * .11, 0, tz], [tx + s * .066, .941, tz], .027, quartz, .111);
    m.beam([tx + s * .066, .936, tz], [tx + s * .047, 1.081, tz], .024, SILVER, .111);
    m.beam([tx + s * .11, 0, tz + .056], [tx + s * .047, 1.084, tz + .056], .004, GOLD);
  }
  m.box([tx, 1.076, tz], [.117, .019, .112], SILVER);
  m.box([tx, 1.085, tz], [.115, .004, .114], GOLD);
  m.lift(1.045, .445, .87);
  const jx = .101;
  m.box([jx, .245, .003], [.178, .49, .158], DARK, [0, 0, 0], [11, 26]);
  for (let j = 0; j < 8; j++) {
    const a = TAU * j / 8;
    m.box([jx + .095 * Math.cos(a), .25, .003 + .095 * Math.sin(a)], [.014, .50, .014], SILVER);
  }
  for (let i = 0; i < 11; i++) {
    const r = .106 - i * .007, h = .052 - i * .003;
    const y = .49 + i * .052 - .0015 * i * (i - 1);
    m.cylinder([jx, y + h * .5, .003], r * .91, h, GLASS, r * .91, 8);
    m.cylinder([jx, y, .003], r, .011, i % 2 ? BRASS : GOLD, r * .95, 8);
    for (let n = 0; n < 8; n++) m.box([jx + r * .94 * Math.sin(TAU * n / 8), y + h / 2, .003 + r * .94 * Math.cos(TAU * n / 8)], [.009, h, .009], SILVER);
  }
  m.cylinder([jx, .958, .003], .034, .132, GOLD, .003, 8);
  m.lamp([jx, 1.024, .003], .004);
  m.lift(1.41, .457, .948);
  const sx = .347, sz = -.135;
  m.custom('shanghai-tower', twist, [sx, 0, sz], quartz, [46, 72]);
  m.cylinder([sx, 1.251, sz], .067, .134, INK);
  for (let k = 0; k < 3; k++) {
    let previous: Point | undefined;
    for (let i = 0; i <= 30; i++) {
      const v = i / 30, r = (.133 - .054 * v) * 1.111, a = k * TAU / 3 - 2.09 * v;
      const p: Point = [sx + r * Math.cos(a), v * 1.335 + .054 * Math.cos(k * TAU / 3) * v ** 15, sz + r * Math.sin(a)];
      if (previous) m.beam(previous, p, .004, SILVER);
      else m.lamp(p, .003);
      previous = p;
    }
  }
  m.lamp([sx - .044, 1.389, sz - .075], .005);
  m.lift(.31, .43, .69);
  for (const dx of [-.68, -.606, -.227, .577, .65, .738]) {
    const h = .126 + m.random() * .16;
    m.box([dx, h / 2, .024], [.07, h, .136], bronze, [0, 0, 0], [4, 11]);
    m.box([dx, h, .024], [.073, .008, .145], GOLD);
  }
}
