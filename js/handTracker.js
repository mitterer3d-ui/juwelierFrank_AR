// Handerkennung mit MediaPipe Hand Landmarker (läuft komplett im Browser, auf dem Gerät).
const WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let fileset = null;

/**
 * Erzeugt den Hand-Tracker.
 * @param {'GPU'|'CPU'} preferred  gewünschte Ausführung; bei Fehlern wird auf CPU ausgewichen
 * @returns {Promise<{landmarker: any, delegate: 'GPU'|'CPU'}>}
 */
export async function createHandTracker(preferred = 'GPU', urls = {}) {
  // Dynamischer Import: Der Demo-Modus ohne Kamera braucht MediaPipe gar nicht.
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  fileset ??= await FilesetResolver.forVisionTasks(urls.wasm ?? WASM_PATH);

  const options = (delegate) => ({
    baseOptions: { modelAssetPath: urls.model ?? MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  if (preferred === 'GPU') {
    try {
      return { landmarker: await HandLandmarker.createFromOptions(fileset, options('GPU')), delegate: 'GPU' };
    } catch (err) {
      console.warn('GPU-Beschleunigung nicht verfügbar, verwende CPU.', err);
    }
  }
  return { landmarker: await HandLandmarker.createFromOptions(fileset, options('CPU')), delegate: 'CPU' };
}
