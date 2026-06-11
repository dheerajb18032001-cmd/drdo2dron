import { io } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:4000';

export const RADAR_RANGE_KM = Number(import.meta.env.VITE_RADAR_RANGE_KM || 50);

// Single shared Socket.IO connection for the whole dashboard.
export const socket = io(SERVER_URL, {
  transports: ['websocket', 'polling'],
  reconnectionDelay: 1000,
});
