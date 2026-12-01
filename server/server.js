import express from 'express';
import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { StandaloneRoomManager } from './rooms.js';

const PORT = Number(process.env.PORT) || 3001;
const app = express();

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', game: 'NIGHTMARE: THE ABANDONED' });
});

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*',
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
});

const manager = new StandaloneRoomManager(io);
io.on('connection', (socket) => manager.handleConnection(socket));

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`NIGHTMARE Multiplayer Server running on port ${PORT}`);
});
