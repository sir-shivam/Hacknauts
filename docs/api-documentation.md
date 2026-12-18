# ReliefLoop — Technical Reference, Database Schema & API Documentation

> **Project:** ReliefLoop (Team Hacknauts)  
> **Base URL (Local):** `http://localhost:5000/api`  
> **Authentication:** `Authorization: Bearer <jwt>` (required on all endpoints except `/health` and `/auth/*`)

All API responses follow a consistent envelope:

```json
{
  "success": true,
  "data": {},
  "message": "Optional status message"
}
```

---

## 1. Locked Enums & Constants

Must match `server/src/utils/constants.js` and `client/src/utils/constants.js`:

- **User Roles:** `ADMIN`, `COORDINATOR`, `SHELTER`, `VOLUNTEER`
- **Item Types:** `BLANKET`, `JACKET`, `THERMAL`, `KIT`
- **Urgency Levels:** `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`
- **Requirement Statuses:** `OPEN`, `PARTIAL`, `MET`, `REDUCED`
- **Allocation Statuses:** `PROPOSED`, `RESERVED`, `RELEASED`, `FULFILLED`
- **Delivery Statuses:** `AVAILABLE`, `ASSIGNED`, `PICKED_UP`, `IN_TRANSIT`, `DELIVERED`, `CANCELLED`

---

## 2. MongoDB Collection Definitions

All collections include `timestamps: true` (`createdAt`, `updatedAt`).

### 2.1 `Users`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `name` | `String` | Required |
| `email` | `String` | Required, **unique index**, lowercase |
| `passwordHash` | `String` | Required (bcrypt hash) |
| `role` | `String` | Enum: `ADMIN`, `COORDINATOR`, `SHELTER`, `VOLUNTEER` |
| `phone` | `String` | Optional |
| `assignedCentreId` | `String` | Optional (e.g. `"C001"`) |
| `assignedShelterId` | `String` | Optional (e.g. `"S001"`) |

### 2.2 `CollectionCentres`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `centreId` | `String` | Required, **unique index** (e.g. `"C001"`) |
| `name` | `String` | Required |
| `address` | `String` | Required |
| `location` | `{ lat: Number, lng: Number }` | Coordinates for distance weighting |
| `managerId` | `ObjectId` | Ref `Users` |
| `isActive` | `Boolean` | Default `true` |

### 2.3 `Shelters`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `shelterId` | `String` | Required, **unique index** (e.g. `"S001"`) |
| `name` | `String` | Required |
| `address` | `String` | Required |
| `location` | `{ lat: Number, lng: Number }` | Coordinates |
| `capacity` | `Number` | Max occupancy |
| `currentOccupancy` | `Number` | Current residents |
| `contactId` | `ObjectId` | Ref `Users` |

### 2.4 `Inventories`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `centreId` | `String` | Required (e.g. `"C001"`) |
| `itemType` | `String` | Enum: `BLANKET`, `JACKET`, `THERMAL`, `KIT` |
| `totalQuantity` | `Number` | Default `0`, `min: 0` |
| `availableQuantity` | `Number` | Default `0`, `min: 0` |
| `reservedQuantity` | `Number` | Default `0`, `min: 0` |
| `inTransitQuantity` | `Number` | Default `0`, `min: 0` |
| `deliveredQuantity` | `Number` | Default `0`, `min: 0` |
| `version` | `Number` | Default `0` (incremented on every mutation) |
| **Index** | `{ centreId: 1, itemType: 1 }` | **Compound unique index** |

**Invariant:** `totalQuantity === availableQuantity + reservedQuantity + inTransitQuantity + deliveredQuantity`

### 2.5 `Requirements`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `shelterId` | `String` | Required (e.g. `"S001"`) |
| `itemType` | `String` | Enum: `BLANKET`, `JACKET`, `THERMAL`, `KIT` |
| `requestedQuantity` | `Number` | Required, `min: 1` |
| `allocatedQuantity` | `Number` | Default `0` |
| `fulfilledQuantity` | `Number` | Default `0` |
| `urgency` | `String` | Enum: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` |
| `status` | `String` | Enum: `OPEN`, `PARTIAL`, `MET`, `REDUCED` |
| `createdBy` | `ObjectId` | Ref `Users` |
| **Index** | `{ status: 1, urgency: 1 }` | Query optimization for allocator |

### 2.6 `Allocations`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `requirementId` | `ObjectId` | Ref `Requirements`, required |
| `centreId` | `String` | Required |
| `shelterId` | `String` | Required |
| `itemType` | `String` | Enum: `BLANKET`, `JACKET`, `THERMAL`, `KIT` |
| `quantity` | `Number` | Required, `min: 1` |
| `status` | `String` | Enum: `PROPOSED`, `RESERVED`, `RELEASED`, `FULFILLED` |
| `idempotencyKey` | `String` | **Unique sparse index** |
| `approvedBy` | `ObjectId` | Ref `Users` |
| `approvedAt` | `Date` | Timestamp of approval |
| **Index** | `{ requirementId: 1, status: 1 }` | Query optimization for reconciliation |

### 2.7 `Deliveries`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `allocationId` | `ObjectId` | Ref `Allocations`, required |
| `centreId` | `String` | Required |
| `shelterId` | `String` | Required |
| `itemType` | `String` | Enum: `BLANKET`, `JACKET`, `THERMAL`, `KIT` |
| `quantity` | `Number` | Required, `min: 1` |
| `volunteerId` | `ObjectId` | Ref `Users`, default `null` |
| `status` | `String` | Enum: `AVAILABLE`, `ASSIGNED`, `PICKED_UP`, `IN_TRANSIT`, `DELIVERED`, `CANCELLED` |
| `idempotencyKey` | `String` | **Unique sparse index** |
| `proofImageUrl` | `String` | Optional S3 URL attached on `DELIVERED` |
| `assignedAt` | `Date` | Transition timestamp |
| `pickedUpAt` | `Date` | Transition timestamp |
| `inTransitAt` | `Date` | Transition timestamp |
| `deliveredAt` | `Date` | Transition timestamp |
| **Index** | `{ status: 1, volunteerId: 1 }` | Volunteer queue & active deliveries |

### 2.8 `AuditLogs`
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `eventType` | `String` | e.g. `DONATION_RECORDED`, `INVENTORY_RESERVED`, `ALLOCATION_RELEASED`, `DELIVERY_CLAIMED`, `DELIVERY_STATUS_UPDATED` |
| `entityType` | `String` | `INVENTORY`, `REQUIREMENT`, `ALLOCATION`, `DELIVERY` |
| `entityId` | `String` | Document ID or `centreId:itemType` |
| `quantity` | `Number` | Affected quantity |
| `actorId` | `ObjectId` | Ref `Users` |
| `metadata` | `Mixed` | `{ before, after, reason, note }` |
| `timestamp` | `Date` | Default `Date.now`, **indexed `-1`** |

### 2.9 `IdempotencyKeys` *(Helper Collection)*
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `key` | `String` | Required, **unique index** |
| `statusCode` | `Number` | Stored HTTP status |
| `responseBody` | `Mixed` | Cached JSON response |
| `createdAt` | `Date` | TTL index (`expires: 86400`) |

---

## 3. REST API Endpoints

### 3.1 Health & Authentication

#### `GET /api/health`
- **Access:** Public
- **Response (`200`):**
```json
{
  "success": true,
  "service": "reliefloop-server",
  "dbConnected": true,
  "timestamp": "2026-12-17T20:00:00.000Z"
}
```

#### `POST /api/auth/register`
- **Access:** Public
- **Body:** `{ "name": "Aarav", "email": "aarav@ngo.org", "password": "secret", "role": "VOLUNTEER" }`
- **Response (`201`):** `{ "success": true, "data": { "token": "<jwt>", "user": { ... } } }`

#### `POST /api/auth/login`
- **Access:** Public
- **Body:** `{ "email": "aarav@ngo.org", "password": "secret" }`
- **Response (`200`):** `{ "success": true, "data": { "token": "<jwt>", "user": { ... } } }`

---

### 3.2 Centres, Shelters, Donations & Inventory

#### `GET /api/centres`
- **Access:** Any authenticated user
- **Response (`200`):** Lists all collection centres.

#### `GET /api/shelters`
- **Access:** Any authenticated user
- **Response (`200`):** Lists all shelters.

#### `POST /api/donations`
- **Access:** `ADMIN`, `COORDINATOR`
- **Body:**
```json
{
  "centreId": "C001",
  "itemType": "BLANKET",
  "quantity": 100
}
```
- **Behavior:** Atomically increments `Inventories.totalQuantity` and `Inventories.availableQuantity` (upsert if missing) and records an `AuditLogs` entry (`DONATION_RECORDED`).
- **Response (`201`):** Updated `Inventory` record.

#### `GET /api/inventories`
- **Access:** Any authenticated user
- **Query Params:** `?centreId=C001&itemType=BLANKET` (optional)
- **Response (`200`):** Consolidated stock across collection centres (`totalQuantity`, `availableQuantity`, `reservedQuantity`, `inTransitQuantity`, `deliveredQuantity`).

---

### 3.3 Shelter Requirements & Reconciliation

#### `POST /api/requirements`
- **Access:** `ADMIN`, `SHELTER`
- **Body:**
```json
{
  "shelterId": "S001",
  "itemType": "BLANKET",
  "requestedQuantity": 100,
  "urgency": "CRITICAL"
}
```
- **Response (`201`):** Created `Requirements` record with `status: "OPEN"`.

#### `GET /api/requirements`
- **Access:** Any authenticated user
- **Query Params:** `?status=OPEN&urgency=CRITICAL` (optional)
- **Response (`200`):** Requirements sorted by urgency (`CRITICAL` -> `HIGH` -> `MEDIUM` -> `LOW`).

#### `PATCH /api/requirements/:id`
- **Access:** `ADMIN`, `SHELTER`
- **Body:** `{ "requestedQuantity": 60 }`
- **Behavior (Reconciliation):**
  - Identifies excess (`allocatedQuantity - newRequestedQuantity`).
  - Releases `PROPOSED` or unpicked `RESERVED` (`Delivery.status` in `AVAILABLE` / `ASSIGNED`) stock back to `Inventories.availableQuantity` inside a MongoDB transaction.
  - Does **not** release supplies already `PICKED_UP`, `IN_TRANSIT`, or `DELIVERED`.
  - Records `AuditLogs` (`ALLOCATION_RELEASED` / `REQUIREMENT_REDUCED`).
- **Response (`200`):** Updated requirement + reconciliation summary (`releasedQuantity`, `untouchedInTransitQuantity`).

---

### 3.4 Intelligent Allocation & Reservation

#### `POST /api/allocations/propose`
- **Access:** `ADMIN`, `COORDINATOR`
- **Body (optional):** `{ "itemType": "BLANKET" }`
- **Behavior:** Runs the deterministic greedy allocator (`server/src/algorithms/greedyAllocator.js`) over active `Inventories` and `Requirements` and inserts `Allocations` with `status: "PROPOSED"`. **Does not deduct inventory.**
- **Response (`201`):**
```json
{
  "success": true,
  "data": {
    "allocations": [
      {
        "centreId": "C001",
        "shelterId": "S001",
        "itemType": "BLANKET",
        "quantity": 60,
        "status": "PROPOSED"
      }
    ]
  }
}
```

#### `GET /api/allocations`
- **Access:** `ADMIN`, `COORDINATOR`
- **Query Params:** `?status=PROPOSED` (optional)
- **Response (`200`):** List of allocation records.

#### `POST /api/allocations/:id/approve`
- **Access:** `ADMIN`, `COORDINATOR`
- **Headers:** `Idempotency-Key: <uuid>` (required)
- **Behavior (ACID Transaction):**
  1. Checks `IdempotencyKeys`; replays cached response if key already succeeded.
  2. Transitions `Allocation` from `PROPOSED` -> `RESERVED`.
  3. Atomically decrements `Inventories.availableQuantity` (`$gte: quantity`) and increments `Inventories.reservedQuantity`.
  4. Increments `Requirements.allocatedQuantity`.
  5. Creates a `Deliveries` record with `status: "AVAILABLE"`.
  6. Writes `AuditLogs` (`INVENTORY_RESERVED`).
- **Responses:**
  - `200 OK`: Approved allocation + created delivery.
  - `409 Conflict`: Insufficient available stock or allocation already processed.

#### `POST /api/allocations/:id/release`
- **Access:** `ADMIN`, `COORDINATOR`
- **Body:** `{ "reason": "Manual cancellation before pickup" }`
- **Response (`200`):** Marks allocation `RELEASED` and restores unpicked `reservedQuantity -> availableQuantity`.

---

### 3.5 Volunteer Delivery Lifecycle & Audit

#### `GET /api/deliveries`
- **Access:** Any authenticated user
- **Query Params:** `?status=AVAILABLE&mine=true`
- **Response (`200`):** Matching delivery tasks.

#### `POST /api/deliveries/:id/claim`
- **Access:** `VOLUNTEER`, `ADMIN`
- **Headers:** `Idempotency-Key: <uuid>` (required)
- **Behavior:** Atomically updates `Deliveries` where `{ _id, status: "AVAILABLE" }` -> `{ status: "ASSIGNED", volunteerId, assignedAt }`.
- **Responses:**
  - `200 OK`: Claimed delivery record.
  - `409 Conflict`: Already claimed by another volunteer.

#### `PATCH /api/deliveries/:id/status`
- **Access:** `VOLUNTEER` (assigned volunteer) or `ADMIN`
- **Body:** `{ "status": "PICKED_UP", "proofImageUrl": "https://..." }`
- **Valid State Transitions (Server-Enforced):**
  - `AVAILABLE` -> `ASSIGNED`, `CANCELLED`
  - `ASSIGNED` -> `PICKED_UP`, `CANCELLED`
  - `PICKED_UP` -> `IN_TRANSIT`
  - `IN_TRANSIT` -> `DELIVERED`
- **Inventory & Allocation Side Effects (inside Transaction):**
  - On `PICKED_UP`: `Inventories` shifts `reservedQuantity -> inTransitQuantity`.
  - On `DELIVERED`: `Inventories` shifts `inTransitQuantity -> deliveredQuantity`; `Allocations.status -> FULFILLED`; `Requirements.fulfilledQuantity += quantity`; writes `AuditLogs`.
- **Responses:**
  - `200 OK`: Updated delivery.
  - `400 Bad Request`: Invalid status transition (e.g., jumping `ASSIGNED -> DELIVERED`).

#### `POST /api/deliveries/:id/proof-url`
- **Access:** `VOLUNTEER`, `ADMIN`
- **Body:** `{ "fileName": "proof.jpg", "contentType": "image/jpeg" }`
- **Response (`200`):** Returns an AWS S3 presigned `PUT` URL + final object URL.

#### `GET /api/audit-logs`
- **Access:** `ADMIN`, `COORDINATOR`
- **Query Params:** `?entityType=INVENTORY&limit=50`
- **Response (`200`):** Chronological audit entries sorted by `timestamp` descending.

---

## 4. Concurrency & Consistency Architecture

ReliefLoop prevents overselling and conflicting state transitions using 5 coordinated layers:

1. **Atomic Conditional Inventory Updates (`$gte` Gate):**
   Stock checks and decrements happen in one atomic `Inventory.findOneAndUpdate({ centreId, itemType, availableQuantity: { $gte: qty } }, { $inc: { availableQuantity: -qty, reservedQuantity: qty, version: 1 } })`. Two simultaneous requests for `70` out of `100` blankets are serialized by MongoDB's document lock—one succeeds (leaving `30`), and the second returns `null` (`409 Conflict`).
2. **Atomic Volunteer Claim Lock:**
   `Delivery.findOneAndUpdate({ _id, status: "AVAILABLE" }, { $set: { status: "ASSIGNED", volunteerId } })` ensures only the first volunteer wins a pickup; concurrent claimants receive `409 Conflict`.
3. **Multi-Document ACID Transactions (`session.withTransaction`):**
   Every operation touching multiple collections (`Inventories` + `Allocations` + `Deliveries` + `Requirements` + `AuditLogs`) executes inside a MongoDB Atlas replica-set transaction. If any step fails, the entire batch rolls back, and transient `WriteConflict` errors are automatically retried.
4. **Idempotency Keys (`Idempotency-Key` Header):**
   Protects against double-clicks and mobile retries on `/approve` and `/claim`. Duplicate requests with the same key return the cached response without mutating stock twice.
5. **Reconciliation vs. Pickup Serialization:**
   Requirement reductions (`PATCH /requirements/:id`) and volunteer pickup updates (`PATCH /deliveries/:id/status`) both execute inside transactions filtering on exact current status, guaranteeing a delivery picked up mid-request is never double-released.

### Concurrency Verification Test (`Promise.all`)
Fire two simultaneous requests against a 100-blanket centre (70 + 70) to verify `200 OK` + `409 Conflict` and final `availableQuantity === 30`:

```js
const [r1, r2] = await Promise.all([
  axios.post(approveUrl1, {}, { headers: { 'Idempotency-Key': crypto.randomUUID(), Authorization } }),
  axios.post(approveUrl2, {}, { headers: { 'Idempotency-Key': crypto.randomUUID(), Authorization } })
]);
```
