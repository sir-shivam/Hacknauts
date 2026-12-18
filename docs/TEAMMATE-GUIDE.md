# ReliefLoop — Teammate Onboarding & Testing Guide

Welcome! The full MERN application (`client/` + `server/`) is now pushed to GitHub. Follow this guide to get ReliefLoop running on your laptop in ~3 minutes and verify every workflow.

---

## 1. Pull the Latest Code

```powershell
git fetch origin
git checkout main   # or: git checkout dev
git pull
```

---

## 2. Configure Your Local `.env` Files

> **Important:** Never put real passwords or secrets inside `.env.example` or commit `.env` files to GitHub. Only edit `.env` (which is ignored by `.gitignore`).

### Server (`Hacknauts/server/.env`)
```powershell
cd server
Copy-Item .env.example .env
```
Open `server/.env` and fill in:
- `MONGODB_URI=` *(get the `mongodb+srv://.../reliefloop?retryWrites=true&w=majority` link from Surabhi privately via WhatsApp/DM)*
- `JWT_SECRET=` *(generate locally with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) *

### Client (`Hacknauts/client/.env`)
```powershell
cd ..\client
Copy-Item .env.example .env
```
`client/.env` should already contain:
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 3. Install & Run Locally

### Terminal 1 — Backend (`Hacknauts/server`)
```powershell
cd server
npm install
npm run dev
```
- Verify health in browser: `http://localhost:5000/api/health` (`"dbConnected": true`).
- *(Only run `npm run seed` when you want to **reset** the shared MongoDB database back to the demo starting state!)*

### Terminal 2 — Frontend (`Hacknauts/client`)
```powershell
cd client
npm install
npm run dev
```
- Open the app: `http://localhost:5173`

---

## 4. Demo Accounts (Quick-Fill on Login Screen)

All seeded demo accounts use password **`ReliefLoop@2026`**:

| Role | Email | What You Can Test |
| :--- | :--- | :--- |
| **Admin** | `admin@reliefloop.demo` | Full visibility, stock adjustments, centre/shelter/user management, generate & approve allocations |
| **Coordinator (C001)** | `coord.c001@reliefloop.demo` | Register donations for `C001`, generate/approve `C001` allocations, view `C001` audit & ledger |
| **Coordinator (C002)** | `coord.c002@reliefloop.demo` | Register donations for `C002`, manage `C002` allocations |
| **Shelter (S001)** | `shelter.s001@reliefloop.demo` | Submit/reduce requirements for `S001`, confirm incoming `IN_TRANSIT` deliveries |
| **Volunteer 1–4** | `volunteer1@reliefloop.demo` | Claim `AVAILABLE` deliveries, mark `PICKED_UP` → `IN_TRANSIT`, upload proof |

---

## 5. End-to-End Demo & Testing Checklist

Walk through this flow together before recording our demo video:

1. **Donation & Inventory (`Admin` or `Coordinator C001`):**
   - Go to **Donations & Inventory** → record `50 BLANKET` at `C001` → verify `Total` and `Available` jump immediately on the 4-bucket bar.
2. **Urgency Requirement (`Shelter S001`):**
   - Go to **Shelter Requirements** → submit a `CRITICAL` requirement → confirm it sorts above `MEDIUM` / `LOW` requests.
3. **Explainable Allocation & Atomic Reserve (`Admin`):**
   - Go to **Allocations** → click **Generate Allocation Proposals** → verify `Priority #1`, `Distance (km)`, and the human-readable `reason`. Notice inventory is **not** deducted yet.
   - Click **Approve & Reserve** → confirm stock moves from `Available` → `Reserved` and an `AVAILABLE` delivery job appears.
4. **Volunteer Lifecycle & Shelter Confirmation (`Volunteer 1` → `Shelter S001`):**
   - Log in as `Volunteer 1` → **Deliveries** → **Claim Job** → **Mark Picked Up** (`Reserved` → `In Transit`) → **Mark In Transit** → optionally **Upload Proof**.
   - Log in as `Shelter (S001)` → **Deliveries** → **Confirm Receipt** (`In Transit` → `Delivered`, allocation marked `Fulfilled`, requirement updated).
5. **Mid-Route Requirement Reduction (`Shelter S001`):**
   - On **Shelter Requirements**, click **Edit / Reduce** on an allocated requirement → lower `Requested Quantity` → verify unpicked (`AVAILABLE`/`ASSIGNED`) stock returns to `Available`, while `PICKED_UP`/`IN_TRANSIT` deliveries stay protected.
6. **Audit & Ledger (`Admin`):**
   - Open **Audit & Ledger** to verify every donation, reservation, claim, status jump, and reconciliation delta is recorded.

---

## 6. Automated Concurrency & Acceptance Verification

Anyone on the team can run the full Part K & concurrency test suite locally (uses an in-memory MongoDB replica set—won't touch our shared Atlas DB):

```powershell
cd server
npm run test:partk
npm run verify:concurrency
```

---

## 7. Team Git Rules

- Pull `dev` / `main` before starting new changes.
- Work on your feature branch (`feat/...`) and open a PR into `dev` when ready.
- **Never** commit `.env`, `node_modules/`, or `dist/`.
