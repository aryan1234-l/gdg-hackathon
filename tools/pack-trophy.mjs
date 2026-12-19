// Run with node tools/pack-trophy.mjs when the station trophy changes.
// The page only needs the untransformed triangles and their linear base colours.
// Combine them into one indexed mesh, keeping separate vertices at material seams.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const glb = readFileSync('assets/models/gdg_labyrinth_trophy.glb');
const jsonEnd = 20 + glb.readUInt32LE(12);
const { nodes, meshes, materials, accessors, bufferViews } = JSON.parse(glb.toString('utf8', 20, jsonEnd));

function read(index, componentType, type) {
  const a = accessors[index];
  const view = bufferViews[a.bufferView];
  assert(a.type === type && a.componentType === componentType && !view.byteStride);
  const offset = glb.byteOffset + jsonEnd + 8 + (view.byteOffset || 0) + (a.byteOffset || 0);
  return type === 'VEC3' ? new Float32Array(glb.buffer, offset, a.count * 3)
    : new Uint32Array(glb.buffer, offset, a.count);
}

const positions = [], colours = [], indices = [];
for (const id of nodes[0].children) {
  const node = nodes[id];
  assert(!node.matrix && !node.translation && !node.scale && !node.rotation && !node.children);
  for (const p of meshes[node.mesh].primitives) {
    assert(p.mode === 4 && !materials[p.material].doubleSided);
    const colour = materials[p.material].pbrMetallicRoughness.baseColorFactor.slice(0, 3);
    const offset = positions.length / 3;
    for (const i of read(p.indices, 5125, 'SCALAR')) indices.push(i + offset);
    const xyz = read(p.attributes.POSITION, 5126, 'VEC3');
    for (const v of xyz) positions.push(Math.round(v * 4096));
    for (let i = 0; i < xyz.length; i++) colours.push(Math.round(colour[i % 3] * 255));
  }
}
assert(positions.every(v => v >= -32768 && v <= 32767) && positions.length / 3 < 65536);
// Little-endian vertex count, XYZ, triangle indices, RGB. See loadTrophy in mascot.js.
writeFileSync('assets/models/trophy.bin', Buffer.concat([
  Buffer.from(Uint32Array.of(positions.length / 3).buffer),
  Buffer.from(Int16Array.from(positions).buffer),
  Buffer.from(Uint16Array.from(indices).buffer),
  Buffer.from(colours),
]));
