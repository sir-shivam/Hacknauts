# ReliefLoop — MongoDB Data Model (12 Collections)

All schemas use Mongoose (`timestamps: true` except append-only logs/keys) and require a **MongoDB Replica Set** (MongoDB Atlas) for multi-document ACID transactions.

| Collection | Model File | Key Fields & Indexes |
| :--- | :--- | :--- |
| `users` | `User.js` | `email` (unique), `passwordHash` (`select: false`), `role` (`ADMIN`, `COORDINATOR`, `SHELTER`, `VOLUNTEER`), `assignedCentreId`, `assignedShelterId`, `isActive` |
| `collectioncentres` | `CollectionCentre.js` | `centreId` (unique, e.g. `C001`), `name`, `address`, `location: { lat, lng }`, `managerId`, `isActive` |
| `shelters` | `Shelter.js` | `shelterId` (unique, e.g. `S001`), `name`, `address`, `location: { lat, lng }`, `capacity`, `currentOccupancy`, `contactId`, `isActive` |
| `donations` | `Donation.js` | `centreId`, `itemType`, `quantity`, `donorName`, `condition` (`NEW`, `GOOD`), `createdBy`, `receivedAt` |
| `inventories` | `Inventory.js` | Unique `{ centreId, itemType }`; `totalQuantity`, `availableQuantity`, `reservedQuantity`, `inTransitQuantity`, `deliveredQuantity`, `version` |
| `requirements` | `Requirement.js` | `shelterId`, `itemType`, `requestedQuantity`, `allocatedQuantity`, `fulfilledQuantity`, `urgency`, `status` (`OPEN`, `PARTIAL`, `MET`, `REDUCED`), `reconciliationStatus`, `neededByDate`, `version` |
| `allocationbatches` | `AllocationBatch.js` | `createdBy`, `strategy` (`GREEDY_URGENCY_DISTANCE_V1`), `filters`, `totalAllocations`, `totalQuantity`, `batchStatus` |
| `allocations` | `Allocation.js` | `batchId`, `requirementId`, `centreId`, `shelterId`, `itemType`, `quantity`, `priorityRank`, `distanceKm`, `reason`, `status` (`PROPOSED`, `RESERVED`, `RELEASED`, `FULFILLED`), `idempotencyKey` (sparse unique) |
| `deliveries` | `Delivery.js` | `allocationId` (unique), `centreId`, `shelterId`, `itemType`, `quantity`, `volunteerId`, `status` (`AVAILABLE`, `ASSIGNED`, `PICKED_UP`, `IN_TRANSIT`, `DELIVERED`, `CANCELLED`), `proofObjectKey`, `idempotencyKey` (sparse unique) |
| `inventoryledgers` | `InventoryLedger.js` | Append-only delta records (`deltaTotal`, `deltaAvailable`, `deltaReserved`, `deltaInTransit`, `deltaDelivered`, `referenceType`, `referenceId`, `actorId`) |
| `auditlogs` | `AuditLog.js` | Append-only audit events (`eventType`, `entityType`, `entityId`, `quantity`, `actorId`, `metadata`, `requestId`, `timestamp` desc index) |
| `idempotencykeys` | `IdempotencyKey.js` | Unique `key` (`userId:method:route:clientKey`), `status` (`PROCESSING`/`COMPLETED`), `statusCode`, `responseBody`, 24h TTL |
