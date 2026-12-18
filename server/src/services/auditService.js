import { AuditLog } from '../models/index.js';

export async function recordAudit(
  { eventType, entityType, entityId, quantity = null, actorId, metadata = undefined, requestId = null },
  session = null
) {
  const doc = {
    eventType,
    entityType,
    entityId: String(entityId),
    quantity,
    actorId,
    metadata,
    requestId,
    timestamp: new Date()
  };

  const options = session ? { session } : undefined;
  const [created] = await AuditLog.create([doc], options);
  return created;
}
