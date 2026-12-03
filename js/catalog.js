// Ringkatalog.
//
// type 'glb'        : 3D-Modell aus CAD (z. B. Rhino) – Einheit mm, Ringachse = Y, Kopf/Steine zeigen nach +Z.
//                     Umwandeln mit tools/obj2glb.py. Teile mit "diamond", "stone" oder "stein"
//                     im Namen bekommen das Diamant-Material, alles andere wird Metall.
// type 'procedural' : im Code erzeugter Demo-Ring (js/proceduralRings.js).
//
// Optional: innerRadiusMM (sonst automatisch gemessen), rotationDeg: [x, y, z] für abweichend
// ausgerichtete Modelle, price (Text, leer lassen = wird nicht angezeigt).
export const CATALOG = [
  {
    id: 'martin1',
    name: 'Martin 1',
    meta: 'Fünf Brillanten',
    price: '',
    type: 'glb',
    url: 'models/martin1.glb',
    defaultMetal: 'gelbgold',
  },
  {
    id: 'solitaer',
    name: 'Solitär',
    meta: 'Vier-Krappen-Fassung',
    price: '',
    type: 'procedural',
    build: 'solitaire',
    defaultMetal: 'weissgold',
  },
  {
    id: 'ehering',
    name: 'Ehering Klassik',
    meta: '5 mm, bombiert',
    price: '',
    type: 'procedural',
    build: 'weddingBand',
    defaultMetal: 'gelbgold',
  },
];
