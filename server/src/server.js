const http = require('node:http');
const { env, validateEnv } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const { initSocketServer } = require('./realtime/socketServer');
const { reconcilePendingPushDeliveries } = require('./services/pushService');

let server;
let pushRetryTimer;

const startServer = async () => {
  try {
    validateEnv({ requireDb: true });
    await connectDB();

    const httpServer = http.createServer(app);
    initSocketServer(httpServer, app.isOriginAllowed);

    server = httpServer.listen(env.port, () => {
      console.log(
        `[SERVER] Smart Campus API running on http://localhost:${env.port} (${env.nodeEnv})`
      );
      void reconcilePendingPushDeliveries().catch(() => {});
      pushRetryTimer = setInterval(() => {
        void reconcilePendingPushDeliveries().catch(() => {});
      }, 60 * 1000).unref();
    });
  } catch (err) {
    console.error('[FATAL] Failed to start server:', err.message);
    process.exit(1);
  }
};

const gracefulShutdown = async (signal) => {
  console.log(`\n[SERVER] Received ${signal}. Shutting down gracefully...`);
  if (pushRetryTimer) clearInterval(pushRetryTimer);
  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    // Force exit if connections hang
    setTimeout(() => process.exit(1), 10000).unref();
  } else {
    await disconnectDB();
    process.exit(0);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED_REJECTION]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT_EXCEPTION]', err);
  gracefulShutdown('UNCAUGHT_EXCEPTION');
});

startServer();
