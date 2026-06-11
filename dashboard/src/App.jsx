import { useEffect, useReducer, useState } from 'react';
import { socket } from './socket.js';
import RadarView from './components/RadarView.jsx';
import DroneList from './components/DroneList.jsx';
import AlertsPanel from './components/AlertsPanel.jsx';
import StatusBar from './components/StatusBar.jsx';

const initialState = {
  drones: {}, // id -> latest payload
  trails: {}, // id -> [{x_km,y_km}]
  alerts: [], // newest first
  company: null,
  firebase: false,
};

function reducer(state, action) {
  switch (action.type) {
    case 'snapshot': {
      const drones = {};
      for (const d of action.payload.drones || []) drones[d.id] = d;
      return {
        ...state,
        drones,
        trails: action.payload.trails || {},
        alerts: (action.payload.alerts || []).slice().reverse(),
        company: action.payload.company || state.company,
        firebase: !!action.payload.firebase,
      };
    }
    case 'telemetry': {
      const { drone, trail } = action.payload;
      return {
        ...state,
        drones: { ...state.drones, [drone.id]: drone },
        trails: { ...state.trails, [drone.id]: trail },
      };
    }
    case 'drone:new':
      return { ...state, company: action.payload.company || state.company };
    case 'alert':
      return { ...state, alerts: [action.payload, ...state.alerts].slice(0, 100) };
    default:
      return state;
  }
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onSnapshot = (p) => dispatch({ type: 'snapshot', payload: p });
    const onTelemetry = (p) => dispatch({ type: 'telemetry', payload: p });
    const onNew = (p) => dispatch({ type: 'drone:new', payload: p });
    const onAlert = (p) => dispatch({ type: 'alert', payload: p });

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('snapshot', onSnapshot);
    socket.on('telemetry', onTelemetry);
    socket.on('drone:new', onNew);
    socket.on('alert', onAlert);
    if (socket.connected) setConnected(true);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('snapshot', onSnapshot);
      socket.off('telemetry', onTelemetry);
      socket.off('drone:new', onNew);
      socket.off('alert', onAlert);
    };
  }, []);

  const drones = Object.values(state.drones);
  // Active cross-trajectory pairs for highlighting on the radar.
  const crossPairs = state.alerts
    .filter((a) => a.type === 'cross-trajectory' && a.pairId)
    .slice(0, 12)
    .map((a) => a.pairId.split('|'));

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="dot" />
          <h1>Radar Drone Detection</h1>
        </div>
        <StatusBar
          connected={connected}
          firebase={state.firebase}
          company={state.company}
          droneCount={drones.length}
        />
      </header>

      <main className="layout">
        <section className="panel radar-panel">
          <h2>Radar PPI</h2>
          <RadarView
            drones={drones}
            trails={state.trails}
            crossPairs={crossPairs}
            selected={selected}
            onSelect={setSelected}
          />
        </section>

        <aside className="side">
          <section className="panel">
            <h2>Tracked Drones</h2>
            <DroneList
              drones={drones}
              selected={selected}
              onSelect={setSelected}
            />
          </section>
          <section className="panel alerts">
            <h2>Alerts</h2>
            <AlertsPanel alerts={state.alerts} />
          </section>
        </aside>
      </main>
    </div>
  );
}
