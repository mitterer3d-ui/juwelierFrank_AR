// One-Euro-Filter (Casiez et al.): glättet zittrige Messwerte, reagiert aber schnell auf echte Bewegung.
import * as THREE from 'three';

class LowPass {
  constructor() { this.y = null; }
  filter(x, a) { this.y = this.y === null ? x : a * x + (1 - a) * this.y; return this.y; }
}

export class OneEuroFilter {
  constructor({ minCutoff = 1.0, beta = 0.0, dCutoff = 1.0 } = {}) {
    Object.assign(this, { minCutoff, beta, dCutoff });
    this.reset();
  }
  reset() { this.x = new LowPass(); this.dx = new LowPass(); this.tPrev = null; }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(value, tMs) {
    if (this.tPrev === null) { this.tPrev = tMs; this.dx.y = 0; return this.x.filter(value, 1); }
    const dt = Math.max((tMs - this.tPrev) / 1000, 1e-3);
    this.tPrev = tMs;
    const deriv = (value - this.x.y) / dt;
    const eDeriv = this.dx.filter(deriv, OneEuroFilter.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(eDeriv);
    return this.x.filter(value, OneEuroFilter.alpha(cutoff, dt));
  }
}

// Glättet alle 21 Handpunkte (je x, y, z).
export class LandmarkSmoother {
  constructor(opts, count = 21) {
    this.filters = Array.from({ length: count * 3 }, () => new OneEuroFilter(opts));
  }
  reset() { this.filters.forEach((f) => f.reset()); }
  filter(points, tMs) {
    return points.map((p, i) => new THREE.Vector3(
      this.filters[i * 3].filter(p.x, tMs),
      this.filters[i * 3 + 1].filter(p.y, tMs),
      this.filters[i * 3 + 2].filter(p.z, tMs),
    ));
  }
}
