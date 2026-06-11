const ICONS = {
  'cross-trajectory': '⚠',
  'rf-anomaly': '📡',
  'range-breach': '↗',
};

function timeAgo(ts) {
  const diff = (Date.now() - new Date(ts).getTime()) / 1000;
  if (diff < 60) return `${Math.max(0, Math.floor(diff))}s ago`;
  return `${Math.floor(diff / 60)}m ago`;
}

export default function AlertsPanel({ alerts }) {
  if (alerts.length === 0) {
    return <p className="empty">No alerts. All tracks nominal.</p>;
  }
  return (
    <ul className="alert-list">
      {alerts.map((a, i) => (
        <li key={`${a.timestamp}-${i}`} className={`alert sev-${a.severity}`}>
          <span className="ico">{ICONS[a.type] || '•'}</span>
          <div className="body">
            <div className="msg">{a.message}</div>
            <div className="meta">
              <span className={`tag ${a.type}`}>{a.type}</span>
              <span className="ts">{timeAgo(a.timestamp)}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
