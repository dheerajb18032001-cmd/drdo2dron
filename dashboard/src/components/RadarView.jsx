import { useEffect, useRef, useState } from 'react';
import { RADAR_RANGE_KM } from '../socket.js';

const SIZE = 520; // svg viewport (px)
const CENTER = SIZE / 2;
const PADDING = 24;
const RADIUS = CENTER - PADDING; // px for full radar range

// Convert km radar coordinates (x east, y north) to SVG pixel coordinates.
function toPx(xKm, yKm) {
  const scale = RADIUS / RADAR_RANGE_KM;
  return {
    px: CENTER + xKm * scale,
    py: CENTER - yKm * scale, // invert: north is up
  };
}

function droneColor(d) {
  if (d.distance_km > RADAR_RANGE_KM) return '#7a8aa0';
  if (d.rf && d.rf.signal_dbm >= -35) return '#ff5d5d';
  return '#37e6a0';
}

export default function RadarView({ drones, trails, crossPairs, selected, onSelect }) {
  const [sweep, setSweep] = useState(0);
  const raf = useRef();

  // Animated radar sweep.
  useEffect(() => {
    let last = performance.now();
    const loop = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setSweep((s) => (s + dt * 60) % 360); // 60 deg/sec
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, []);

  const rings = [0.25, 0.5, 0.75, 1].map((f) => f * RADIUS);
  const byId = Object.fromEntries(drones.map((d) => [d.id, d]));

  const sweepRad = (sweep * Math.PI) / 180;
  const sweepX = CENTER + RADIUS * Math.sin(sweepRad);
  const sweepY = CENTER - RADIUS * Math.cos(sweepRad);

  return (
    <svg className="radar" viewBox={`0 0 ${SIZE} ${SIZE}`}>
      <defs>
        <radialGradient id="glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0d2a22" />
          <stop offset="100%" stopColor="#05140f" />
        </radialGradient>
        <linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgba(55,230,160,0)" />
          <stop offset="100%" stopColor="rgba(55,230,160,0.35)" />
        </linearGradient>
      </defs>

      <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="url(#glow)" stroke="#1f6b53" />

      {/* Range rings + labels */}
      {rings.map((r, i) => (
        <g key={r}>
          <circle cx={CENTER} cy={CENTER} r={r} className="ring" />
          <text x={CENTER + 4} y={CENTER - r + 14} className="ring-label">
            {Math.round(((i + 1) / 4) * RADAR_RANGE_KM)} km
          </text>
        </g>
      ))}

      {/* Bearing lines every 30 deg */}
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        return (
          <line
            key={i}
            x1={CENTER}
            y1={CENTER}
            x2={CENTER + RADIUS * Math.sin(a)}
            y2={CENTER - RADIUS * Math.cos(a)}
            className="bearing"
          />
        );
      })}

      {/* Sweep */}
      <line x1={CENTER} y1={CENTER} x2={sweepX} y2={sweepY} className="sweep-line" />
      <path
        d={`M${CENTER},${CENTER} L${sweepX},${sweepY} A${RADIUS},${RADIUS} 0 0 1 ${
          CENTER + RADIUS * Math.sin(sweepRad - 0.6)
        },${CENTER - RADIUS * Math.cos(sweepRad - 0.6)} Z`}
        fill="url(#sweepGrad)"
      />

      {/* Cross-trajectory links */}
      {crossPairs.map(([a, b], i) => {
        const da = byId[a];
        const db = byId[b];
        if (!da || !db) return null;
        const pa = toPx(da.x_km, da.y_km);
        const pb = toPx(db.x_km, db.y_km);
        return (
          <line
            key={`cx-${i}`}
            x1={pa.px}
            y1={pa.py}
            x2={pb.px}
            y2={pb.py}
            className="cross-link"
          />
        );
      })}

      {/* Trails */}
      {drones.map((d) => {
        const trail = trails[d.id] || [];
        if (trail.length < 2) return null;
        const pts = trail.map((t) => {
          const p = toPx(t.x_km, t.y_km);
          return `${p.px},${p.py}`;
        });
        return (
          <polyline
            key={`tr-${d.id}`}
            points={pts.join(' ')}
            className="trail"
            style={{ stroke: droneColor(d) }}
          />
        );
      })}

      {/* Drones + heading vectors */}
      {drones.map((d) => {
        const p = toPx(d.x_km, d.y_km);
        const color = droneColor(d);
        const isSel = selected === d.id;
        // Heading vector (scaled).
        const hr = (d.heading_deg * Math.PI) / 180;
        const hx = p.px + 18 * Math.sin(hr);
        const hy = p.py - 18 * Math.cos(hr);
        return (
          <g
            key={d.id}
            className="blip"
            onClick={() => onSelect(isSel ? null : d.id)}
            style={{ cursor: 'pointer' }}
          >
            <line x1={p.px} y1={p.py} x2={hx} y2={hy} stroke={color} strokeWidth="1.5" />
            <circle cx={p.px} cy={p.py} r={isSel ? 8 : 5} fill={color}>
              <animate attributeName="opacity" values="1;0.4;1" dur="2s" repeatCount="indefinite" />
            </circle>
            {isSel && <circle cx={p.px} cy={p.py} r="12" className="select-ring" />}
            <text x={p.px + 9} y={p.py - 8} className="blip-label" fill={color}>
              {d.callsign}
            </text>
          </g>
        );
      })}

      {/* Radar station */}
      <circle cx={CENTER} cy={CENTER} r="4" fill="#9fe8d0" />
    </svg>
  );
}
