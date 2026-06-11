# Radar-Based Drone Detection Demo

A full-stack demo that simulates radar-based drone detection with RF signal
intelligence, real-time streaming, live dashboard visualization, and cloud
logging.

```
┌──────────────────┐     HTTP POST      ┌──────────────────┐    WebSocket     ┌──────────────────┐
│  Python          │  /api/telemetry    │  Node.js Server  │   (Socket.IO)    │  React Dashboard │
│  Drone Simulator │ ─────────────────▶ │  REST + Realtime │ ───────────────▶ │  Radar + Alerts  │
│  (RF + movement) │                    │  + Alert Engine  │                  │                  │
└──────────────────┘                    └────────┬─────────┘                  └──────────────────┘
                                                  │ logs
                                                  ▼
                                        ┌──────────────────┐
                                        │ Firebase         │
                                        │ Firestore        │
                                        │ (history + meta) │
                                        └──────────────────┘
```

## Components

| Folder              | Stack          | Responsibility                                                        |
| ------------------- | -------------- | --------------------------------------------------------------------- |
| `python-simulator/` | Python         | Simulates multiple drones (coordinates + RF signals), POSTs telemetry |
| `server/`           | Node.js + Express + Socket.IO | REST API, real-time WebSocket fan-out, alert engine, Firestore logging |
| `dashboard/`        | React + Vite   | Live radar view, drone paths, cross-trajectory + RF alerts            |

## Quick start

Open **three terminals**.

### 1. Node.js server

```powershell
cd server
npm install
npm start
```

Server listens on http://localhost:4000 (REST + WebSocket).

### 2. React dashboard

```powershell
cd dashboard
npm install
npm run dev
```

Dashboard opens on http://localhost:5173.

### 3. Python simulator

```powershell
cd python-simulator
pip install -r requirements.txt
python simulator.py
```

The simulator starts pushing fake drone telemetry to the server, which streams
it live to the dashboard.

## Firebase (optional)

The server logs first-detection location, company info, and detection history
to Firestore **if** credentials are present. Without credentials the demo runs
fully in-memory (a warning is printed). See [`server/README.md`](server/README.md)
for setup.

## Features

- Multiple simultaneous drones with realistic movement (heading, speed, jitter)
- RF intelligence: frequency band, signal strength (dBm), protocol guess
- Radar PPI-style display with sweep, range rings and bearing lines
- Live path trails per drone
- **Cross-trajectory detection** — flags drones on a collision/intercept course
- RF anomaly + range-breach alerts
- Detection history persisted to Firestore
