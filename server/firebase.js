/**
 * Firebase Firestore integration.
 *
 * Logs to Firestore when credentials are available; otherwise degrades
 * gracefully to a no-op so the demo runs without a Firebase project.
 *
 * Collections:
 *   detections   - every telemetry sample (detection history)
 *   drones       - one doc per drone with first-seen location & company info
 *   alerts       - generated alerts (cross-trajectory, RF, range)
 */
import { existsSync } from 'node:fs';
import process from 'node:process';

let db = null;
let enabled = false;

export async function initFirebase() {
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const projectId = process.env.FIREBASE_PROJECT_ID;

  if (!credPath || !existsSync(credPath)) {
    console.warn(
      '[firebase] No service account found ' +
        `(GOOGLE_APPLICATION_CREDENTIALS="${credPath || 'unset'}"). ` +
        'Running in-memory only — Firestore logging disabled.'
    );
    return { enabled: false };
  }

  try {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    const { readFile } = await import('node:fs/promises');

    const serviceAccount = JSON.parse(await readFile(credPath, 'utf8'));
    initializeApp({
      credential: cert(serviceAccount),
      projectId: projectId || serviceAccount.project_id,
    });
    db = getFirestore();
    enabled = true;
    console.log('[firebase] Firestore logging enabled.');
  } catch (err) {
    console.warn(`[firebase] Init failed, disabling Firestore: ${err.message}`);
    enabled = false;
  }
  return { enabled };
}

/** Record the very first time a drone is detected, with company metadata. */
export async function logFirstDetection(drone, company) {
  if (!enabled) return;
  try {
    await db.collection('drones').doc(drone.id).set(
      {
        droneId: drone.id,
        callsign: drone.callsign,
        model: drone.model,
        firstLocation: {
          lat: drone.lat,
          lon: drone.lon,
          x_km: drone.x_km,
          y_km: drone.y_km,
          bearing_deg: drone.bearing_deg,
          distance_km: drone.distance_km,
        },
        firstSeen: drone.timestamp,
        company,
      },
      { merge: true }
    );
  } catch (err) {
    console.warn(`[firebase] logFirstDetection failed: ${err.message}`);
  }
}

/** Append a telemetry sample to the detection history. */
export async function logDetection(drone) {
  if (!enabled) return;
  try {
    await db.collection('detections').add(drone);
  } catch (err) {
    console.warn(`[firebase] logDetection failed: ${err.message}`);
  }
}

/** Persist a generated alert. */
export async function logAlert(alert) {
  if (!enabled) return;
  try {
    await db.collection('alerts').add(alert);
  } catch (err) {
    console.warn(`[firebase] logAlert failed: ${err.message}`);
  }
}

export function isFirebaseEnabled() {
  return enabled;
}
