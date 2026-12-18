import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { seedDemoDatabase } from './seedData.js';

dotenv.config();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run destructive demo seed in NODE_ENV=production.');
  }

  await connectDatabase();
  const summary = await seedDemoDatabase({ clearExisting: true });
  console.log('Seed completed successfully:', summary);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
