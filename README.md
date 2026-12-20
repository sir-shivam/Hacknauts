# ReliefLoop — Intelligent Winter Relief Distribution Platform (Team Hacknauts)

ReliefLoop coordinates winter relief supplies across **collection centres**, **shelters**, **volunteers**, and **administrators/coordinators**, preventing inventory over-allocation, prioritizing urgent shelter demand, reconciling mid-route requirement drops, and tracking every shipment from donation to shelter confirmation.

---

## Tech Stack (MERN Modular Monolith + AWS)

- **Frontend:** React 18, Vite, Tailwind CSS v4, Axios, Lucide Icons (`client/`) — deployed on **AWS Amplify**
- **Backend:** Node.js, Express.js, Mongoose (`server/`) — deployed on **AWS EC2**
- **Database:** **MongoDB Atlas** (Replica Set for multi-document ACID transactions)
- **Auth & Security:** JWT + bcrypt, role-based access control (`ADMIN`, `COORDINATOR`, `SHELTER`, `VOLUNTEER`), rate-limiting, input sanitization .
- **File Storage:** **Amazon S3** presigned `PUT` URLs for private delivery-proof photos (with a labelled local development fallback when S3 env vars are unset)

---

## Core Architecture & Engineering Highlights

1. **4-Bucket Inventory Invariant:**
   Every centre + item record enforces:
   `totalQuantity === availableQuantity + reservedQuantity + inTransitQuantity + deliveredQuantity`
2. **Deterministic Explainable Allocation (`server/src/algorithms/greedyAllocator.js`):**
   Pure function prioritizing `CRITICAL -> HIGH -> MEDIUM -> LOW`, then `neededByDate`, `createdAt`, and requirement ID. Selects closest eligible centres via Haversine straight-line distance and records a human-readable `reason` and `priorityRank`. Proposals do **not** reserve stock.
3. **Concurrency, Transactions & Idempotency:**
   - Atomic conditional stock reservation (`availableQuantity: { $gte: quantity }`) and atomic volunteer job claiming (`status: 'AVAILABLE'`).
   - Multi-document MongoDB replica-set ACID transactions (`session.withTransaction`).
   - Scoped `Idempotency-Key` protection on approvals, claims, donations, confirmations, and adjustments.
4. **Mid-Route Requirement Reconciliation:**
   Reducing a requirement releases only `PROPOSED` and pre-pickup (`AVAILABLE` / `ASSIGNED`) reservations while protecting `PICKED_UP`, `IN_TRANSIT`, and `DELIVERED` quantities.

---

## Documentation

- [System Architecture](docs/architecture.md)
- [API Reference](docs/api-reference.md)
- [MongoDB Data Model](docs/data-model.md)
- [Technical Reference (Markdown)](docs/api-documentation.md) & [Word Document](docs/ReliefLoop-Technical-Documentation.docx)

---

## Local Setup & Running

### Prerequisites
- Node.js 20+
- A MongoDB **Replica Set** URI (e.g., free **MongoDB Atlas M0** cluster; required for multi-document transactions)

### 1. Server Setup
```bash
cd server
cp .env.example .env
# Edit server/.env and set MONGODB_URI and JWT_SECRET
npm install
npm run seed      # Seeds demo users, centres (C001-C003), shelters (S001-S003), stock & requirements
npm run dev       # Starts Express on http://localhost:5000
```

Verify health: `GET http://localhost:5000/api/health`

### 2. Client Setup
```bash
cd client
cp .env.example .env
# VITE_API_BASE_URL=http://localhost:5000/api
npm install
npm run dev       # Starts React + Vite on http://localhost:5173
```

---

## Environment Variables

See `.env.example`, `server/.env.example`, and `client/.env.example`:

- `NODE_ENV` (`development` | `production`)
- `PORT` (`5000`)
- `CLIENT_URL` (`http://localhost:5173` locally, or your AWS Amplify `https://...` URL in production)
- `MONGODB_URI` (MongoDB Atlas replica-set connection string)
- `JWT_SECRET`, `JWT_EXPIRES_IN` (`1d`)
- `SEED_DEMO_PASSWORD` (used only by `npm run seed`, defaults to `ReliefLoop@2026`)
- `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` *(optional in local dev; prefer EC2 IAM instance role in production)*
- `VITE_API_BASE_URL` (React client API base URL)

---

## Seeded Demo Accounts (Development Only)

All demo accounts created by `npm run seed` use password `ReliefLoop@2026` (or `SEED_DEMO_PASSWORD`):

| Role | Email | Scope |
| :--- | :--- | :--- |
| `ADMIN` | `admin@reliefloop.demo` | Platform-wide |
| `COORDINATOR` | `coord.c001@reliefloop.demo` | Centre `C001` |
| `COORDINATOR` | `coord.c002@reliefloop.demo` | Centre `C002` |
| `SHELTER` | `shelter.s001@reliefloop.demo` | Shelter `S001` |
| `SHELTER` | `shelter.s002@reliefloop.demo` | Shelter `S002` |
| `SHELTER` | `shelter.s003@reliefloop.demo` | Shelter `S003` |
| `VOLUNTEER` | `volunteer1@reliefloop.demo` – `volunteer4@reliefloop.demo` | Field delivery |

---

## Automated Verification (Part K + Concurrency)

No external MongoDB credentials are required to run the automated acceptance suite—it spins up an in-memory MongoDB Replica Set (`MongoMemoryReplSet`) and tests all HTTP endpoints, transactions, concurrency locks, reconciliation, RBAC, and idempotency:

```bash
cd server
npm run test:partk          # Runs Unit + K1-K11 acceptance scenarios
npm run verify:concurrency  # Runs simultaneous 70+70 vs 100 approval race check
```

---

## AWS Deployment Guide (Amplify + EC2 + Atlas + S3)

1. **MongoDB Atlas:** Provision M0 cluster, whitelist EC2 public/elastic IP in Network Access, copy replica-set `MONGODB_URI`.
2. **Amazon S3 (Optional Proof Uploads):** Create a private S3 bucket (keep public access blocked), configure CORS allowing `PUT` from your Amplify origin, and attach an **IAM Instance Role** (`s3:PutObject`, `s3:GetObject`) to your EC2 instance.
3. **AWS EC2 (Express Backend):**
   - Launch Ubuntu EC2 instance; allow inbound `22` (SSH), `80`/`443` (HTTPS reverse proxy via Nginx + Certbot or ALB), keeping port `5000` internal.
   - Set `NODE_ENV=production`, `CLIENT_URL=https://<your-amplify-domain>`, `MONGODB_URI`, `JWT_SECRET`, `AWS_REGION`, `AWS_S3_BUCKET` in `server/.env`.
   - Start with PM2: `pm2 start src/index.js --name reliefloop-api`.
4. **AWS Amplify (React Frontend):**
   - Connect your GitHub repo (`main` branch), set monorepo app root to `client`, build command `npm run build`, output directory `dist`.
   - Add environment variable `VITE_API_BASE_URL=https://<your-api-domain>/api`.

---

## AI Coding Tool Disclosure

Built by Team Hacknauts using an AI coding assistant to implement the consolidated ReliefLoop technical specification (MERN modular monolith, deterministic greedy allocator, MongoDB transactions, and acceptance test suite).
