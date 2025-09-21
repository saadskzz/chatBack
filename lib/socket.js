const { Server } = require("socket.io");
const mongoose = require('mongoose');
const http = require("http");
const Message = require('../models/messageModel');
const express = require("express");
const jwt = require('jsonwebtoken');
const User = require('../models/userModel'); 
const { createToken } = require('../middlewares/middleware'); 

const app = express();
const server = http.createServer(app);


const io = new Server(server, {
  cors: {
    origin: [
      "http://localhost:8080",  
      "http://localhost:3000",  
      "http://localhost:5173",  
    ],
    methods: ["GET", "POST"],
    credentials: true,
    transports: ['websocket', 'polling'],
  },
});


io.use(async (socket, next) => {
  try {
    console.log('🔐 Socket authentication attempt:', socket.id);
    
    
    const token = socket.handshake.auth.token || socket.handshake.query.token;
    
    if (!token) {
      console.log('❌ No token provided for socket:', socket.id);
      return next(new Error('Authentication required: No token provided'));
    }

    
    const decode = jwt.verify(token, process.env.JWTSECRET);
    
    
    const user = await User.findById(decode.id).select('-password');
    
    if (!user) {
      console.log(' User not found for token:', decode.id);
      return next(new Error('Authentication failed: User not found'));
    }

    
    socket.userId = user._id.toString();
    socket.user = user;
    socket.token = token;
    
    console.log(` Socket authenticated: ${user.firstName} ${user.lastName} (${socket.userId})`);
    next();
    
  } catch (error) {
    console.error(' Socket auth error:', error.message);
    next(new Error(`Authentication failed: ${error.message}`));
  }
});

const userSocketMap = {}; 
const onlineUsers = new Set(); 
const typingUsers = new Map(); 

function getReceiverSocketId(userId) {
  return userSocketMap[userId];
}

function getOnlineUsers() {
  return Array.from(onlineUsers);
}


io.on("connection", (socket) => {
  const { userId, user } = socket;
  
  console.log(`👤 User ${user.firstName} ${user.lastName} connected via socket ${socket.id}`);
  
  
  userSocketMap[userId] = socket.id;
  onlineUsers.add(userId);
  
  
  socket.join(userId);
  
  
  socket.broadcast.emit("userOnline", { 
    userId, 
    user: {
      _id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
    }
  });
  
  
  const onlineUsersWithDetails = Array.from(onlineUsers).map(onlineUserId => {
    const socket = io.sockets.sockets.get(userSocketMap[onlineUserId]);
    return socket?.user ? {
      _id: socket.user._id,
      firstName: socket.user.firstName,
      lastName: socket.user.lastName,
    } : null;
  }).filter(Boolean);
  
  socket.emit("getOnlineUsers", onlineUsersWithDetails);
  
  
  socket.emit("userStatus", { userId, isOnline: true });
  
  
  socket.on("sendPrivateMessage", async (messageData) => {
    const { receiverId, text, image } = messageData;
    
    try {
      console.log(`📤 ${user.firstName} sending to ${receiverId}:`, { text: text?.substring(0, 20), hasImage: !!image });
      
      
      if (!text && !image) {
        socket.emit("messageError", { error: "Message content is required" });
        return;
      }
      
      
      let imageUrl = null;
      if (image) {
        const uploadResponse = await cloudinary.uploader.upload(image, {
          folder: 'chat_images',
          resource_type: 'image',
          quality: 'auto',
        });
        imageUrl = uploadResponse.secure_url;
      }

      const newMessage = new Message({
        senderId: userId,
        receiverId,
        text: text?.trim(),
        image: imageUrl,
        read: false,
      });

      await newMessage.save();
      
      
      const messageForEmit = {
        _id: newMessage._id,
        senderId: newMessage.senderId,
        receiverId: newMessage.receiverId,
        text: newMessage.text,
        image: newMessage.image,
        createdAt: newMessage.createdAt,
        updatedAt: newMessage.updatedAt,
        sender: {
          _id: user._id,
          firstName: user.firstName,
          lastName: user.lastName,
        },
      };

      
      const receiverSocketId = getReceiverSocketId(receiverId);
      if (receiverSocketId) {
        io.to(receiverId).emit("newPrivateMessage", messageForEmit);
        console.log(` Message delivered to ${receiverId} via socket`);
      } else {
        console.log(` Receiver ${receiverId} offline - message queued in DB`);
      }
      
      
      socket.emit("messageSent", messageForEmit);
      
      
      io.emit("updateChatList", { 
        chatId: receiverId, 
        lastMessage: messageForEmit,
        unreadCount: 1 
      });
      
    } catch (error) {
      console.error("Socket message error:", error);
      socket.emit("messageError", { 
        error: "Failed to send message", 
        details: error.message 
      });
    }
  });

  
  socket.on("startTyping", ({ receiverId }) => {
    if (userSocketMap[receiverId]) {
      
      const existingTimeout = typingUsers.get(`${userId}-${receiverId}`);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
      }
      
      
      const timeoutId = setTimeout(() => {
        io.to(receiverId).emit("userStoppedTyping", { senderId: userId });
        typingUsers.delete(`${userId}-${receiverId}`);
      }, 2000); 
      
      typingUsers.set(`${userId}-${receiverId}`, timeoutId);
      io.to(receiverId).emit("userStartedTyping", { 
        senderId: userId, 
        senderName: `${user.firstName} ${user.lastName}`,
        receiverId 
      });
    }
  });

  
  socket.on("messageRead", async ({ messageIds, receiverId }) => {
    try {
      
      const result = await Message.updateMany(
        { 
          _id: { $in: messageIds },
          receiverId: userId,
          read: { $ne: true }
        },
        { 
          read: true,
          readAt: new Date()
        }
      );
      
      if (result.modifiedCount > 0) {
        console.log(`📖 ${result.modifiedCount} messages marked as read by ${userId}`);
        
        
        if (userSocketMap[receiverId]) {
          io.to(receiverId).emit("messagesRead", { 
            readerId: userId, 
            messageIds,
            count: result.modifiedCount 
          });
        }
      }
    } catch (error) {
      console.error("Read receipt error:", error);
    }
  });

  socket.on("disconnect", (reason) => {
    console.log(`👤 ${user.firstName} ${user.lastName} disconnected (${reason}): ${socket.id}`);
    
    
    delete userSocketMap[userId];
    onlineUsers.delete(userId);
    
    
    for (const [key, timeoutId] of typingUsers.entries()) {
      if (key.startsWith(`${userId}-`)) {
        clearTimeout(timeoutId);
        typingUsers.delete(key);
      }
    }
    
    
    socket.broadcast.emit("userOffline", { 
      userId, 
      user: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
      }
    });
    
    
    const onlineUsersWithDetails = Array.from(onlineUsers).map(onlineUserId => {
      const onlineSocket = io.sockets.sockets.get(userSocketMap[onlineUserId]);
      return onlineSocket?.user ? {
        _id: onlineSocket.user._id,
        firstName: onlineSocket.user.firstName,
        lastName: onlineSocket.user.lastName,
      } : null;
    }).filter(Boolean);
    
    io.emit("getOnlineUsers", onlineUsersWithDetails);
    socket.broadcast.emit("userStatus", { userId, isOnline: false });
    
    console.log(`📊 Active connections: ${Object.keys(userSocketMap).length}`);
  });

  
  socket.on("connect_error", (error) => {
    console.error(` Socket ${socket.id} error:`, error.message);
    socket.emit("connectionError", { error: error.message });
  });
});


process.on('SIGTERM', cleanShutdown);
process.on('SIGINT', cleanShutdown);

function cleanShutdown() {
  console.log('🛑 Shutting down gracefully...');
  
  
  Object.values(userSocketMap).forEach(socketId => {
    const socket = io.sockets.sockets.get(socketId);
    if (socket) socket.disconnect(true);
  });
  
  
  for (const [, timeoutId] of typingUsers.entries()) {
    clearTimeout(timeoutId);
  }
  
  
  io.close(() => {
    server.close(() => {
      console.log('✅ Server closed successfully');
      mongoose.connection.close();
      process.exit(0);
    });
  });
}

const exportsObj = {
  io,
  app,
  server,
  getReceiverSocketId,
  getOnlineUsers,
  onlineUsers: () => Array.from(onlineUsers)
};

module.exports = exportsObj;