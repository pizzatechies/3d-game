// Strategy-game camera: orbit around a ground target with smoothing.
import * as THREE from 'three';
import { N } from './config.js';

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(0, 0, 0);
    this.goal = this.target.clone();
    this.yaw = this.yawGoal = -0.65;
    this.pitch = this.pitchGoal = 0.9;
    this.dist = this.distGoal = 30;
    this.min = 3;
    this.max = 95;
    this.apply();
  }

  set(view) {
    if (view.x !== undefined) { this.goal.set(view.x, 0, view.z); this.target.copy(this.goal); }
    if (view.yaw !== undefined) this.yaw = this.yawGoal = view.yaw;
    if (view.pitch !== undefined) this.pitch = this.pitchGoal = view.pitch;
    if (view.dist !== undefined) this.dist = this.distGoal = view.dist;
    this.apply();
  }

  snap() {
    this.target.copy(this.goal);
    this.yaw = this.yawGoal;
    this.pitch = this.pitchGoal;
    this.dist = this.distGoal;
    this.apply();
  }

  get() { return { x: this.goal.x, z: this.goal.z, yaw: this.yawGoal, pitch: this.pitchGoal, dist: this.distGoal }; }

  clampGoal() {
    const lim = N / 2 + 2;
    this.goal.x = Math.max(-lim, Math.min(lim, this.goal.x));
    this.goal.z = Math.max(-lim, Math.min(lim, this.goal.z));
    this.distGoal = Math.max(this.min, Math.min(this.max, this.distGoal));
    this.pitchGoal = Math.max(0.42, Math.min(1.45, this.pitchGoal));
  }

  update(dt) {
    const k = 1 - Math.exp(-dt * 12);
    this.target.lerp(this.goal, k);
    this.yaw += (this.yawGoal - this.yaw) * k;
    this.pitch += (this.pitchGoal - this.pitch) * k;
    this.dist += (this.distGoal - this.dist) * k;
    this.apply();
  }

  apply() {
    const c = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * c * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * c * this.dist,
    );
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  // Ground point (y=0) under a client pixel, or null.
  groundAt(clientX, clientY, out = new THREE.Vector3()) {
    const r = this.dom.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, this.camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return out.copy(hit);
  }

  // Move so that world point `grab` sits under the pointer again.
  dragTo(grab, clientX, clientY) {
    const p = this.groundAt(clientX, clientY);
    if (!p) return;
    this.goal.x += grab.x - p.x;
    this.goal.z += grab.z - p.z;
    this.clampGoal();
    this.target.copy(this.goal);
    this.apply();
  }

  panScreen(dx, dz) {
    // dx/dz in "screen" directions, scaled by zoom
    const s = this.distGoal * 0.9;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = -fz, rz = fx;
    this.goal.x += (rx * dx + fx * dz) * s;
    this.goal.z += (rz * dx + fz * dz) * s;
    this.clampGoal();
  }

  rotate(dyaw, dpitch = 0) {
    this.yawGoal += dyaw;
    this.pitchGoal += dpitch;
    this.clampGoal();
  }

  zoom(factor, clientX, clientY) {
    const before = this.distGoal;
    this.distGoal *= factor;
    this.clampGoal();
    if (clientX !== undefined) {
      const p = this.groundAt(clientX, clientY);
      if (p) {
        const f = 1 - this.distGoal / before;
        this.goal.x += (p.x - this.goal.x) * f;
        this.goal.z += (p.z - this.goal.z) * f;
        this.clampGoal();
      }
    }
  }
}
