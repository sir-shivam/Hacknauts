# ReliefLoop — API Reference

Local Base URL: `http://localhost:5000/api`  
Auth Header: `Authorization: Bearer <jwt>` (all endpoints except `/api/health`, `POST /api/auth/register`, `POST /api/auth/login`)

## Response Envelopes

- **Success:** `{ "success": true, "data": { ... }, "message": "...", "pagination": { ... } }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "..." } }`

## Endpoints Summary

### Health & Authentication
- `GET /api/health` — Server and MongoDB connection status
- `POST /api/auth/register` — Public registration (**VOLUNTEER** role only)
- `POST /api/auth/login` — Email/password login returning JWT + safe user profile
- `GET /api/auth/me` — Current authenticated user profile
- `POST /api/users` *(ADMIN)* — Provision `ADMIN`, `COORDINATOR`, `SHELTER`, or `VOLUNTEER`
- `GET /api/users` *(ADMIN)* — Paginated user list
- `GET /api/users/:id` *(ADMIN)* — User details
- `PATCH /api/users/:id/status` *(ADMIN)* — Activate/deactivate user

### Centres & Shelters
- `POST /api/centres` *(ADMIN)*, `GET /api/centres`, `GET /api/centres/:id`, `PATCH /api/centres/:id` *(ADMIN)*, `PATCH /api/centres/:id/status` *(ADMIN)*
- `POST /api/shelters` *(ADMIN)*, `GET /api/shelters`, `GET /api/shelters/:id`, `PATCH /api/shelters/:id` *(ADMIN)*, `PATCH /api/shelters/:id/status` *(ADMIN)*

### Donations & Inventory
- `POST /api/donations` *(ADMIN, scoped COORDINATOR; optional `Idempotency-Key`)* — Creates donation, increments `totalQuantity` + `availableQuantity`, appends `InventoryLedger` + `AuditLog`
- `GET /api/donations` *(ADMIN, scoped COORDINATOR)*, `GET /api/donations/:id`
- `GET /api/inventories` — All four quantity buckets (`available`, `reserved`, `inTransit`, `delivered`)
- `GET /api/inventories/summary` *(ADMIN, scoped COORDINATOR)*
- `POST /api/inventories/adjustments` *(ADMIN; optional `Idempotency-Key`)* — Positive add or negative write-off from `availableQuantity` only
- `GET /api/inventories/ledger` *(ADMIN, scoped COORDINATOR)*

### Requirements & Reconciliation
- `POST /api/requirements` *(ADMIN, SHELTER — shelterId derived from token for SHELTER role)*
- `GET /api/requirements` — Sorted `CRITICAL -> HIGH -> MEDIUM -> LOW`, `neededByDate`, `createdAt`
- `GET /api/requirements/:id`
- `PATCH /api/requirements/:id` *(ADMIN, owning SHELTER)* — Triggers synchronous reconciliation when `requestedQuantity` decreases
- `POST /api/requirements/:id/reconcile` *(ADMIN, COORDINATOR)*
- `POST /api/requirements/:id/cancel` *(ADMIN)* — Safe cancellation before pickup

### Allocations
- `POST /api/allocations/propose` *(ADMIN, COORDINATOR)* — Creates `AllocationBatch` + `PROPOSED` records; does not touch inventory
- `GET /api/allocations`, `GET /api/allocations/:id`, `GET /api/allocation-batches/:id`
- `POST /api/allocations/:id/approve` *(ADMIN, scoped COORDINATOR; **requires `Idempotency-Key`**)* — Atomic reservation + `AVAILABLE` delivery creation
- `POST /api/allocations/:id/reject` *(ADMIN, scoped COORDINATOR)*
- `POST /api/allocations/:id/release` *(ADMIN, scoped COORDINATOR)*

### Deliveries
- `GET /api/deliveries`, `GET /api/deliveries/:id`
- `POST /api/deliveries/:id/claim` *(VOLUNTEER; **requires `Idempotency-Key`**)* — Atomic `AVAILABLE -> ASSIGNED`
- `PATCH /api/deliveries/:id/status` *(Assigned VOLUNTEER, ADMIN)* — Accepts `PICKED_UP` (from `ASSIGNED`) and `IN_TRANSIT` (from `PICKED_UP`)
- `POST /api/deliveries/:id/cancel` *(ADMIN, COORDINATOR, assigned VOLUNTEER before pickup)*
- `POST /api/deliveries/:id/proof-url` *(Assigned VOLUNTEER, ADMIN)* — Presigned S3 PUT URL (or dev-only fallback key)
- `POST /api/deliveries/:id/confirm` *(Owning SHELTER, ADMIN)* — `IN_TRANSIT -> DELIVERED`, marks allocation `FULFILLED`, updates inventory & requirement

### Dashboards & Audit Logs
- `GET /api/dashboard/admin`, `GET /api/dashboard/coordinator`, `GET /api/dashboard/shelter`, `GET /api/dashboard/volunteer`
- `GET /api/audit-logs`, `GET /api/audit-logs/:id` *(ADMIN, scoped COORDINATOR)*
