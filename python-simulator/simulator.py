"""
Drone & RF telemetry simulator.

Simulates a number of drones moving inside a radar's coverage area. Each drone
emits:
  - position (x, y in km relative to the radar at origin, plus derived lat/lon)
  - kinematics (speed, heading, altitude)
  - RF signature (frequency band, signal strength in dBm, protocol guess)

Telemetry is POSTed to the Node.js server which fans it out to the dashboard
over WebSocket and logs it to Firestore.
"""

import math
import os
import random
import time
import uuid
from dataclasses import dataclass, field, asdict
from datetime import datetime, timezone

import requests

# --------------------------------------------------------------------------- #
# Configuration
# --------------------------------------------------------------------------- #
SERVER_URL = os.getenv("SERVER_URL", "http://localhost:4000/api/telemetry")
TICK_SECONDS = float(os.getenv("TICK_SECONDS", "1.0"))
NUM_DRONES = int(os.getenv("NUM_DRONES", "4"))
RADAR_RANGE_KM = float(os.getenv("RADAR_RANGE_KM", "50.0"))

# Optional direct-to-Firestore logging. Point this at a service account key to
# enable it; without it the simulator only POSTs to the Node server.
SERVICE_ACCOUNT_PATH = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "serviceAccountKey.json")
FIRESTORE_COLLECTION = os.getenv("FIRESTORE_COLLECTION", "detections")

# Radar station reference position (used to derive fake lat/lon).
BASE_LAT = float(os.getenv("BASE_LAT", "28.6139"))   # New Delhi-ish
BASE_LON = float(os.getenv("BASE_LON", "77.2090"))
KM_PER_DEG_LAT = 111.0

# Common consumer/commercial drone RF bands.
RF_BANDS = [
    {"band": "2.4 GHz", "freq_mhz": 2400, "protocol": "WiFi/OcuSync"},
    {"band": "5.8 GHz", "freq_mhz": 5800, "protocol": "WiFi/OcuSync 2"},
    {"band": "915 MHz", "freq_mhz": 915, "protocol": "LoRa/Telemetry"},
    {"band": "433 MHz", "freq_mhz": 433, "protocol": "RC Control"},
    {"band": "1.2 GHz", "freq_mhz": 1200, "protocol": "Analog FPV"},
]

DRONE_MODELS = [
    "DJI Mavic 3", "DJI Phantom 4", "Autel EVO II",
    "Skydio X2", "Parrot Anafi", "Unknown UAV",
]


# --------------------------------------------------------------------------- #
# Drone model
# --------------------------------------------------------------------------- #
@dataclass
class Drone:
    id: str
    callsign: str
    model: str
    x: float                 # km, east(+)/west(-) of radar
    y: float                 # km, north(+)/south(-) of radar
    speed: float             # km/h ground speed
    heading: float           # degrees, 0 = north, clockwise
    altitude: float          # meters AGL
    rf: dict = field(default_factory=dict)

    def step(self, dt_hours: float) -> None:
        """Advance the drone one tick with a little random manoeuvring."""
        # Occasionally change heading / speed to make tracks interesting.
        self.heading = (self.heading + random.uniform(-12, 12)) % 360
        self.speed = max(15.0, min(120.0, self.speed + random.uniform(-6, 6)))
        self.altitude = max(20.0, min(500.0, self.altitude + random.uniform(-15, 15)))

        rad = math.radians(self.heading)
        dist = self.speed * dt_hours          # km travelled this tick
        self.x += dist * math.sin(rad)
        self.y += dist * math.cos(rad)

        # Bounce back toward the centre if a drone leaves radar coverage.
        if math.hypot(self.x, self.y) > RADAR_RANGE_KM:
            self.heading = (math.degrees(math.atan2(-self.x, -self.y))) % 360

        # Refresh RF signature; strength falls off with distance.
        self._update_rf()

    def _update_rf(self) -> None:
        band = random.choice(RF_BANDS) if not self.rf or random.random() < 0.1 \
            else next(b for b in RF_BANDS if b["band"] == self.rf["band"])
        distance = math.hypot(self.x, self.y)
        # Simple free-space-ish fall off: closer => stronger (less negative dBm).
        base = -40.0
        strength = base - 20 * math.log10(max(distance, 0.3)) + random.uniform(-3, 3)
        self.rf = {
            "band": band["band"],
            "freq_mhz": band["freq_mhz"],
            "protocol": band["protocol"],
            "signal_dbm": round(strength, 1),
        }

    def to_payload(self) -> dict:
        distance = math.hypot(self.x, self.y)
        bearing = (math.degrees(math.atan2(self.x, self.y))) % 360
        lat = BASE_LAT + self.y / KM_PER_DEG_LAT
        lon = BASE_LON + self.x / (KM_PER_DEG_LAT * math.cos(math.radians(BASE_LAT)))
        return {
            "id": self.id,
            "callsign": self.callsign,
            "model": self.model,
            "x_km": round(self.x, 3),
            "y_km": round(self.y, 3),
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "distance_km": round(distance, 3),
            "bearing_deg": round(bearing, 1),
            "speed_kmh": round(self.speed, 1),
            "heading_deg": round(self.heading, 1),
            "altitude_m": round(self.altitude, 1),
            "rf": self.rf,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }


def spawn_drone(index: int) -> Drone:
    angle = random.uniform(0, 2 * math.pi)
    radius = random.uniform(RADAR_RANGE_KM * 0.4, RADAR_RANGE_KM * 0.9)
    drone = Drone(
        id=str(uuid.uuid4())[:8],
        callsign=f"UAV-{index + 1:02d}",
        model=random.choice(DRONE_MODELS),
        x=radius * math.cos(angle),
        y=radius * math.sin(angle),
        speed=random.uniform(30, 90),
        heading=random.uniform(0, 360),
        altitude=random.uniform(50, 400),
    )
    drone._update_rf()
    return drone


def send(payload: dict) -> None:
    try:
        requests.post(SERVER_URL, json=payload, timeout=3)
    except requests.RequestException as exc:
        print(f"[warn] could not reach server: {exc}")


# --------------------------------------------------------------------------- #
# Firestore (optional direct logging)
# --------------------------------------------------------------------------- #
_firestore_db = None


def init_firestore():
    """Initialise Firebase Admin if a service account key is available.

    Returns the Firestore client, or None if logging is disabled / unavailable.
    """
    global _firestore_db
    if not os.path.exists(SERVICE_ACCOUNT_PATH):
        print(
            f"[firestore] No service account at '{SERVICE_ACCOUNT_PATH}'. "
            "Direct Firestore logging disabled."
        )
        return None
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore

        cred = credentials.Certificate(SERVICE_ACCOUNT_PATH)
        firebase_admin.initialize_app(cred)
        _firestore_db = firestore.client()
        print("[firestore] Direct logging enabled.")
    except Exception as exc:  # noqa: BLE001 - degrade gracefully
        print(f"[firestore] Init failed, disabling direct logging: {exc}")
        _firestore_db = None
    return _firestore_db


def log_to_firestore(payload: dict) -> None:
    if _firestore_db is None:
        return
    try:
        _firestore_db.collection(FIRESTORE_COLLECTION).add(payload)
    except Exception as exc:  # noqa: BLE001 - non-fatal
        print(f"[firestore] write failed: {exc}")


def main() -> None:
    print("Radar drone simulator")
    print(f"  -> server   : {SERVER_URL}")
    print(f"  -> drones   : {NUM_DRONES}")
    print(f"  -> range    : {RADAR_RANGE_KM} km")
    print(f"  -> tick     : {TICK_SECONDS}s")
    print("Press Ctrl+C to stop.\n")

    init_firestore()

    drones = [spawn_drone(i) for i in range(NUM_DRONES)]
    dt_hours = TICK_SECONDS / 3600.0

    try:
        while True:
            batch = []
            for drone in drones:
                drone.step(dt_hours)
                payload = drone.to_payload()
                batch.append(payload)
                send(payload)
                log_to_firestore(payload)
                print(
                    f"{payload['callsign']:8} "
                    f"d={payload['distance_km']:5.1f}km "
                    f"brg={payload['bearing_deg']:5.1f} "
                    f"alt={payload['altitude_m']:5.0f}m "
                    f"{payload['rf']['band']:8} "
                    f"{payload['rf']['signal_dbm']:6.1f}dBm"
                )
            print("-" * 60)
            time.sleep(TICK_SECONDS)
    except KeyboardInterrupt:
        print("\nSimulator stopped.")


if __name__ == "__main__":
    main()
