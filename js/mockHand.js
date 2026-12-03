// Demo-Modus ohne Kamera: eine animierte, stilisierte Hand mit denselben 21 Punkten wie MediaPipe.
// Praktisch zum Vorführen am PC und zum Testen der Ring-Ausrichtung.
import * as THREE from 'three';

// Rechte Hand, Handrücken zur Kamera, Finger nach oben (cm; X rechts, Y oben, Z zur Kamera)
const HAND_CM = [
  [0, 0, 0],
  [-2.0, 1.0, 0.6], [-3.3, 2.3, 0.9], [-4.2, 3.6, 0.9], [-4.8, 4.7, 0.8],
  [-2.3, 8.5, 0], [-2.6, 12.5, -0.1], [-2.8, 14.8, -0.3], [-2.9, 16.7, -0.5],
  [-0.5, 8.8, 0], [-0.5, 13.3, -0.1], [-0.5, 15.9, -0.3], [-0.5, 18.0, -0.5],
  [1.3, 8.4, 0], [1.5, 12.6, -0.1], [1.6, 15.0, -0.3], [1.7, 17.0, -0.5],
  [3.0, 7.6, 0], [3.4, 10.8, -0.1], [3.6, 12.6, -0.3], [3.8, 14.3, -0.5],
];

const BONES = [
  [1, 2, 1.0], [2, 3, 0.95], [3, 4, 0.85],
  [5, 6, 0.9], [6, 7, 0.82], [7, 8, 0.75],
  [9, 10, 0.92], [10, 11, 0.84], [11, 12, 0.76],
  [13, 14, 0.88], [14, 15, 0.8], [15, 16, 0.72],
  [17, 18, 0.78], [18, 19, 0.7], [19, 20, 0.64],
  // Handfläche
  [0, 1, 1.6], [0, 5, 1.3], [0, 9, 1.4], [0, 13, 1.4], [0, 17, 1.3], [5, 17, 1.0], [5, 13, 1.0], [9, 17, 1.0],
];

export function mockLandmarks(tSec, width, height) {
  const k = Math.min(width, height * 0.8) / 22;      // Pixel pro cm
  const e = new THREE.Euler(-0.35 + Math.sin(tSec * 0.5) * 0.15, Math.sin(tSec * 0.7) * 0.7, Math.sin(tSec * 0.45) * 0.18);
  const base = new THREE.Vector3(width / 2, -height * 0.9, 0);
  return { points: HAND_CM.map(([x, y, z]) => new THREE.Vector3(x, y, z).applyEuler(e).multiplyScalar(k).add(base)), pxPerCm: k };
}

export class MockHand {
  constructor(scene) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xd9a585, roughness: 0.65, metalness: 0 });
    this.group = new THREE.Group();
    this.cyl = BONES.map(() => new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), mat));
    this.joints = HAND_CM.map(() => new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat));
    [...this.cyl, ...this.joints].forEach((m) => this.group.add(m));
    scene.add(this.group);
    this._up = new THREE.Vector3(0, 1, 0);
  }

  update(points, pxPerCm) {
    const jointR = new Array(points.length).fill(0);
    BONES.forEach(([a, b, rCm], i) => {
      const r = rCm * pxPerCm;
      const pa = points[a], pb = points[b];
      const dir = new THREE.Vector3().subVectors(pb, pa);
      const len = dir.length();
      const m = this.cyl[i];
      m.position.copy(pa).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(this._up, dir.divideScalar(len));
      m.scale.set(r, len, r);
      jointR[a] = Math.max(jointR[a], r);
      jointR[b] = Math.max(jointR[b], r);
    });
    this.joints.forEach((m, i) => { m.position.copy(points[i]); m.scale.setScalar(jointR[i]); });
  }
}
