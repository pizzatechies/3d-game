// A compact InstancedMesh keyed by arbitrary integer keys (usually tile index).
// Removing an instance swaps the last one into its slot, so draw count stays tight.
import * as THREE from 'three';

const tmpM = new THREE.Matrix4();
const tmpC = new THREE.Color();

export class Pool {
  constructor(geometry, material, capacity, { shadow = true, receive = true, colors = false } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = receive;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (colors) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.cap = capacity;
    this.slotOf = new Map();
    this.keyAt = new Int32Array(capacity);
  }

  has(key) { return this.slotOf.has(key); }
  get count() { return this.mesh.count; }

  set(key, matrix, color) {
    let slot = this.slotOf.get(key);
    if (slot === undefined) {
      if (this.mesh.count >= this.cap) this.grow();
      slot = this.mesh.count++;
      this.slotOf.set(key, slot);
      this.keyAt[slot] = key;
    }
    this.mesh.setMatrixAt(slot, matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (color !== undefined && this.mesh.instanceColor) {
      this.mesh.setColorAt(slot, color);
      this.mesh.instanceColor.needsUpdate = true;
    }
    return true;
  }

  remove(key) {
    const slot = this.slotOf.get(key);
    if (slot === undefined) return;
    const last = this.mesh.count - 1;
    if (slot !== last) {
      const lk = this.keyAt[last];
      this.mesh.getMatrixAt(last, tmpM);
      this.mesh.setMatrixAt(slot, tmpM);
      if (this.mesh.instanceColor) {
        this.mesh.getColorAt(last, tmpC);
        this.mesh.setColorAt(slot, tmpC);
        this.mesh.instanceColor.needsUpdate = true;
      }
      this.keyAt[slot] = lk;
      this.slotOf.set(lk, slot);
    }
    this.slotOf.delete(key);
    this.mesh.count--;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  grow() {
    const old = this.mesh;
    const cap = this.cap * 2;
    const m = new THREE.InstancedMesh(old.geometry, old.material, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceMatrix.array.set(old.instanceMatrix.array);
    if (old.instanceColor) {
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor.array.set(old.instanceColor.array);
    }
    m.count = old.count;
    m.frustumCulled = false;
    m.castShadow = old.castShadow;
    m.receiveShadow = old.receiveShadow;
    m.renderOrder = old.renderOrder;
    const parent = old.parent;
    if (parent) { parent.remove(old); parent.add(m); }
    old.dispose();
    const keys = new Int32Array(cap);
    keys.set(this.keyAt);
    this.keyAt = keys;
    this.mesh = m;
    this.cap = cap;
  }

  clear() {
    this.slotOf.clear();
    this.mesh.count = 0;
  }
}
