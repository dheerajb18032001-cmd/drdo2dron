export default function StatusBar({ connected, firebase, company, droneCount }) {
  return (
    <div className="statusbar">
      {company && (
        <div className="company">
          <strong>{company.name}</strong>
          <span>{company.site}</span>
        </div>
      )}
      <div className={`chip ${connected ? 'ok' : 'bad'}`}>
        <span className="led" /> {connected ? 'Live' : 'Offline'}
      </div>
      <div className="chip neutral">{droneCount} tracks</div>
      <div className={`chip ${firebase ? 'ok' : 'warn'}`}>
        Firestore {firebase ? 'on' : 'off'}
      </div>
    </div>
  );
}
