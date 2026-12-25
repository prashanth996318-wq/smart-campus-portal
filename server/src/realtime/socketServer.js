const { Server } = require('socket.io');
const { verifyAccessToken } = require('../utils/jwt');
const User = require('../models/User');

let ioInstance = null;

const getUserRoom = (userId) => `user:${String(userId)}`;

const initSocketServer = (httpServer, isOriginAllowed) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (isOriginAllowed(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by Socket.IO CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (typeof socket.handshake.headers?.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7)
          : '');

      if (!token) {
        return next(new Error('Authentication token required.'));
      }

      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.sub).select('_id role isActive name');
      if (!user || !user.isActive) {
        return next(new Error('User account is inactive or not found.'));
      }

      socket.user = {
        id: String(user._id),
        role: user.role,
        name: user.name,
      };
      return next();
    } catch {
      return next(new Error('Invalid or expired authentication token.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const ownRoom = getUserRoom(socket.user.id);
    socket.join(ownRoom);

    // Explicitly block any client attempt to subscribe to another user's channel
    socket.on('subscribe', (_payload, ack) => {
      if (typeof ack === 'function') {
        ack({ ok: false, message: 'Cross-user subscriptions are forbidden.' });
      }
    });
  });

  return ioInstance;
};

const emitToUser = (userId, eventName, payload) => {
  if (!ioInstance || !userId) return false;
  try {
    ioInstance.to(getUserRoom(userId)).emit(eventName, payload);
    return true;
  } catch {
    return false;
  }
};

const isUserConnected = (userId) => {
  if (!ioInstance || !userId) return false;
  const room = ioInstance.sockets.adapter.rooms.get(getUserRoom(userId));
  return Boolean(room && room.size > 0);
};

const getIO = () => ioInstance;

module.exports = {
  initSocketServer,
  emitToUser,
  isUserConnected,
  getUserRoom,
  getIO,
};
