# Blanket Run — AWS Cloud Architecture (`ap-south-1` Mumbai)

This document explains how all five AWS services connect together and how Blanket Run transitions cleanly from Local Mock Mode to real AWS without changing your React UI.

```mermaid
flowchart LR
    User["User Browser (Admin / Hub / Shelter / Volunteer)"] --> Amplify["AWS Amplify Hosting (React.js + Vite)"]
    User -->|"Sign Up / Verify / Sign In"| Cognito["Amazon Cognito User Pool (ap-south-1)"]
    Cognito -->|"ID Token (JWT + custom:role)"| User
    Amplify -->|"HTTPS REST + Bearer JWT + X-Idempotency-Key"| APIGW["Amazon API Gateway (REST API + Cognito Authorizer)"]
    APIGW -->|"Proxy Event + Authorizer Claims"| Lambda["AWS Lambda (Node.js 20 · apiHandler.js)"]
    Lambda -->|"TransactWriteCommand / Query / Scan"| DDB["Amazon DynamoDB (8 Tables · PAY_PER_REQUEST)"]
```

---

## How Each AWS Service Is Used

| AWS Service | Resource Name (`prod` in `ap-south-1`) | Purpose in Blanket Run |
| :--- | :--- | :--- |
| **AWS Amplify** | `blanket-run` app (`amplify.yml`) | Builds `frontend/` (`npm ci && npm run build`) and hosts the static React app over HTTPS CDN. |
| **Amazon Cognito** | `blanket-run-users-prod` | Manages user accounts, email verification, password policy, and `custom:role` (`Admin`, `Donation Centre`, `Shelter`, `Volunteer`). Issues JWT tokens. |
| **Amazon API Gateway** | `BlanketRunApi-prod` | Exposes REST endpoints (`/stats/public`, `/health`, `/collection-points`, `/shelters`, `/claims`, `/deliveries`, `/notifications`) with CORS and `CognitoAuthorizer` JWT validation. |
| **AWS Lambda** | `BlanketRun-ApiHandler-prod` | Runs `backend/src/handlers/apiHandler.js` on Node.js 20.x with least-privilege DynamoDB CRUD IAM policies (`DynamoDBCrudPolicy`). |
| **Amazon DynamoDB** | 8 `BlanketRun_*_prod` tables | Stores users, hubs, shelters, inventory transactions, requests, claims, deliveries, and notifications with conditional & atomic transactions. |

---

## Mock Mode vs. Real AWS Mode

| Layer | Local Mock Mode (`mock`) | Real AWS Mode (`aws`) |
| :--- | :--- | :--- |
| **Frontend (`frontend/.env`)** | `VITE_APP_MODE=mock`, `VITE_API_BASE_URL=http://localhost:4000` | `VITE_APP_MODE=aws`, `VITE_API_BASE_URL=<API Gateway URL>` |
| **Authentication** | Local HMAC JWT (`authService.js`) | Amazon Cognito (`cognitoAuth.js` + `CognitoAuthorizer`) |
| **Backend Compute** | `backend/src/localServer.js` | AWS Lambda (`src/handlers/apiHandler.handler`) |
| **Database** | `backend/src/db/localStore.js` (`data/db.json`) | Amazon DynamoDB (`@aws-sdk/lib-dynamodb`) |

---

## Security & Cost Protection

1. **Zero AWS Secret Keys in Frontend:** The frontend only receives public IDs (`VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, `VITE_API_BASE_URL`). Lambda accesses DynamoDB through its **IAM Execution Role**, never hardcoded keys.
2. **Pay-Per-Request Billing:** All 8 DynamoDB tables use `PAY_PER_REQUEST` (On-Demand) and Lambda/API Gateway/Cognito are serverless, so idle cost is \$0 outside Free Tier thresholds.
3. **CORS Safety:** `template.yaml` configures `GatewayResponseDefault4XX` and `GatewayResponseDefault5XX` so expired-token `401` errors return clean CORS headers to the browser.
