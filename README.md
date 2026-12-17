# ReliefLoop (Team Hacknauts)

**Intelligent Winter Relief Distribution Platform** — coordinating donations, collection centres, shelter requirements, urgency-weighted allocation, volunteer pickups, and end-to-end delivery accountability.

## Repository Structure

```text
Hacknauts/
├── client/          # React (Vite) frontend (AWS Amplify)
├── server/          # Express + Mongoose backend (AWS EC2 + MongoDB Atlas + S3)
├── docs/            # Architecture diagram and API contracts
├── README.md
└── .gitignore
```

## Local Setup (Phase 1)

1. **Server**
   ```bash
   cd server
   cp .env.example .env
   # Add your MongoDB Atlas URI to .env
   npm install
   npm run dev
   ```
   Verify health endpoint: `GET http://localhost:5000/api/health`

2. **Client**
   ```bash
   cd client
   cp .env.example .env
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`
