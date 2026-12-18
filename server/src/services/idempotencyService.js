import { IdempotencyKey } from '../models/index.js';
import { AppError, badRequest, conflict } from '../utils/errors.js';

export function buildScopedIdempotencyKey({ userId, method, routeFingerprint, rawKey }) {
  return `${String(userId)}:${method.toUpperCase()}:${routeFingerprint}:${rawKey}`;
}

/**
 * Executes an idempotent business operation with a client-supplied Idempotency-Key header.
 * Completed responses are persisted inside the same transaction as the business mutation.
 */
export async function runIdempotent({
  req,
  routeFingerprint,
  requireKey = true,
  execute
}) {
  const rawKey = req.get('Idempotency-Key')?.trim();
  if (!rawKey) {
    if (requireKey) {
      throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required for this operation.');
    }
    return { replayed: false, ...(await execute(null)) };
  }

  const scopedKey = buildScopedIdempotencyKey({
    userId: req.user._id,
    method: req.method,
    routeFingerprint,
    rawKey
  });

  const existing = await IdempotencyKey.findOne({ key: scopedKey }).lean();
  if (existing) {
    if (existing.status === 'COMPLETED') {
      return {
        replayed: true,
        statusCode: existing.statusCode || 200,
        body: existing.responseBody
      };
    }
    throw conflict(
      'IDEMPOTENCY_IN_PROGRESS',
      'A request with this Idempotency-Key is currently being processed.'
    );
  }

  // Acquire in-flight PROCESSING lock before running the business transaction
  try {
    await IdempotencyKey.create({
      key: scopedKey,
      userId: req.user._id,
      routeFingerprint,
      status: 'PROCESSING'
    });
  } catch (err) {
    if (err.code === 11000) {
      const raced = await IdempotencyKey.findOne({ key: scopedKey }).lean();
      if (raced?.status === 'COMPLETED') {
        return {
          replayed: true,
          statusCode: raced.statusCode || 200,
          body: raced.responseBody
        };
      }
      throw conflict(
        'IDEMPOTENCY_IN_PROGRESS',
        'A concurrent request with this Idempotency-Key is already in progress.'
      );
    }
    throw err;
  }

  try {
    const outcome = await execute({
      rawKey,
      scopedKey,
      saveCompletedInsideTx: async ({ statusCode, responseBody }, session) => {
        await IdempotencyKey.findOneAndUpdate(
          { key: scopedKey },
          {
            $set: {
              status: 'COMPLETED',
              statusCode,
              responseBody
            }
          },
          { session, new: true }
        );
      }
    });

    return {
      replayed: false,
      statusCode: outcome.statusCode,
      body: outcome.responseBody
    };
  } catch (err) {
    // Release PROCESSING lock on failure unless it was already completed
    await IdempotencyKey.deleteOne({ key: scopedKey, status: 'PROCESSING' }).catch(() => {});
    if (err instanceof AppError) throw err;
    throw err;
  }
}
