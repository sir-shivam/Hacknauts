import mongoose from 'mongoose';

/**
 * Executes a callback inside a MongoDB replica-set ACID transaction.
 */
export async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
