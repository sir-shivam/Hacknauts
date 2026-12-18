import dotenv from 'dotenv';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';

dotenv.config();

const PORT = process.env.PORT || 5000;
const app = createApp();

connectDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`ReliefLoop server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start ReliefLoop server:', err.message);
    process.exit(1);
  });
