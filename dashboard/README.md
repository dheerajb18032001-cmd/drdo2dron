# Dashboard — React radar visualization

Vite + React app that connects to the Node server over Socket.IO and renders a
radar PPI display with live drone tracks, path trails, cross-trajectory links
and an alerts feed.

## Run

```powershell
npm install
npm run dev
```

Opens on http://localhost:5173 and connects to the server at
`http://localhost:4000` (override with `VITE_SERVER_URL` in `.env`).

## What you'll see

- **Radar PPI** — range rings, bearing lines, animated sweep, drone blips with
  heading vectors and fading path trails. Strong RF emitters turn red.
- **Cross-trajectory links** — dashed red lines join drones flagged on an
  intercept/converging course.
- **Tracked Drones** — sortable list with distance, bearing, altitude and RF.
- **Alerts** — real-time feed of cross-trajectory, RF-anomaly and range alerts.
- **Status bar** — live connection state, track count, Firestore status and
  company/site metadata.

Click a drone (radar or list) to highlight it.
