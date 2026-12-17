import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'reliefloop-server',
    dbConnected: mongoose.connection.readyState === 1,
    timestamp: new Date().toISOString()
  });
});

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`ReliefLoop server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize server:', err.message);
    process.exit(1);
  });
