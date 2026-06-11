# Server — REST + WebSocket + Alert engine + Firestore

Node.js (ESM) service that ingests drone telemetry, streams it to dashboards in
real time, runs the alert engine, and optionally logs to Firebase Firestore.

## Run

```powershell
npm install
copy .env.example .env   # optional, defaults work out of the box
npm start
```

Listens on `http://localhost:4000`.

## REST endpoints

| Method | Path                       | Description                          |
| ------ | -------------------------- | ------------------------------------ |
| POST   | `/api/telemetry`           | Ingest a telemetry sample (simulator)|
| GET    | `/health`                  | Health + Firebase status             |
| GET    | `/api/company`             | Deployment / company metadata        |
| GET    | `/api/drones`              | Current fleet snapshot               |
| GET    | `/api/drones/:id/trail`    | Path trail for one drone             |
| GET    | `/api/history?limit=200`   | Recent detection history             |
| GET    | `/api/alerts?limit=100`    | Recent alerts                        |

## WebSocket (Socket.IO) events

| Event       | Direction        | Payload                              |
| ----------- | ---------------- | ------------------------------------ |
| `snapshot`  | server → client  | full state on connect                |
| `telemetry` | server → client  | `{ drone, trail }`                   |
| `drone:new` | server → client  | `{ drone, company }` first detection |
| `alert`     | server → client  | a single alert                       |

## Firebase Firestore (optional)

1. Create a Firebase project and a Firestore database.
2. Project settings → Service accounts → **Generate new private key**.
3. Save the JSON as `server/serviceAccountKey.json` (git-ignored).
4. Set `GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json` in `.env`.

Collections written:

- `drones` — one doc per drone: first location + company info.
- `detections` — full detection history (one doc per sample).
- `alerts` — generated alerts.

Without credentials the server prints a warning and runs fully in-memory.
