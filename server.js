import express from "express";
import https from "https";
import fs from "fs";
import { Server } from "socket.io";

const app = express();

// HTTPS server with SSL certificates
const httpsServer = https.createServer(
  {
    key: fs.readFileSync('./cert/server.key'),
    cert: fs.readFileSync('./cert/server.crt')
  },
  app
);

app.use(express.static('public'));

// Socket.IO server
const io = new Server(httpsServer, { cors: { origin: '*' } });

io.on('connection', socket => {
  console.log('User connected:', socket.id);

  // Send existing peers to the joining user
  socket.on('join-meeting', () => {
    const peers = [...io.sockets.sockets.keys()].filter(id => id !== socket.id);
    socket.emit('peers', peers);

    // Notify all other users about the new user
    socket.broadcast.emit('new-peer', socket.id);
  });

  // Handle leaving meeting
  socket.on('leave-meeting', () => {
    console.log('User left meeting:', socket.id);
    socket.broadcast.emit('peer-left', socket.id);
  });

  // Handle WebRTC signaling
  socket.on('signal', ({ to, description, candidate }) => {
    if (to) {
      io.to(to).emit('signal', { from: socket.id, description, candidate });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    socket.broadcast.emit('peer-left', socket.id);
  });
});

// Start HTTPS server
httpsServer.listen(1234, err => {
  if (err) console.log('Server crash', err);
  else console.log('Server running on https://localhost:1234');
});
