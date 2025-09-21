require('dotenv').config();
const authRoute = require('./routes/authRoute')
const { app, server, io, getOnlineUsers } = require('./lib/socket.js');
const messageRoute = require('./routes/messageRoute.js')

const cors = require('cors')
const path = require('path')
const express = require('express')
const mongoose = require('mongoose');


app.use(cors({
  origin: [
    "http://localhost:8080",  // Your React frontend
    "http://localhost:5173",  // If using Vite
    "http://127.0.0.1:3000", // Alternative localhost
  ],
  credentials: true,         // Allow cookies/auth headers
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin'
  ],
}));
app.use(express.json());



const port = process.env.PORT
mongoose.connect(process.env.URL) 
const db = mongoose.connection
db.on('error', console.error.bind(console, 'connection error:'));
db.once('connected', () => {
    console.log('connected')
})

app.use('/auth',authRoute)
app.use('/messages', messageRoute);
app.get('/health', (req, res) => {
  const socketStats = {
    connectedSockets: io.engine.clientsCount,
    onlineUsers: getOnlineUsers().length,
    rooms: Array.from(io.sockets.adapter.rooms.keys()).filter(room => !room.startsWith('socket.io')),
  };
  
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    port,
    mongodb: db.readyState === 1 ? 'connected' : 'disconnected',
    socket: socketStats,
    routes: {
      auth: '/auth/*',
      messages: '/messages/*',
    }
  });
});
server.listen(port,()=>{
    console.log(`connected to server at port ${port}`)
})
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, shutting down gracefully');
  server.close(() => {
    mongoose.connection.close();
    console.log('✅ Server closed successfully');
  });
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received, shutting down gracefully');
  server.close(() => {
    mongoose.connection.close();
    console.log('✅ Server closed successfully');
  });
});