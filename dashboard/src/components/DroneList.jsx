export default function DroneList({ drones, selected, onSelect }) {
  if (drones.length === 0) {
    return <p className="empty">No drones detected. Start the Python simulator.</p>;
  }

  const sorted = [...drones].sort((a, b) => a.distance_km - b.distance_km);

  return (
    <div className="drone-table">
      <div className="row head">
        <span>Callsign</span>
        <span>Dist</span>
        <span>Brg</span>
        <span>Alt</span>
        <span>RF</span>
      </div>
      {sorted.map((d) => (
        <div
          key={d.id}
          className={`row ${selected === d.id ? 'sel' : ''}`}
          onClick={() => onSelect(selected === d.id ? null : d.id)}
        >
          <span className="cs">
            {d.callsign}
            <small>{d.model}</small>
          </span>
          <span>{d.distance_km.toFixed(1)} km</span>
          <span>{d.bearing_deg.toFixed(0)}°</span>
          <span>{d.altitude_m.toFixed(0)} m</span>
          <span className="rf">
            {d.rf?.band}
            <small>{d.rf?.signal_dbm} dBm</small>
          </span>
        </div>
      ))}
    </div>
  );
}
