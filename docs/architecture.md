# ReliefLoop — System Architecture

## Overview

ReliefLoop is a modular-monolith MERN application built to coordinate winter relief supplies across collection centres, shelters, volunteers, and platform administrators.

```text
React + Tailwind CSS (AWS Amplify, HTTPS)
                 |
                 | REST JSON + JWT + Idempotency-Key
                 v
Express.js API Server (AWS EC2 behind HTTPS Reverse Proxy)
   ├── Middleware: requestId -> CORS -> sanitize -> JWT auth -> RBAC
   ├── Algorithms: greedyAllocator.js (pure deterministic urgency + Haversine)
   └── Services: inventory, allocation, delivery, requirement reconciliation,
                 idempotency, audit, S3 presigned URLs
                 |
                 +---> MongoDB Atlas (Replica-Set ACID Transactions & Atomic Updates)
                 +---> Amazon S3 (Private delivery-proof photographs via presigned URLs)
```

## Core Engineering Pillars

1. **Modular Separation:** Routes & controllers stay thin; business rules and MongoDB transactions live in `server/src/services/`; `server/src/algorithms/greedyAllocator.js` is a pure function with zero Express/Mongoose dependencies.
2. **Inventory Accounting Invariant:** Every stock record maintains:
   `totalQuantity === availableQuantity + reservedQuantity + inTransitQuantity + deliveredQuantity`
3. **Deterministic Explainable Allocation:** Open requirements (`OPEN`, `PARTIAL`, `REDUCED`) are ranked `CRITICAL -> HIGH -> MEDIUM -> LOW`, then `neededByDate`, `createdAt`, and `_id`. Candidate centres are ranked by Haversine straight-line distance (falling back to stock availability when coordinates are absent). Proposals never deduct stock until approved.
4. **Concurrency & Consistency:**
   - Single-document atomic conditional updates (`findOneAndUpdate` with `$gte` or `status: 'AVAILABLE'`).
   - Multi-document ACID transactions (`session.withTransaction`) across `Inventories`, `Allocations`, `Deliveries`, `Requirements`, `InventoryLedger`, `AuditLogs`, and `IdempotencyKeys`.
   - Scoped `Idempotency-Key` replay protection.
5. **Mid-Route Requirement Reconciliation:** Reducing a requirement releases unpicked (`AVAILABLE`/`ASSIGNED`) stock and cancels linked pre-pickup deliveries, while protecting `PICKED_UP`, `IN_TRANSIT`, and `DELIVERED` supplies.
