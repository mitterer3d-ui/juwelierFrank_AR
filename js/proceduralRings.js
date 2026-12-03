// Im Code erzeugte Demo-Ringe. Konvention wie bei den CAD-Modellen:
// Einheit mm, Ringachse = Y, Kopf/Stein zeigt nach +Z, Mittelpunkt im Ursprung.
import * as THREE from 'three';

const INNER_R = 9.0; // entspricht etwa Ringgröße 57

// Querschnitt eines Ringbands (Innen leicht gewölbt = Komfortform, außen bombiert)
function bandProfile(R, thickness, width, dome = 0.5, steps = 18) {
  const h = width / 2;
  const pts = [];
  for (let i = 0; i <= steps; i++) {            // Außenseite: oben -> unten
    const s = h - (width * i) / steps, u = s / h;
    pts.push(new THREE.Vector2(R + thickness * (1 - dome * u * u), s));
  }
  for (let i = 0; i <= steps; i++) {            // Innenseite: unten -> oben
    const s = -h + (width * i) / steps, u = s / h;
    pts.push(new THREE.Vector2(R + 0.1 * thickness * u * u, s));
  }
  pts.push(pts[0].clone());
  return pts;
}

function band(R, thickness, width, dome) {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(bandProfile(R, thickness, width, dome), 160));
  mesh.name = 'metal';
  return mesh;
}

// Vereinfachter Brillantschliff (Krone, Rundiste, Pavillon) mit 16 Facetten
function brilliant(diameter) {
  const D = diameter;
  const pts = [
    new THREE.Vector2(0.0001, -0.43 * D), // Kalette
    new THREE.Vector2(0.5 * D, -0.015 * D),
    new THREE.Vector2(0.5 * D, 0.015 * D), // Rundiste
    new THREE.Vector2(0.28 * D, 0.16 * D), // Tafelkante
    new THREE.Vector2(0.0001, 0.16 * D),   // Tafel
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.rotateX(Math.PI / 2); // Tafel nach +Z
  const mesh = new THREE.Mesh(geo);
  mesh.name = 'stone';
  return mesh;
}

function rod(a, b, radius) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.9, dir.length(), 12));
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.name = 'metal';
  return mesh;
}

function weddingBand() {
  const g = new THREE.Group();
  g.add(band(INNER_R, 1.8, 5.0, 0.55));
  return g;
}

function solitaire() {
  const g = new THREE.Group();
  const t = 1.6;
  g.add(band(INNER_R, t, 2.2, 0.6));

  const D = 5.2;                          // ca. 0,5 ct
  const girdleZ = INNER_R + t + 2.6;
  const stone = brilliant(D);
  stone.position.z = girdleZ;
  g.add(stone);

  // Vier Krappen und ein Korb unter dem Stein
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const cx = Math.cos(a), cy = Math.sin(a);
    const top = new THREE.Vector3(cx * D * 0.47, cy * D * 0.47, girdleZ + 0.9);
    const base = new THREE.Vector3(cx * 1.0, cy * 0.9, INNER_R + t - 0.3);
    g.add(rod(base, top, 0.42));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12));
    tip.position.copy(top);
    tip.name = 'metal';
    g.add(tip);
  }
  const basket = new THREE.Mesh(new THREE.TorusGeometry(D * 0.33, 0.32, 10, 40));
  basket.position.z = girdleZ - 1.3;
  basket.name = 'metal';
  g.add(basket);
  return g;
}

export const PROCEDURAL = { weddingBand, solitaire };
