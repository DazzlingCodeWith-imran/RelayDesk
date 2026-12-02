import { io, Socket } from 'socket.io-client';

export function createAuthenticatedSocket(token: string): Socket {
  return io({
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
}
