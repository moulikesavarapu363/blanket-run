# Blanket Run — REST API Documentation

Base URL:
- **Local Mock Mode:** `http://localhost:4000`
- **AWS API Gateway:** `https://<api-id>.execute-api.<region>.amazonaws.com/<stage>`

Protected endpoints require `Authorization: Bearer <JWT>` (Cognito ID token in `aws` mode, signed JWT in `mock` mode).

---

## Public & Auth Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Returns service health and active `mode` (`aws` or `mock`). |
| `GET` | `/stats/public` | Public | Live aggregated totals (`totalBlanketsDonated`, `totalJacketsDonated`, `sheltersSupported`, `successfulDeliveries`). |
| `POST` | `/auth/register` | Public | Register user with `name`, `email`, `password`, `role`. |
| `POST` | `/auth/login` | Public | Authenticate user and receive JWT + profile. |
| `GET` | `/auth/me` | Bearer | Returns current authenticated user profile. |

## Dashboard

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/dashboard/admin` | Any authenticated | Returns live aggregated stats, delivery pipeline counts, recent activities, requests, and collection points. |

## Collection Points & Inventory

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/collection-points` | Any authenticated | List all collection points with available & claimed stock. |
| `POST` | `/collection-points` | `Admin`, `Donation Centre` | Register a new collection centre (and initial inventory transaction). |
| `POST` | `/collection-points/:id/stock` | `Admin`, `Donation Centre` | Atomically add (`mode: "add"`) or set (`mode: "set"`) stock and record an `Inventory` ledger row. |
| `GET` | `/inventory/history` | Any authenticated | Optional `?collectionPointId=` filter; returns inventory transaction history. |

## Shelters & Dynamic Requirements

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/shelters` | Any authenticated | List registered shelters ordered by priority. |
| `POST` | `/shelters` | `Admin`, `Shelter` | Register a shelter (and optional initial `ShelterRequest`). |
| `GET` | `/shelter-requests` | Any authenticated | List all shelter requests with committed and remaining quantities. |
| `POST` | `/shelter-requests` | `Admin`, `Shelter` | Create a new blanket/jacket request. |
| `PATCH` | `/shelter-requests/:requestId` | `Admin`, `Shelter` | Dynamically update requirements. Returns `409` with `details.requiresConfirmation: true` if lower than active committed deliveries unless `confirmActiveImpact: true` is passed. |

## Volunteer Claims & Deliveries

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/volunteer/opportunities` | Any authenticated | Returns collection points and open shelter requests. |
| `GET` | `/claims` | Any authenticated | List volunteer claims (`?mine=true` supported). |
| `POST` | `/claims` | `Admin`, `Volunteer` | Atomically claim `{ collectionPointId, requestId, blankets, jackets }` using `X-Idempotency-Key`. Returns `409` on insufficient stock or concurrent race conflict. |
| `GET` | `/deliveries` | Any authenticated | List deliveries (supports `?mine=true`, `?status=`). |
| `PATCH` | `/deliveries/:deliveryId/status` | `Admin`, `Volunteer`, `Shelter` | Advance status along `PENDING → CLAIMED → PICKED UP → IN TRANSIT → DELIVERED`. |

## Notifications

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/notifications` | Any authenticated | List notifications for the signed-in user and global alerts. |
| `PATCH` | `/notifications/:scope/:id/read` | Any authenticated | Mark a single notification as read. |
| `POST` | `/notifications/read-all` | Any authenticated | Mark all visible notifications as read. |
