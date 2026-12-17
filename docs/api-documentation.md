# ReliefLoop — API Documentation (Phase 1 Contract)

Base URL (local): `http://localhost:5000/api`

All responses follow:
```json
{
  "success": true,
  "data": {},
  "message": "Optional message"
}
```

## Locked Status Enums

- **Allocation Statuses:** `PROPOSED`, `RESERVED`, `RELEASED`, `FULFILLED`
- **Delivery Statuses:** `AVAILABLE`, `ASSIGNED`, `PICKED_UP`, `IN_TRANSIT`, `DELIVERED`, `CANCELLED`
- **Urgency Levels:** `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`
- **Item Types:** `BLANKET`, `JACKET`, `THERMAL`, `KIT`

---

## 1. Health Check
- `GET /health`
  - Returns server status and MongoDB Atlas connection state.

## 2. Donations & Inventory
- `POST /donations`
  - Body: `{ "centreId": "C001", "itemType": "BLANKET", "quantity": 100 }`
  - Increments `Inventories.totalQuantity` & `Inventories.availableQuantity` and records an `AuditLogs` entry.
- `GET /inventories`
  - Lists stock balances across all collection centres (`availableQuantity`, `reservedQuantity`, `inTransitQuantity`, `deliveredQuantity`).

## 3. Shelter Requirements
- `POST /requirements`
  - Body: `{ "shelterId": "S001", "itemType": "BLANKET", "requestedQuantity": 100, "urgency": "CRITICAL" }`
- `GET /requirements`
  - Lists active and historical shelter requirements.
- `PATCH /requirements/:id`
  - Updates `requestedQuantity` and triggers surplus reconciliation if already allocated.

## 4. Intelligent Allocation & Reservation
- `POST /allocations/propose`
  - Runs the urgency-weighted allocation algorithm and returns `PROPOSED` recommendations (does **not** reserve stock).
- `POST /allocations/:id/approve`
  - Header: `Idempotency-Key: <uuid>`
  - Atomically reserves stock (`availableQuantity -> reservedQuantity`), marks allocation `RESERVED`, creates a `Deliveries` record (`AVAILABLE`), and writes `AuditLogs`.

## 5. Deliveries & Tracking
- `GET /deliveries`
  - Lists available and assigned deliveries.
- `POST /deliveries/:id/claim`
  - Header: `Idempotency-Key: <uuid>`
  - Atomically transitions delivery `AVAILABLE -> ASSIGNED` for the volunteer.
- `PATCH /deliveries/:id/status`
  - Body: `{ "status": "PICKED_UP | IN_TRANSIT | DELIVERED | CANCELLED", "proofImageUrl": "optional-s3-url" }`
  - Enforces valid state transitions on the server and records `AuditLogs`.

## 6. Audit History
- `GET /audit-logs`
  - Returns chronological inventory, allocation, and delivery audit events.
