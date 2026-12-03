// Berechnet aus den 21 Handpunkten, wo und wie der Ring am Finger sitzt.
//
// Koordinaten: Bildschirm-Pixel, X nach rechts, Y nach oben, Z zur Kamera hin.
// Ergebnis: Position, Achsen (x quer, y entlang des Fingers, z = Handrücken-Richtung) und Maßstab px/mm.
import * as THREE from 'three';

// MediaPipe-Indizes: Grundgelenk (MCP), Mittelgelenk (PIP) und benachbarte Knöchel
export const FINGERS = {
  index:  { label: 'Zeigefinger',    mcp: 5,  pip: 6,  neighbours: [9] },
  middle: { label: 'Mittelfinger',   mcp: 9,  pip: 10, neighbours: [5, 13] },
  ring:   { label: 'Ringfinger',     mcp: 13, pip: 14, neighbours: [9, 17] },
  pinky:  { label: 'Kleiner Finger', mcp: 17, pip: 18, neighbours: [13] },
};

/**
 * @param {THREE.Vector3[]} P   21 Handpunkte
 * @param {object} o
 * @param {boolean|null} o.isRight  rechte Hand? null = unbekannt
 * @param {string} o.finger         Schlüssel aus FINGERS
 * @param {number} o.fit            Feinjustierung der Größe (1 = automatisch)
 * @param {number} o.innerRadiusMM  Innenradius des Ringmodells in mm
 * @param {number} o.along          Position zwischen MCP (0) und PIP (1)
 * @param {{fromPhalanx:number, fromKnuckles:number}} o.width
 */
export function computeRingPose(P, { isRight, finger, fit, innerRadiusMM, along, width }) {
  const f = FINGERS[finger];
  const mcp = P[f.mcp];
  const pip = P[f.pip];

  const dir = new THREE.Vector3().subVectors(pip, mcp);
  const len = dir.length();
  if (len < 2) return null;
  const y = dir.clone().divideScalar(len);
  const position = mcp.clone().addScaledVector(dir, along);

  // Fingerdurchmesser: Mittel aus Fingerglied-Länge und Knöchelabstand (beides grob proportional)
  let knuckle = 0;
  for (const i of f.neighbours) knuckle += P[i].distanceTo(mcp);
  knuckle /= f.neighbours.length;
  const diameter = 0.5 * (len * width.fromPhalanx + knuckle * width.fromKnuckles) * fit;

  // Handflächen-Normale aus Handgelenk, Zeigefinger- und Kleinfinger-Knöchel
  const n = new THREE.Vector3()
    .subVectors(P[5], P[0])
    .cross(new THREE.Vector3().subVectors(P[17], P[0]))
    .normalize();
  // Bei der rechten Hand zeigt n zur Handfläche, bei der linken zum Handrücken
  const back = n.clone().negate();
  if (isRight === false) back.negate();
  else if (isRight == null && back.z < 0) back.negate(); // unbekannt: Handrücken zur Kamera annehmen

  // z = Handrücken-Richtung, senkrecht zur Fingerachse
  const z = back.addScaledVector(y, -back.dot(y));
  if (z.lengthSq() < 1e-6) z.set(0, 0, 1);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();

  return { position, x, y, z, scale: diameter / (2 * innerRadiusMM), diameterPx: diameter };
}
