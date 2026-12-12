import * as THREE from 'three';

export type Point = [x: number, y: number, z: number];
export type Finish = [color: number, roughness: number, metalness: number, emission?: number];

export const BRASS: Finish = [0xd6a761, .28, .83];
export const GOLD: Finish = [0xffd28a, .24, .62, .17];
export const SILVER: Finish = [0xbfc3bd, .32, .70];
export const DARK: Finish = [0x202936, .35, .62];
export const GLASS: Finish = [0x234455, .13, .50];
export const IVORY: Finish = [0xe6dbc1, .60, .18];
export const INK: Finish = [0x0b1722, .46, .38];
export const LAMP: Finish = [0xffb45e, .30, .15, 2.2];
export const TAU = Math.PI * 2;

type Batch = {
  geometry: THREE.BufferGeometry;
  transforms: THREE.Matrix4[];
  colors: THREE.Color[];
  finish: number[];
  panes: number[];
  rises: number[];
};
const up = new THREE.Vector3(0, 1, 0);
const identity: Point = [0, 0, 0];

// One instanced draw per shape, regardless of the number of floor slabs,
// mullions, lamp posts or facets. Units are relative to the radius of the dial.
export class Model {
  private readonly batches = new Map<string, Batch>();
  private readonly transform = new THREE.Object3D();
  private readonly sparks: number[] = [];
  private seed = 713;
  private rise: Point = [0, 0, 1];

  // Every component until the next cue rides the same lift, including
  // its lamps. Keep the roof, facade and highlights together.
  lift(depth: number, start: number, end: number) {
    this.rise = [depth, start, end];
  }

  // Rebuilding a chapter must leave every window and tree in the same place.
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private place(key: string, create: () => THREE.BufferGeometry, at: Point, size: Point, material: Finish,
    rotation: Point | THREE.Quaternion = identity, panes?: [number, number]) {
    let batch = this.batches.get(key);
    if (!batch) {
      batch = { geometry: create(), transforms: [], colors: [], finish: [], panes: [], rises: [] };
      this.batches.set(key, batch);
    }
    const o = this.transform;
    o.position.set(...at);
    o.scale.set(...size);
    if (rotation instanceof THREE.Quaternion) o.quaternion.copy(rotation);
    else o.rotation.set(...rotation, 'YXZ');
    o.updateMatrix();
    const [color, roughness, metalness, emission = 0] = material;
    batch.transforms.push(o.matrix.clone());
    batch.colors.push(new THREE.Color(color));
    batch.finish.push(roughness, metalness, emission, batch.transforms.length);
    batch.rises.push(...this.rise);
    batch.panes.push(panes?.[0] ?? 0, panes?.[1] ?? 0);
  }

  box(at: Point, size: Point, material: Finish, rotation = identity, panes?: [number, number]) {
    this.place('box', () => new THREE.BoxGeometry(), at, size, material, rotation, panes);
  }

  cylinder(at: Point, radius: number, height: number, material: Finish, top = radius, sides = 32, rotation = identity) {
    const taper = top / radius;
    this.place('c' + sides + '/' + taper.toFixed(4), () => new THREE.CylinderGeometry(taper, 1, 1, sides),
      at, [radius, height, radius], material, rotation);
  }

  ball(at: Point, radius: number, material: Finish, vertical = 1) {
    this.place('ball', () => new THREE.SphereGeometry(1, 24, 14), at, [radius, radius * vertical, radius], material);
  }

  leaves(at: Point, size: Point, material: Finish) {
    this.place('leaves', () => new THREE.IcosahedronGeometry(1, 0), at, size, material, [.3, this.random() * TAU, .1]);
  }

  ring(at: Point, radius: number, thickness: number, material: Finish, rotation: Point = [Math.PI / 2, 0, 0]) {
    const ratio = thickness / radius;
    this.place('r' + ratio.toFixed(4), () => new THREE.TorusGeometry(1, ratio, 6, radius > .6 ? 144 : 56),
      at, [radius, radius, radius], material, rotation);
  }

  beam(a: Point, b: Point, width: number, material: Finish, depth = width) {
    const vector = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const length = vector.length();
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, vector.normalize());
    this.place('box', () => new THREE.BoxGeometry(),
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [width, length, depth], material, rotation);
  }

  custom(key: string, create: () => THREE.BufferGeometry, at: Point, material: Finish, panes?: [number, number]) {
    this.place(key, create, at, [1, 1, 1], material, identity, panes);
  }

  lamp(at: Point, radius = .005) {
    this.cylinder(at, radius, radius * 1.7, LAMP, radius, 6);
    this.sparks.push(...at, radius, ...this.rise);
  }

  build(material: THREE.Material, glow: THREE.Material, depth?: THREE.Material) {
    const model = new THREE.Group();
    for (const batch of this.batches.values()) {
      const { geometry, transforms, colors, finish, panes } = batch;
      geometry.setAttribute('finish', new THREE.InstancedBufferAttribute(new Float32Array(finish), 4));
      geometry.setAttribute('panes', new THREE.InstancedBufferAttribute(new Float32Array(panes), 2));
      geometry.setAttribute('rise', new THREE.InstancedBufferAttribute(new Float32Array(batch.rises), 3));
      const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
      transforms.forEach((matrix, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colors[i]);
      });
      if (depth) mesh.customDepthMaterial = depth;
      mesh.castShadow = mesh.receiveShadow = true;
      model.add(mesh);
    }
    if (!this.sparks.length) return model;
    const dots = new THREE.BufferGeometry();
    const data = new THREE.InterleavedBuffer(new Float32Array(this.sparks), 7);
    dots.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 0));
    dots.setAttribute('radius', new THREE.InterleavedBufferAttribute(data, 1, 3));
    dots.setAttribute('rise', new THREE.InterleavedBufferAttribute(data, 3, 4));
    model.add(new THREE.Points(dots, glow));
    return model;
  }
}
