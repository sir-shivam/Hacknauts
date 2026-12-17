# Hacknauts

```text
ReliefLoop/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── context/
│   │   └── utils/
│   │
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── middleware/
│   │   ├── algorithms/
│   │   └── utils/
│   │
│   └── package.json
│
├── docs/
│   ├── architecture.png
│   └── api-documentation.md
│
├── README.md
└── .gitignore
```

---

## 1. The problem statement

### ReliefLoop — Intelligent Winter Relief Distribution Platform

#### Background

During winter, NGOs, charitable organisations and volunteer groups collect blankets, jackets and other essential supplies to distribute among homeless individuals, underprivileged communities and shelters.

However, coordinating these relief operations involves multiple independent entities:

- Donors contribute supplies at different collection centres.
- NGOs and shelters submit requirements.
- Volunteers collect and transport donations.
- Coordinators manage inventory and distribution.

These activities are often managed through spreadsheets, WhatsApp groups, phone calls and manual records.

This creates several operational problems.

#### The actual problems

##### Problem 1: Fragmented inventory visibility

Donations are collected at multiple locations, but coordinators may not have a consolidated view of available inventory.

A shelter might be requesting 100 blankets while a nearby collection centre has 150 blankets sitting unused.

The people coordinating distribution might not know about this surplus.

##### Problem 2: Inefficient resource allocation

Shelters have different requirements and urgency levels.

A shelter accommodating 100 people during severe winter conditions should potentially receive priority over a shelter with sufficient existing supplies.

However, manual allocation often happens on a first-come, first-served basis.

There is no systematic way to match available resources with actual requirements.

##### Problem 3: Inventory conflicts and over-allocation

Suppose a collection centre has 100 blankets.

Two volunteers independently claim 60 blankets each.

Without proper inventory controls, the system might accept both claims.

Now 120 blankets have been promised despite only 100 being available.

##### Problem 4: Last-minute changes

Suppose a shelter initially requests 100 blankets but later reduces its requirement to 60.

Meanwhile, volunteers have already claimed supplies for the original requirement.

The organisation must reconcile these changes without disrupting deliveries already underway.

##### Problem 5: Lack of delivery accountability

Donation registration doesn't guarantee successful delivery.

Coordinators need to know:

- Who claimed the supplies?
- Were they picked up?
- Are they currently in transit?
- Were they actually delivered?
- How many items remain undelivered?

Without a proper tracking mechanism, donations can get lost between collection and distribution.

#### The final problem statement

This is how I would formally present it in your hackathon submission:

> ReliefLoop aims to address the lack of coordination, visibility and accountability in winter relief distribution networks.
>
> Existing donation management approaches often operate through fragmented inventory records and manual coordination between donors, collection centres, NGOs, shelters and volunteers.
>
> This results in inefficient resource allocation, inventory conflicts, delayed deliveries and limited visibility into the actual distribution of donated supplies.
>
> ReliefLoop proposes a centralised, intelligent resource allocation and delivery coordination platform that connects donation collection points with shelters based on their requirements and urgency.
>
> The platform maintains consistent inventory records, facilitates intelligent resource allocation, coordinates volunteer pickups, handles changing requirements and provides end-to-end delivery tracking.

That's the problem we are solving.

---

## 3. Phase-by-phase execution plan

I would divide the remaining time into six phases.

### PHASE 1 – Architecture and Project Setup

**December 17 – Tonight**  
**Duration:** 2–3 hours.

#### Goal

All three members should agree on exactly what they are building.

#### Tasks

##### Task 1: Finalise application requirements

Lock these seven features:

1. Donation registration.
2. Inventory management.
3. Shelter requirement management.
4. Intelligent allocation.
5. Volunteer assignment.
6. Delivery tracking.
7. Audit history.

Don't introduce additional major features.

##### Task 2: Design the database

Agree on these MongoDB collections:

| Collection | Purpose |
| --- | --- |
| `Users` | User accounts and roles |
| `CollectionCentres` | Collection centre details |
| `Shelters` | Shelter information |
| `Inventories` | Available stock |
| `Requirements` | Shelter requirements |
| `Allocations` | Resource allocation records |
| `Deliveries` | Volunteer assignments and delivery status |
| `AuditLogs` | Historical inventory operations |

##### Task 3: Agree on status values

This is particularly important because all three members will work on interconnected features.

**Allocation statuses:**

- `PROPOSED`
- `RESERVED`
- `RELEASED`
- `FULFILLED`

**Delivery statuses:**

- `AVAILABLE`
- `ASSIGNED`
- `PICKED_UP`
- `IN_TRANSIT`
- `DELIVERED`
- `CANCELLED`

##### Task 4: Create the GitHub repository

Agree on:

- Folder structure.
- Branching strategy.
- API conventions.
- Database naming conventions.
- Environment variables.

#### Checkpoint 1

By tonight, you must have:

- GitHub repository.
- React application running.
- Express server running.
- MongoDB Atlas connected.
- Database schema agreed upon.
- API contracts documented.
- Individual responsibilities assigned.

**Definition of done:** All three members can run the project locally.

---

### PHASE 2 – Build the Core Application

**December 18 – Morning**  
**Duration:** 5–6 hours.

This is where parallel development begins.

| Member | Goal |
| --- | --- |
| Member 1 | Build donation, inventory and requirement APIs |
| Member 2 | Develop allocation algorithm independently |
| Member 3 | Build login, admin dashboard and inventory UI |

#### Member 1's target

An administrator or collection centre should be able to register donations.

Example:

```json
{
  "centreId": "C001",
  "itemType": "BLANKET",
  "quantity": 100
}
```

The system should update the inventory.

#### Member 2's target

Implement the first version of the allocation algorithm.

Input:

```json
{
  "centres": [],
  "shelters": []
}
```

Output:

```json
{
  "allocations": [
    {
      "centreId": "C001",
      "shelterId": "S001",
      "itemType": "BLANKET",
      "quantity": 60
    }
  ]
}
```

Start with greedy allocation.

Prioritise urgent shelters and allocate from eligible collection centres while respecting available quantities.

Keep the algorithm deterministic so that the same input produces predictable results.

#### Member 3's target

Build:

- Login page.
- Admin dashboard.
- Inventory page.
- Donation registration form.
- Shelter requirement form.

Use mock data initially.

#### Checkpoint 2 – December 18 afternoon

You should be able to:

1. Register a donation.
2. View updated inventory.
3. Register a shelter requirement.
4. Display available shelter requirements.
5. Generate a sample allocation recommendation.

At this point, the first usable version should exist.

---

### PHASE 3 – Implement the Core Engineering Challenges

**December 18 – Evening**

This is the most technically important phase.

#### Goal 1: Integrate the allocation engine

Member 2 connects the allocation algorithm with Member 1's backend.

Demonstrate:

| Centre | Blankets |
| --- | --- |
| A | 150 |
| B | 100 |
| C | 50 |

| Shelter | Requirement | Urgency |
| --- | --- | --- |
| A | 100 | Critical |
| B | 120 | High |
| C | 80 | Medium |

The algorithm generates a recommendation based on urgency and availability.

The administrator can review and approve it.

#### Goal 2: Inventory concurrency

This should be a major technical achievement.

**Scenario:**  
Centre A inventory = `100`

- Volunteer A requests `70`.
- Volunteer B requests `70`.

**Expected:**

- Volunteer A: `SUCCESS`
- Volunteer B: `FAILURE`

Remaining inventory = `30`

Use MongoDB atomic conditional updates.

For example:

```javascript
const result = await Inventory.findOneAndUpdate(
  {
    centreId,
    itemType,
    availableQuantity: { $gte: requestedQuantity }
  },
  {
    $inc: {
      availableQuantity: -requestedQuantity,
      reservedQuantity: requestedQuantity
    }
  },
  { new: true }
);
```

This protects the individual inventory record from overselling.

For operations involving multiple documents, use MongoDB transactions through an Atlas replica-set deployment.

Also implement idempotency so repeated requests cannot create duplicate reservations.

#### Goal 3: Separate recommendation from reservation

This is an important architectural decision.

Generating an allocation should **NOT** automatically reduce inventory.

The workflow should be:

```text
Generate recommendations
          |
          v
       PROPOSED
          |
          v
    Admin approval
          |
          v
       RESERVED
          |
          v
   Volunteer assigned
          |
          v
       DELIVERY
```

Only approved allocations reserve inventory.

#### Checkpoint 3 – December 18 night

You must have:

- Allocation engine integrated.
- Allocation recommendations visible.
- Admin approval working.
- Inventory reservations working.
- Concurrent over-allocation prevented.

This is your first major differentiator.

---

### PHASE 4 – Complete the Business Workflows

**December 19 – Morning and Afternoon**

Now concentrate on the remaining features.

#### Task 1: Requirement reconciliation

**Scenario:**

- Shelter A originally requested 100 blankets.
- Allocation approved: 100.
- Updated requirement: 60.

The application should identify 40 excess blankets.

However, distinguish between:

- **Unclaimed allocations:** release them.
- **Reserved but not collected:** cancellation may be possible.
- **Picked-up supplies:** don't automatically release them.
- **Delivered supplies:** preserve historical records.

#### Task 2: Delivery lifecycle

Volunteers should be able to claim delivery assignments.

Implement the state machine:

```text
AVAILABLE
    |
    v
ASSIGNED
    |
    v
PICKED_UP
    |
    v
IN_TRANSIT
    |
    v
DELIVERED
```

Enforce valid transitions on the server.

#### Task 3: Audit history

Record important operations.

Example:

```json
{
  "eventType": "INVENTORY_RESERVED",
  "entityType": "INVENTORY",
  "quantity": 60,
  "actorId": "USER_001",
  "timestamp": "2026-12-19T10:30:00Z"
}
```

#### Task 4: Notifications and images

Only after core workflows work:

- Upload delivery proof to S3.
- Send assignment notifications.
- Notify shelters about completed deliveries.

These are optional enhancements.

#### Checkpoint 4 – December 19 evening

The complete workflow must work:

`Donation → Inventory → Requirement → Allocation → Reservation → Volunteer Assignment → Delivery → Audit History`

This is your most important product milestone.

---

### PHASE 5 – Testing, Deployment and Integration

**December 20 – Morning**

Do not spend this phase building more features.

Concentrate on reliability.

#### Important test cases

| Test | Expected outcome |
| --- | --- |
| Donation registration | Inventory increases |
| Allocation exceeds stock | Approval rejected |
| Two simultaneous claims | No overselling |
| Duplicate claim request | No duplicate reservation |
| Shelter reduces demand | Eligible surplus released |
| Invalid delivery status | Request rejected |
| Volunteer accesses admin API | Access denied |
| Delivery completed | Correct status and audit entry |

#### AWS deployment

I suggest:

```text
React Frontend
      |
 AWS Amplify
      |
      v
Express Backend
      |
    AWS EC2
      |
      v
 MongoDB Atlas

 AWS S3
    |
    v
Delivery Proof Images
```

Make sure the React frontend communicates with the deployed EC2 backend, not localhost.

Set up HTTPS, environment variables and appropriate security-group rules.

#### Checkpoint 5

By December 20 afternoon:

- Application deployed.
- Frontend/backend integrated.
- Core workflows functioning.
- No critical bugs.
- AWS usage visible and demonstrable.

---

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

