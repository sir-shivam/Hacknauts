import dotenv from 'dotenv';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '0.0.0.0';
const app = createApp();

connectDatabase()
  .then(() => {
    const server = app.listen(PORT, HOST, () => {
      console.log(`ReliefLoop server listening on http://${HOST}:${PORT}`);
    });

    const shutdown = (signal) => {
      console.log(`Received ${signal}, shutting down gracefully...`);
      server.close(() => process.exit(0));
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  })
  .catch((err) => {
    console.error('Failed to start ReliefLoop server:', err.message);
    process.exit(1);
  });
