# Blanket Run — Amazon DynamoDB Database Schema

All 8 tables are provisioned in `infrastructure/template.yaml` with `PAY_PER_REQUEST` billing.

## 1. `Users` (`BlanketRun_Users_<env>`)
- **Partition Key (PK):** `userId` (String)
- **GSIs:**
  - `EmailIndex` (PK: `email`)
  - `RoleIndex` (PK: `role`)
- **Attributes:** `userId`, `email`, `name`, `role` (`Admin | Donation Centre | Shelter | Volunteer`), `organization`, `phone`, `collectionPointId` (assigned hub for `Donation Centre`), `shelterId` (assigned shelter for `Shelter`), `status` (`ACTIVE | DISABLED`), `createdAt`

## 2. `CollectionPoints` (`BlanketRun_CollectionPoints_<env>`)
- **Partition Key (PK):** `collectionPointId` (String, e.g., `CP-101`)
- **GSI:** `LocationIndex` (PK: `location`)
- **Attributes:** `collectionPointId`, `name`, `address`, `location`, `availableBlankets`, `availableJackets`, `claimedBlankets`, `claimedJackets`, `totalDonatedBlankets`, `totalDonatedJackets`, `contactName`, `contactPhone`, `contactEmail`, `createdAt`, `updatedAt`

## 3. `Shelters` (`BlanketRun_Shelters_<env>`)
- **Partition Key (PK):** `shelterId` (String, e.g., `SH-201`)
- **GSI:** `PriorityIndex` (PK: `priority`)
- **Attributes:** `shelterId`, `shelterName`, `location`, `address`, `requiredBlankets`, `requiredJackets`, `priority` (`CRITICAL | HIGH | MEDIUM | LOW`), `contactName`, `contactPhone`, `contactEmail`, `status`, `createdAt`, `updatedAt`

## 4. `Inventory` (`BlanketRun_Inventory_<env>`)
Immutable transaction ledger for stock additions, adjustments, claims, and completed deliveries.
- **Partition Key (PK):** `collectionPointId` (String)
- **Sort Key (SK):** `transactionId` (String, e.g., `TXN-...`)
- **GSI:** `CreatedAtIndex` (PK: `collectionPointId`, SK: `createdAt`)
- **Attributes:** `collectionPointId`, `transactionId`, `type` (`STOCK_ADDED | STOCK_ADJUSTED | CLAIM_COMMITTED | DELIVERY_COMPLETED`), `blanketsDelta`, `jacketsDelta`, `availableBlanketsAfter`, `availableJacketsAfter`, `actorId`, `actorName`, `referenceId`, `note`, `createdAt`

## 5. `ShelterRequests` (`BlanketRun_ShelterRequests_<env>`)
- **Partition Key (PK):** `requestId` (String, e.g., `REQ-301`)
- **GSIs:**
  - `ShelterIndex` (PK: `shelterId`)
  - `StatusIndex` (PK: `status`)
- **Attributes:** `requestId`, `shelterId`, `shelterName`, `location`, `requiredBlankets`, `requiredJackets`, `committedBlankets`, `committedJackets`, `remainingBlankets`, `remainingJackets`, `priority`, `status` (`OPEN | PARTIALLY_CLAIMED | FULFILLED`), `notes`, `createdAt`, `updatedAt`

## 6. `VolunteerClaims` (`BlanketRun_VolunteerClaims_<env>`)
- **Partition Key (PK):** `claimId` (String)
- **GSIs:**
  - `VolunteerIndex` (PK: `volunteerId`)
  - `CollectionPointClaimIndex` (PK: `collectionPointId`)
  - `IdempotencyIndex` (PK: `idempotencyKey`)
- **Attributes:** `claimId`, `idempotencyKey`, `collectionPointId`, `requestId`, `shelterId`, `volunteerId`, `volunteerName`, `blankets`, `jackets`, `status` (`ACTIVE | COMPLETED`), `deliveryId`, `createdAt`

## 7. `Deliveries` (`BlanketRun_Deliveries_<env>`)
- **Partition Key (PK):** `deliveryId` (String)
- **GSIs:**
  - `VolunteerDeliveryIndex` (PK: `volunteerId`)
  - `ShelterDeliveryIndex` (PK: `shelterId`)
  - `DeliveryStatusIndex` (PK: `status`)
- **Attributes:** `deliveryId`, `claimId`, `requestId`, `collectionPointId`, `collectionPointName`, `shelterId`, `shelterName`, `volunteerId`, `volunteerName`, `blankets`, `jackets`, `status` (`PENDING | CLAIMED | PICKED UP | IN TRANSIT | DELIVERED`), `statusHistory` (List of `{ status, timestamp, note }`), `createdAt`, `updatedAt`

## 8. `Notifications` (`BlanketRun_Notifications_<env>`)
- **Partition Key (PK):** `recipientScope` (String — `'ALL'`, `userId`, or `'ROLE:<Role>'`)
- **Sort Key (SK):** `notificationId` (String)
- **Attributes:** `recipientScope`, `notificationId`, `type`, `severity`, `title`, `message`, `relatedId`, `read`, `createdAt`

---

## Atomic Conditional Write Design (`POST /claims`)

Every volunteer claim runs inside a single DynamoDB `TransactWriteCommand`:
1. **`CollectionPoints` Update** with `ConditionExpression: availableBlankets >= :b AND availableJackets >= :j`
2. **`ShelterRequests` Update** with `ConditionExpression: attribute_exists(requestId) AND remainingBlankets >= :b AND remainingJackets >= :j`
3. **`VolunteerClaims` Put** with `ConditionExpression: attribute_not_exists(claimId)`
4. **`Deliveries` Put** with `ConditionExpression: attribute_not_exists(deliveryId)`
5. **`Inventory` Put** (audit ledger entry)
6. **`Notifications` Put** (`CLAIM_SUCCESS` alert)

If any condition fails, DynamoDB rolls back the entire transaction (`TransactionCanceledException`), guaranteeing zero negative stock and zero duplicate claims.
