import * as THREE from 'three';
import { BRASS, DARK, GLASS, GOLD, INK, IVORY, Model, SILVER, TAU, type Finish, type Point } from './model';

const bronzeBark: Finish = [0x654b35, .7, .1];
const stone: Finish = [0xc2b6a0, .70, .08];
const copper: Finish = [0x46605b, .51, .49];
const brick: Finish = [0x9a513d, .84, .04];
const cream: Finish = [0xf3e7cb, .55, .09];
const shade: Finish = [0x373b43, .33, .28];
const bay: Finish = [0x3a6275, .12, .58];

function tree(m: Model, x: number, z: number, h: number, autumn: boolean) {
  m.cylinder([x, h * .32, z], .012, h * .64, bronzeBark, .007, 7);
  for (let j = 0; j < 22; j++) {
    const a = 2.39996 * j;
    const r = h * (.071 + .063 * m.random());
    const color = autumn ? [0x8d5027, 0xaa793a, 0x9d6437, 0xbc9041] : [0x345248, 0x375247, 0x5c745a, 0x315550];
    const spread = h * Math.sqrt(1 - ((j - 11) / 11) ** 2) * .168;
    const at: Point = [x + Math.cos(a) * spread, h * (.47 + j * .02 + m.random() * .036), z + Math.sin(a) * spread];
    if (j < 15 && j % 2 === 0) m.beam([x, .31 * h, z], at, .005, bronzeBark);
    m.leaves(at, [r, r * 1.25, r], [color[j % 4], .67, .17]);
  }
}

function portico(m: Model, x: number, y: number, z: number, r: number, h: number) {
  m.cylinder([x, y + h / 2, z], r, h, cream, r * .86, 16);
  for (const level of [y, y + h]) {
    m.box([x, level, z], [r * 2.65, r * .49, r * 2.65], IVORY);
    m.cylinder([x, level + (level === y ? .009 : -.009), z], r * 1.22, .008, stone, r * 1.22, 16);
  }
}

function archWindow(m: Model, at: Point, w: number, h: number, angle = 0) {
  const [x, y, z] = at, rot: Point = [0, angle, 0];
  const protrude = (d: number, dy = 0): Point => [x + d * Math.sin(angle), y + dy, z + d * Math.cos(angle)];
  m.box(at, [w + .012, h, .013], IVORY, rot);
  m.cylinder(protrude(0, h / 2), w / 2 + .006, .013, IVORY, w / 2 + .006, 16, [Math.PI / 2, angle, 0]);
  m.cylinder(protrude(.007, h / 2), w / 2, .006, GLASS, w / 2, 16, [Math.PI / 2, angle, 0]);
  m.box(protrude(.009), [w, h - .006, .005], GLASS, rot, [3, 6]);
  m.box(protrude(.012, .006), [.0027, h + .019, .003], GOLD, rot);
  m.box(protrude(.007, -h / 2), [w + .02, .008, .018], IVORY, rot);
}

export function maryland(m: Model) {
  m.lift(.65, .395, .78);
  // Brick nave and genuinely recessed portico, looking up the approach.
  m.box([0, .038, -.169], [.754, .075, 1.035], stone);
  m.box([0, .248, -.22], [.666, .373, .819], brick);
  for (const s of [-1, 1]) {
    m.lift(.65, .395, .78);
    for (let i = 0; i < 5; i++) archWindow(m, [s * .335, .257, -.55 + i * .163], .054, .176, s * Math.PI / 2);
    for (const y of [.097, .403, .435]) m.box([s * .337, y, -.22], [.024, .012, .83], IVORY);
    m.box([s * .176, .513, -.17], [.405, .024, .989], copper, [0, 0, -s * .43]);
    m.box([s * .36, .435, -.17], [.024, .023, .995], cream);
    for (let j = -5; j <= 5; j++) {
      m.beam([0, .61, -.17 + .093 * j], [s * .363, .446, -.17 + .093 * j], .004, SILVER);
    }
    m.lift(.39, .365, .67);
    m.box([s * .517, .008, -.069], [.271, .018, .995], [0x364d3a, .89, .04]);
    m.box([s * .449, .008, .535], [.31, .018, .193], [0x475535, .89, .04]);
    m.box([s * .389, .019, -.073], [.037, .009, .99], stone);
    m.box([s * .478, .019, .488], [.361, .01, .048], stone);
    for (let i = 0; i < 8; i++) {
      m.box([s * .575, .022, .493 - .133 * i], [.09, .012, .064], copper);
      m.box([s * .527, .038, .493 - .133 * i], [.018, .055, .014], SILVER);
      m.lamp([s * .527, .068, .493 - .133 * i], .004);
    }
    for (let i = 0; i < 4; i++) tree(m, s * (.517 + m.random() * .135), -.431 + i * .265, .215 + .14 * m.random(), true);
    for (let i = 0; i < 8; i++) m.leaves([s * (.425 + i * .036), .045, .427], [.049, .063, .046], copper);
  }
  m.lift(.65, .395, .78);
  m.box([0, .609, -.17], [.022, .019, 1.005], SILVER);
  for (const z of [.314, -.65]) {
    m.custom('pediment', () => {
      const profile = new THREE.Shape();
      profile.moveTo(-.363, 0); profile.lineTo(.363, 0); profile.lineTo(0, .165); profile.closePath();
      return new THREE.ExtrudeGeometry(profile, { depth: .015, bevelEnabled: false });
    }, [0, .441, z], cream);
    for (const s of [-1, 1]) m.beam([0, .605, z + .016], [s * .368, .442, z + .016], .018, IVORY, .039);
    m.box([0, .423, z], [.723, .047, .05], IVORY);
    m.box([0, .437, z], [.753, .012, .066], cream);
    m.box([0, .402, z], [.716, .005, .063], BRASS);
    m.cylinder([0, .502, z + .019], .039, .016, stone, .039, 28, [Math.PI / 2, 0, 0]);
    m.cylinder([0, .502, z + .026], .03, .014, GLASS, .03, 28, [Math.PI / 2, 0, 0]);
    m.box([0, .502, z + .034], [.003, .057, .003], IVORY);
    m.box([0, .502, z + .034], [.057, .003, .003], IVORY);
  }
  for (const x of [-.32, -.142, .142, .32]) portico(m, x, .08, .301, .021, .315);
  for (const x of [-.189, 0, .189]) {
    m.box([x, .148, .191], [.115, .15, .021], IVORY);
    m.box([x, .136, .204], [.077, .114, .011], shade);
    m.box([x, .136, .211], [.0025, .114, .003], BRASS);
    m.lamp([x + .049, .18, .214], .004);
    m.box([x, .221, .202], [.126, .015, .044], cream);
    archWindow(m, [x, .288, .193], .051, .085);
  }
  for (let i = 0; i < 12; i++) {
    m.box([0, .003 + i * .006, .694 - .029 * i], [.551, .006, .031], stone);
    if (i % 4 === 0) for (const s of [-1, 1]) {
      m.box([s * .285, .015 + i * .006, .694 - .029 * i], [.017, .052, .017], DARK);
      m.lamp([s * .285, .041 + i * .006, .694 - .029 * i], .005);
    }
  }
  for (const s of [-1, 1]) {
    m.beam([s * .285, .04, .704], [s * .285, .114, .346], .004, BRASS);
    tree(m, s * .419, .62, .196, true);
  }
  m.lift(1.405, .506, .933);
  const z = .017;
  m.box([0, .579, z], [.226, .222, .226], brick);
  for (const [y, w, h] of [[.678, .246, .032], [.756, .189, .131], [.816, .2, .017], [.935, .164, .02]]) {
    m.box([0, y, z], [w, h, w], IVORY);
  }
  // A four-sided clock with hour indices, lantern, octagonal colonnade and finial.
  m.cylinder([0, .886, z], .086, .135, cream, .086, 8);
  m.cylinder([0, 1.005, z], .055, .135, copper, .052, 8);
  for (let i = 0; i < 4; i++) {
    const angle = i * TAU / 4;
    const face = (x: number, y: number, distance: number): Point => [
      x * Math.cos(angle) + distance * Math.sin(angle), y, z - x * Math.sin(angle) + distance * Math.cos(angle),
    ];
    m.cylinder(face(0, .752, .097), .052, .012, DARK, .052, 32, [Math.PI / 2, angle, 0]);
    m.cylinder(face(0, .752, .105), .044, .005, cream, .044, 32, [Math.PI / 2, angle, 0]);
    for (let n = 0; n < 12; n++) {
      const a = TAU * n / 12;
      m.box(face(.034 * Math.sin(a), .752 + .034 * Math.cos(a), .108), [.003, .008, .003], DARK, [0, angle, -a]);
    }
    m.beam(face(0, .752, .11), face(.024, .775, .11), .004, INK);
    m.beam(face(0, .752, .11), face(-.02, .759, .11), .005, INK);
    for (let j = 0; j < 7; j++) m.box(face(0, .845 + .012 * j, .082), [.057, .006, .005], copper, [0, angle, 0]);
  }
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8;
    m.cylinder([.07 * Math.cos(a), 1.004, z + .07 * Math.sin(a)], .007, .124, IVORY, .006, 8);
  }
  m.cylinder([0, 1.073, z], .089, .022, IVORY, .079, 8);
  m.cylinder([0, 1.214, z], .07, .265, copper, .004, 8);
  m.cylinder([0, 1.36, z], .003, .048, GOLD, .003, 8);
  m.ball([0, 1.383, z], .009, GOLD);
}

function traces(m: Model) {
  // Gold traces and through-vias lead out from under the library's concrete arms.
  for (let side = 0; side < 4; side++) {
    const a = side * TAU / 4;
    const p = (x: number, z: number): Point => [x * Math.cos(a) + z * Math.sin(a), .008, z * Math.cos(a) - x * Math.sin(a)];
    for (let i = -5; i <= 5; i++) {
      const x = i * .055, mid = .49 + (.018 * (5 - Math.abs(i)));
      const end = .715 + .118 * m.random();
      const x2 = x * 1.43;
      m.beam(p(x, .313), p(x, mid), .004, GOLD);
      if (i !== 0) m.beam(p(x, mid), p(x2, mid + Math.abs(x2 - x)), .004, GOLD);
      m.beam(p(x2, mid + Math.abs(x2 - x)), p(x2, end), .004, GOLD);
      m.cylinder(p(x2, end), .014, .006, BRASS, .014, 12);
      if (i % 3 === 1) m.lamp(p(x2, end), .007);
    }
  }
}

function terrace(reach: number, steps: number) {
  const edge = .247;
  const step = (reach - edge) / steps;
  const plan: [number, number][] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const corner = (x: number, z: number) => {
      plan.push([x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)]);
    };
    corner(-edge, reach);
    for (let j = 0; j < steps; j++) {
      corner(edge + step * j, reach - step * j);
      corner(edge + step * j, reach - step * (j + 1));
    }
  }
  return plan;
}

export function sanDiego(m: Model) {
  m.lift(.024, .31, .54);
  traces(m);
  m.lift(.99, .41, .904);
  m.box([0, .035, 0], [.845, .062, .845], stone);
  m.box([0, .073, 0], [.778, .025, .778], SILVER);
  m.box([0, .193, 0], [.528, .221, .528], GLASS, [0, 0, 0], [15, 2]);
  // Upper storeys step out, then back in. Four runs of concrete supports
  // keep the undercroft open on all sides of the cruciform tower.
  for (let face = 0; face < 4; face++) {
    const angle = face * TAU / 4;
    const p = (x: number, y: number, z: number): Point => [
      x * Math.cos(angle) + z * Math.sin(angle), y, z * Math.cos(angle) - x * Math.sin(angle),
    ];
    for (const x of [-.234, -.078, .078, .234]) {
      m.box(p(x, .19, .355), [.04, .247, .074], stone, [0, angle, 0]);
      m.beam(p(x, .294, .351), p(x, .544, .761), .048, stone, .052);
      m.beam(p(x, .127, .25), p(x, .216, .36), .015, SILVER);
      m.lamp(p(x, .094, .389), .005);
    }
    m.box(p(0, .273, .355), [.555, .039, .078], IVORY, [0, angle, 0]);
    m.box(p(0, .297, .356), [.555, .008, .094], GOLD, [0, angle, 0]);
  }
  for (const [i, reach] of [.397, .584, .777, .584, .397].entries()) {
    const base = .311 + .117 * i;
    const footprint = terrace(reach, 4 - Math.abs(i - 2));
    const deck = () => {
      const path = new THREE.Shape(footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
      const slab = new THREE.ExtrudeGeometry(path, {
        depth: .017, bevelEnabled: true, bevelThickness: .001, bevelSize: .001, bevelSegments: 1,
      });
      return slab.rotateX(-Math.PI / 2);
    };
    m.custom('terrace' + reach, deck, [0, base - .008, 0], stone);
    m.custom('terrace' + reach, deck, [0, base + .096, 0], stone);
    // Use a single footprint for both slabs and a continuous recessed
    // curtain wall. The inside corners stay enclosed from every viewing angle.
    const inset = 1 - .026 / reach;
    for (let k = 0; k < footprint.length; k++) {
      const [x, z] = footprint[k], [x2, z2] = footprint[(k + 1) % footprint.length];
      const dx = x2 - x, dz = z2 - z, w = Math.hypot(dx, dz);
      const cx = (x + x2) * inset * .5, cz = (z + z2) * inset * .5;
      const rot: Point = [0, -Math.atan2(dz, dx), 0];
      m.box([cx, base + .052, cz], [w * inset + .007, .095, .013], bay, rot, [Math.round(w * 32), 2]);
      m.box([x * inset, base + .052, z * inset], [.014, .104, .014], SILVER);
      m.box([cx, base + .014, cz], [w * inset + .005, .005, .018], GOLD, rot);
      if (w > .35) {
        for (const f of [-.442, -.147, .147, .442]) {
          m.box([cx + f * dx, base + .052, cz + f * dz], [.007, .092, .022], DARK, rot);
          m.box([cx + f * dx, base - .011, cz + f * dz], [.022, .024, .058], stone, rot);
        }
      }
    }
  }
  m.box([0, .921, 0], [.378, .072, .225], SILVER, [0, 0, 0], [14, 2]);
  m.box([0, .96, 0], [.39, .012, .24], IVORY);
  m.lift(.28, .36, .71);
  for (const s of [-1, 1]) for (const d of [-1, 1]) {
    tree(m, s * .508, d * .542, .219, false);
    tree(m, s * .625, d * .456, .173, false);
    tree(m, s * .466, d * .63, .142, false);
  }
}
