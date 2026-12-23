const dns = require('dns');
const mongoose = require('mongoose');
const { env } = require('./env');

mongoose.set('strictQuery', true);

const isLoopbackOnlyDns = (servers) =>
  Array.isArray(servers) &&
  servers.length > 0 &&
  servers.every((s) => s === '127.0.0.1' || s === '::1');

const configureSrvDnsIfNeeded = (uri) => {
  if (!uri.startsWith('mongodb+srv://')) return;
  if (isLoopbackOnlyDns(dns.getServers())) {
    const fallbackDns = process.env.DNS_SERVERS
      ? process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean)
      : ['8.8.8.8', '1.1.1.1'];
    dns.setServers(fallbackDns);
    if (!env.isTest) {
      console.log(`[DB] Loopback-only Node DNS detected; using ${fallbackDns.join(', ')} for SRV lookup.`);
    }
  }
};

const connectDB = async (uri = env.mongodbUri) => {
  if (!uri || uri.includes('<username>') || uri.includes('<cluster-url>')) {
    throw new Error(
      'MONGODB_URI is not configured. Please add your MongoDB Atlas connection string to server/.env.'
    );
  }

  configureSrvDnsIfNeeded(uri);

  const conn = await mongoose.connect(uri, {
    maxPoolSize: 10,
    minPoolSize: 1,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    autoIndex: !env.isProduction,
  });

  if (!env.isTest) {
    console.log(`[DB] MongoDB Atlas connected: ${conn.connection.host}/${conn.connection.name}`);
  }

  return conn;
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    if (!env.isTest) {
      console.log('[DB] MongoDB connection closed.');
    }
  }
};

const getDBStatus = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
};

mongoose.connection.on('error', (err) => {
  if (!env.isTest) {
    console.error('[DB] Connection error:', err.message);
  }
});

mongoose.connection.on('disconnected', () => {
  if (!env.isTest) {
    console.warn('[DB] MongoDB disconnected.');
  }
});

module.exports = { connectDB, disconnectDB, getDBStatus };
