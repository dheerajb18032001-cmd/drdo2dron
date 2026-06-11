/**
 * Alert engine.
 *
 * Evaluates incoming telemetry against the current fleet state to raise:
 *   - cross-trajectory: two drones closing in / on intercept courses
 *   - rf-anomaly:       unusually strong RF signature (close/high-power emitter)
 *   - range-breach:     drone past the configured radar range
 */

const CROSS_KM = Number(process.env.CROSS_TRAJECTORY_KM || 3);
const RF_DBM = Number(process.env.RF_ALERT_DBM || -35);
const RANGE_KM = Number(process.env.RADAR_RANGE_KM || 50);

function distanceKm(a, b) {
  return Math.hypot(a.x_km - b.x_km, a.y_km - b.y_km);
}

/** Velocity vector (km/h) from speed + heading (0 = north, clockwise). */
function velocity(drone) {
  const rad = (drone.heading_deg * Math.PI) / 180;
  return {
    vx: drone.speed_kmh * Math.sin(rad),
    vy: drone.speed_kmh * Math.cos(rad),
  };
}

/**
 * Closest predicted approach between two drones assuming constant velocity.
 * Returns { minDist, tHours } where tHours >= 0 is time to closest approach.
 */
function closestApproach(a, b) {
  const va = velocity(a);
  const vb = velocity(b);
  const rx = a.x_km - b.x_km;
  const ry = a.y_km - b.y_km;
  const vx = va.vx - vb.vx;
  const vy = va.vy - vb.vy;
  const vv = vx * vx + vy * vy;

  if (vv < 1e-9) {
    return { minDist: Math.hypot(rx, ry), tHours: 0 };
  }
  let t = -(rx * vx + ry * vy) / vv;
  if (t < 0) t = 0; // only look forward in time
  const cx = rx + vx * t;
  const cy = ry + vy * t;
  return { minDist: Math.hypot(cx, cy), tHours: t };
}

/**
 * @param {object} drone   The drone that just reported.
 * @param {Map}    fleet   id -> latest drone payload (includes `drone`).
 * @returns {Array} list of alert objects
 */
export function evaluate(drone, fleet) {
  const alerts = [];
  const now = drone.timestamp;

  // Range breach
  if (drone.distance_km > RANGE_KM) {
    alerts.push({
      type: 'range-breach',
      severity: 'low',
      droneId: drone.id,
      callsign: drone.callsign,
      message: `${drone.callsign} beyond radar range (${drone.distance_km.toFixed(1)} km)`,
      timestamp: now,
    });
  }

  // RF anomaly (strong emitter)
  if (drone.rf && drone.rf.signal_dbm >= RF_DBM) {
    alerts.push({
      type: 'rf-anomaly',
      severity: 'medium',
      droneId: drone.id,
      callsign: drone.callsign,
      message:
        `${drone.callsign} strong RF emitter ${drone.rf.signal_dbm} dBm ` +
        `on ${drone.rf.band} (${drone.rf.protocol})`,
      timestamp: now,
    });
  }

  // Cross-trajectory / convergence with other drones
  for (const other of fleet.values()) {
    if (other.id === drone.id) continue;
    const sep = distanceKm(drone, other);
    const { minDist, tHours } = closestApproach(drone, other);
    const willConverge = minDist <= CROSS_KM && tHours <= 0.1; // within ~6 min
    if (sep <= CROSS_KM || willConverge) {
      alerts.push({
        type: 'cross-trajectory',
        severity: sep <= CROSS_KM ? 'high' : 'medium',
        droneId: drone.id,
        callsign: drone.callsign,
        pairId: [drone.id, other.id].sort().join('|'),
        with: other.callsign,
        message:
          `Cross-trajectory: ${drone.callsign} & ${other.callsign} ` +
          `min approach ${minDist.toFixed(2)} km in ${(tHours * 60).toFixed(1)} min`,
        minDist_km: Number(minDist.toFixed(3)),
        eta_min: Number((tHours * 60).toFixed(1)),
        timestamp: now,
      });
    }
  }

  return alerts;
}
