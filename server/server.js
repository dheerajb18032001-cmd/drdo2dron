/**
 * Radar drone detection server.
 *
 *  - Ingests telemetry from the Python simulator (POST /api/telemetry)
 *  - Broadcasts telemetry + alerts to dashboards over WebSocket (Socket.IO)
 *  - Runs the alert engine (cross-trajectory, RF, range)
 *  - Logs first detections, history and alerts to Firestore (optional)
 */
import 'dotenv/config';
import http from 'node:http';
import process from 'node:process';
import express from 'express';
import cors from 'cors';
import { Server as SocketServer } from 'socket.io';

import { evaluate } from './alerts.js';
import {
  initFirebase,
  isFirebaseEnabled,
  logFirstDetection,
  logDetection,
  logAlert,
} from './firebase.js';

const PORT = Number(process.env.PORT || 4000);
const HISTORY_LIMIT = 2000;
const TRAIL_LIMIT = 40;

const COMPANY = {
  name: process.env.COMPANY_NAME || 'DRDO Radar Systems',
  site: process.env.COMPANY_SITE || 'Test Range Alpha',
  contact: process.env.COMPANY_CONTACT || 'ops@example.com',
};

// ---- In-memory state -------------------------------------------------------
const fleet = new Map(); // id -> latest payload
const trails = new Map(); // id -> [{x_km,y_km,timestamp}]
const history = []; // recent telemetry samples
const alertLog = []; // recent alerts
const seen = new Set(); // ids we've logged "first detection" for

// ---- App + realtime --------------------------------------------------------
const app = express();
app.use(cors());
app.use(express.json({ limit: '256kb' }));

const server = http.createServer(app);
const io = new SocketServer(server, { cors: { origin: '*' } });

io.on('connection', (socket) => {
  console.log(`[ws] dashboard connected (${socket.id})`);
  // Send a snapshot so a freshly opened dashboard is immediately populated.
  socket.emit('snapshot', {
    company: COMPANY,
    drones: Array.from(fleet.values()),
    trails: Object.fromEntries(trails),
    alerts: alertLog.slice(-50),
    firebase: isFirebaseEnabled(),
  });
  socket.on('disconnect', () => console.log(`[ws] dashboard left (${socket.id})`));
});

// ---- Telemetry ingest ------------------------------------------------------
app.post('/api/telemetry', async (req, res) => {
  const d = req.body;
  if (!d || typeof d.id !== 'string') {
    return res.status(400).json({ error: 'invalid telemetry payload' });
  }

  // Update fleet + trail state.
  fleet.set(d.id, d);
  const trail = trails.get(d.id) || [];
  trail.push({ x_km: d.x_km, y_km: d.y_km, timestamp: d.timestamp });
  if (trail.length > TRAIL_LIMIT) trail.shift();
  trails.set(d.id, trail);

  history.push(d);
  if (history.length > HISTORY_LIMIT) history.shift();

  // First detection -> log location + company info.
  if (!seen.has(d.id)) {
    seen.add(d.id);
    await logFirstDetection(d, COMPANY);
    io.emit('drone:new', { drone: d, company: COMPANY });
  }

  // Persist detection history (fire and forget).
  logDetection(d);

  // Alert evaluation.
  const newAlerts = evaluate(d, fleet);
  for (const alert of newAlerts) {
    alertLog.push(alert);
    if (alertLog.length > 500) alertLog.shift();
    logAlert(alert);
    io.emit('alert', alert);
  }

  // Stream telemetry to dashboards.
  io.emit('telemetry', { drone: d, trail });

  res.json({ ok: true, alerts: newAlerts.length });
});

// ---- REST API --------------------------------------------------------------
app.get('/', (_req, res) => {
  res.json({
    service: 'Radar drone detection server',
    status: 'ok',
    firebase: isFirebaseEnabled(),
    drones: fleet.size,
    endpoints: {
      health: 'GET /health',
      company: 'GET /api/company',
      drones: 'GET /api/drones',
      trail: 'GET /api/drones/:id/trail',
      history: 'GET /api/history?limit=200',
      alerts: 'GET /api/alerts?limit=100',
      ingest: 'POST /api/telemetry',
      websocket: 'Socket.IO (telemetry, alert, snapshot)',
    },
    dashboard: 'Run the dashboard separately (npm run dashboard) — http://localhost:5173',
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', firebase: isFirebaseEnabled(), drones: fleet.size });
});

app.get('/api/company', (_req, res) => res.json(COMPANY));

app.get('/api/drones', (_req, res) => res.json(Array.from(fleet.values())));

app.get('/api/drones/:id/trail', (req, res) => {
  res.json(trails.get(req.params.id) || []);
});

app.get('/api/history', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, HISTORY_LIMIT);
  res.json(history.slice(-limit));
});

app.get('/api/alerts', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, alertLog.length);
  res.json(alertLog.slice(-limit));
});

// ---- Boot ------------------------------------------------------------------
async function start() {
  await initFirebase();
  server.listen(PORT, () => {
    console.log(`Radar detection server listening on http://localhost:${PORT}`);
    console.log(`  REST   : GET /health, /api/drones, /api/history, /api/alerts`);
    console.log(`  Ingest : POST /api/telemetry`);
    console.log(`  WS     : Socket.IO (telemetry, alert, snapshot)`);
  });
}

start();
