const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const FriendRequest = require('../models/FriendRequest');

let ioInstance = null;
const onlineSockets = new Map(); // userId -> Set<socketId>
const listeningSessions = new Map(); // conversationKey -> sessionState

function makeConversationKey(idA, idB) {
  return [String(idA), String(idB)].sort().join(':');
}

async function areFriends(userIdA, userIdB) {
  const rel = await FriendRequest.findOne({
    status: 'accepted',
    $or: [
      { requester: userIdA, recipient: userIdB },
      { requester: userIdB, recipient: userIdA },
    ],
  }).lean();
  return Boolean(rel);
}

function getOnlineUserIds() {
  return Array.from(onlineSockets.keys());
}

function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
}

function initSocketServer(httpServer, corsOptions) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOptions.origin,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  ioInstance = io;

  // Authenticate every WebSocket handshake with JWT
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('AUTH_REQUIRED'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id name profilePicture').lean();
      if (!user) return next(new Error('USER_NOT_FOUND'));
      socket.userId = String(user._id);
      socket.userName = user.name || 'SANATÇI';
      next();
    } catch {
      next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    socket.join(`user:${userId}`);

    if (!onlineSockets.has(userId)) {
      onlineSockets.set(userId, new Set());
    }
    onlineSockets.get(userId).add(socket.id);

    io.emit('presence:update', { onlineUserIds: getOnlineUserIds() });

    // Real-time typing indicator
    socket.on('chat:typing', ({ toUserId, isTyping }) => {
      if (!toUserId) return;
      emitToUser(toUserId, 'chat:typing', {
        fromUserId: userId,
        isTyping: Boolean(isTyping),
      });
    });

    // Synchronized Listening Session: Query active session for a friend conversation
    socket.on('listen:query', ({ friendId }) => {
      if (!friendId) return;
      const convKey = makeConversationKey(userId, friendId);
      const session = listeningSessions.get(convKey) || null;
      socket.emit('listen:state', { conversationKey: convKey, session });
    });

    // Synchronized Listening Session: Start / Change Track
    socket.on('listen:start', async ({ friendId, track }) => {
      try {
        if (!friendId || !track || !track.audioUrl) return;
        const ok = await areFriends(userId, friendId);
        if (!ok) return;

        const convKey = makeConversationKey(userId, friendId);
        const session = {
          conversationKey: convKey,
          hostId: userId,
          hostName: socket.userName,
          participants: [userId, String(friendId)],
          track: {
            _id: String(track._id || ''),
            title: track.title || 'PARÇA',
            artistName: track.artistName || socket.userName,
            coverImageUrl: track.coverImageUrl || '',
            audioUrl: track.audioUrl,
          },
          isPlaying: true,
          currentTime: 0,
          updatedAt: Date.now(),
        };
        listeningSessions.set(convKey, session);
        emitToUser(userId, 'listen:state', { conversationKey: convKey, session });
        emitToUser(friendId, 'listen:state', { conversationKey: convKey, session });
      } catch {
        // silent
      }
    });

    // Synchronized Listening Session: Play / Pause / Seek Sync
    socket.on('listen:sync', ({ friendId, isPlaying, currentTime }) => {
      if (!friendId) return;
      const convKey = makeConversationKey(userId, friendId);
      const existing = listeningSessions.get(convKey);
      if (!existing) return;

      const updated = {
        ...existing,
        isPlaying: typeof isPlaying === 'boolean' ? isPlaying : existing.isPlaying,
        currentTime: Number.isFinite(Number(currentTime)) ? Number(currentTime) : existing.currentTime,
        updatedBy: userId,
        updatedAt: Date.now(),
      };
      listeningSessions.set(convKey, updated);
      emitToUser(friendId, 'listen:state', { conversationKey: convKey, session: updated });
      emitToUser(userId, 'listen:state', { conversationKey: convKey, session: updated });
    });

    // Synchronized Listening Session: End
    socket.on('listen:end', ({ friendId }) => {
      if (!friendId) return;
      const convKey = makeConversationKey(userId, friendId);
      listeningSessions.delete(convKey);
      emitToUser(userId, 'listen:state', { conversationKey: convKey, session: null });
      emitToUser(friendId, 'listen:state', { conversationKey: convKey, session: null });
    });

    socket.on('disconnect', () => {
      const set = onlineSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) onlineSockets.delete(userId);
      }
      io.emit('presence:update', { onlineUserIds: getOnlineUserIds() });
    });
  });

  return io;
}

module.exports = {
  initSocketServer,
  emitToUser,
  getOnlineUserIds,
};
