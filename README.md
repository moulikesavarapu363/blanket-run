# Blanket Run — Smart Winter Donation & Distribution Platform

> **AWS Winter Hacks 2026** · *"Every Blanket Deserves a Destination."*

Blanket Run connects donation collection centres, winter shelters, and volunteer drivers through a centralized, cloud-native platform built on **React.js**, **AWS Amplify**, **Amazon API Gateway**, **AWS Lambda (Node.js 20)**, **Amazon DynamoDB**, and **Amazon Cognito**.

---

## Key Capabilities

1. **Smart Atomic Inventory Management (Zero Overselling)**
   - Uses DynamoDB `TransactWriteCommand` with conditional expressions (`availableBlankets >= :b AND availableJackets >= :j` and `remainingBlankets >= :b AND remainingJackets >= :j`) plus `idempotencyKey` duplicate-claim guards.
   - If two volunteers simultaneously attempt to claim the same remaining stock, exactly one succeeds (`201 Created`) and the other is atomically rejected (`409 Conflict`), while logging a `CLAIM_FAILED` alert and preserving non-negative inventory.
2. **Dynamic Shelter Requirements**
   - Shelters can adjust blanket/jacket requirements at any time (`PATCH /shelter-requests/:requestId`).
   - Recalculates uncommitted allocation (`remaining = max(0, newRequired - committed)`).
   - Never silently cancels active claimed deliveries: if a reduction goes below already-committed quantities, the API returns `409 Conflict` (`requiresConfirmation: true`) listing affected active deliveries and requires explicit confirmation before notifying responsible volunteers.
3. **End-to-End Delivery State Machine**
   - Enforces forward-only lifecycle transitions: `PENDING → CLAIMED → PICKED UP → IN TRANSIT → DELIVERED` with timestamped audit trails.
4. **Role-Based Dashboards**
   - **Admin**, **Donation Centre**, **Shelter**, and **Volunteer** roles with live computed metrics (zero hardcoded dashboard totals).
5. **Separated AWS Mode & Local Dev Mock Mode**
   - `APP_MODE=aws`: Uses Amazon DynamoDB + Amazon Cognito + API Gateway.
   - `APP_MODE=mock`: Runs the exact same Lambda handler (`backend/src/handlers/apiHandler.js`) locally via `backend/src/localServer.js` backed by an atomic transactional JSON store (`backend/src/db/localStore.js`).

---

## Project Structure

```
blanket-run/
├── amplify.yml                        # AWS Amplify frontend CI/CD build spec
├── infrastructure/
│   └── template.yaml                  # AWS SAM template (API Gateway, Lambda, 8 DynamoDB tables, Cognito)
├── docs/
│   ├── DATABASE_SCHEMA.md             # 8 DynamoDB table schemas, keys, GSIs, & conditional expressions
│   ├── API_DOCUMENTATION.md           # Complete REST API contract
│   └── AWS_DEPLOYMENT.md              # Step-by-step AWS SAM + Amplify deployment guide
├── backend/
│   ├── package.json
│   ├── .env.example
│   ├── src/
│   │   ├── config/env.js              # Mode & table configuration
│   │   ├── db/
│   │   │   ├── client.js              # Unified DynamoDB / LocalStore adapter
│   │   │   ├── localStore.js          # Atomic conditional & TransactWrite simulator for local dev
│   │   │   └── seedData.js            # Initial winter relief dataset
│   │   ├── handlers/apiHandler.js     # AWS Lambda API Gateway proxy handler
│   │   ├── services/                  # Business logic (auth, inventory, shelters, deliveries, notifications)
│   │   ├── utils/                     # Auth middleware, validators, CORS JSON responses
│   │   ├── scripts/seedDynamoDB.js    # Seeds AWS DynamoDB tables
│   │   └── localServer.js             # Local HTTP wrapper for the Lambda handler
│   └── tests/inventory.test.js        # Concurrency, idempotency, shelter safeguard & delivery tests
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── .env.example
    ├── index.html
    └── src/
        ├── App.jsx
        ├── styles/global.css          # Linear/Stripe-inspired light blue & navy UI system
        ├── context/                   # AuthContext & ToastContext
        ├── services/                  # apiClient.js & cognitoAuth.js
        ├── components/                # Layout, Icons, Modal, StatCard, StatusBadge, EmptyState
        └── pages/                     # Landing, Auth, Admin, CollectionPoints, Shelters, Volunteer, Deliveries, Notifications
```

---

## Prerequisites

- **Node.js 20+** and **npm**
- *(For AWS deployment)* **AWS CLI** and **AWS SAM CLI**

---

## Local Development Setup (Mock Mode)

### 1. Start the Backend API (`http://localhost:4000`)

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

*(Note: In `mock` mode, `localServer.js` persists data atomically to `backend/data/db.json` and exposes the exact same routes as API Gateway + Lambda.)*

### 2. Run Automated Backend Tests

```bash
cd backend
npm test
```

Tests verify:
- Simultaneous volunteer claim race protection (no overselling or negative stock)
- Duplicate claim prevention via `idempotencyKey`
- Dynamic shelter requirement confirmation safeguard when active deliveries exist
- Forward-only delivery lifecycle transitions

### 3. Start the Frontend (`http://localhost:5173`)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### Demo Accounts (Local Dev Mock Mode)

All seeded accounts share the development password **`BlanketRun@2026`** (and the login screen provides 1-click quick-fill buttons in Mock Mode):

| Role | Email |
| :--- | :--- |
| **Admin** | `admin@blanketrun.org` |
| **Donation Centre** | `centre@blanketrun.org` |
| **Shelter** | `shelter@blanketrun.org` |
| **Volunteer** | `volunteer@blanketrun.org` |

---

## Connecting Real AWS Services

See [docs/AWS_DEPLOYMENT.md](docs/AWS_DEPLOYMENT.md) for complete deployment instructions using `infrastructure/template.yaml`, Amazon Cognito, Amazon DynamoDB, Amazon API Gateway, AWS Lambda, and AWS Amplify.

- **Database Schema:** [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
- **REST API Reference:** [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)
