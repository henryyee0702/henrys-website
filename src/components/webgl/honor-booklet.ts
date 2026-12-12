import * as THREE from 'three';

const hinges = new WeakMap<THREE.BufferGeometry, (angle: number) => void>();

export function foldBooklet(geometry: THREE.BufferGeometry, angle: number) {
  hinges.get(geometry)?.(angle);
}

export function createBookletGeometry(width: number, height: number) {
  const geometry = new THREE.BoxGeometry(width, height, .022);
  const leaf = new THREE.BoxGeometry(width / 2, height, .022);
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], groups: number[][] = [[], [], []];
  const source = leaf.attributes;
  for (let page = 0; page < 2; page++) {
    const first = positions.length / 3;
    for (let i = 0; i < source.position.count; i++) {
      positions.push(source.position.getX(i) + (page ? 1 : -1) * width / 4, source.position.getY(i), source.position.getZ(i));
      normals.push(source.normal.getX(i), source.normal.getY(i), source.normal.getZ(i));
      const face = Math.floor(i / 4);
      const u = source.uv.getX(i);
      uvs.push(face === 4 ? (page + u) / 2 : face === 5 ? (1 - page + u) / 2 : u, source.uv.getY(i));
    }
    leaf.groups.forEach((group, face) => {
      const groupIndices = groups[face < 4 ? 0 : face - 3];
      for (let j = group.start; j < group.start + group.count; j++) groupIndices.push(first + leaf.index!.getX(j));
    });
  }
  leaf.dispose();
  const pos = new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.Float32BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',pos); geometry.setAttribute('normal',normal);
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2)); geometry.setIndex(groups.flat());
  geometry.clearGroups();
  let offset = 0;
  groups.forEach((indices,i) => {geometry.addGroup(offset,indices.length,i);offset += indices.length;});
  // The spine passes through the origin. Each leaf keeps flat normals and both printed faces.
  hinges.set(geometry, angle => {
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let i = 0; i < pos.count; i++) {
      const k = i * 3, sin = i < pos.count / 2 ? s : -s;
      pos.setXYZ(i, positions[k] * c + positions[k+2] * sin, positions[k+1], -positions[k] * sin + positions[k+2] * c);
      normal.setXYZ(i, normals[k] * c + normals[k+2] * sin, normals[k+1], -normals[k] * sin + normals[k+2] * c);
    }
    pos.needsUpdate = normal.needsUpdate = true;
  });
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(width/2,height/2,.022));
  foldBooklet(geometry, .13);
  return geometry;
}
