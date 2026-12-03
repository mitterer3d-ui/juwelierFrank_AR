// Zentrale Einstellungen – hier passt man die App an den Juwelier an.
export const CONFIG = {
  // Name und Untertitel, die in der App und auf den Fotos erscheinen
  brandName: 'Juwelier Muster',

  // Position des Rings zwischen Fingerknöchel (0) und Mittelgelenk (1)
  ringPosition: 0.42,

  // Wenn der Stein auf der Handflächenseite statt auf dem Handrücken erscheint,
  // diesen Wert auf true setzen (MediaPipe meldet links/rechts je nach Version gespiegelt).
  handednessInverted: false,

  // Mindest-Sicherheit der Links/Rechts-Erkennung; darunter wird angenommen,
  // dass der Handrücken zur Kamera zeigt.
  handednessMinScore: 0.6,

  // Glättung der Handpunkte (One-Euro-Filter): kleiner = ruhiger, größer = direkter
  smoothing: { minCutoff: 1.4, beta: 0.015, dCutoff: 1.0 },

  // Schätzung des Fingerdurchmessers aus der Handgeometrie
  fingerWidth: { fromPhalanx: 0.45, fromKnuckles: 0.95 },

  // Nach so vielen Bildern ohne Hand wird der Ring ausgeblendet
  lostFramesToHide: 6,
};
