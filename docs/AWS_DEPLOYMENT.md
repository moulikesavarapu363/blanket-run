# Beginner Step-by-Step AWS Setup & Deployment Guide (`ap-south-1` Mumbai)

This guide walks you through connecting **Blanket Run** to your real AWS account in **Asia Pacific (Mumbai) — `ap-south-1`**.

> **Important:** Nothing is deployed automatically. Follow these steps only when you are ready to create resources in your AWS account.
> All DynamoDB tables use **On-Demand (`PAY_PER_REQUEST`)** and Lambda/API Gateway/Cognito are serverless, keeping costs minimal or within the AWS Free Tier.

---

## Step 1: Install Required CLI Tools (One-Time Setup)

Open **PowerShell** (or Command Prompt) on Windows and install:

1. **AWS CLI v2:**
   ```powershell
   winget install Amazon.AWSCLI
   ```
2. **AWS SAM CLI** (packages and deploys Lambda + API Gateway + DynamoDB + Cognito):
   ```powershell
   winget install Amazon.SAM-CLI
   ```
3. Restart your terminal and verify both tools:
   ```powershell
   aws --version
   sam --version
   ```

---

## Step 2: Configure Your AWS Account Safely (Never Put Keys in Code!)

1. In the **AWS Console** (`ap-south-1` Mumbai), open **IAM** → **Users** → **Create user** (e.g., `blanket-run-deployer`).
2. Attach permissions needed for SAM deployment (or `AdministratorAccess` for a personal hackathon account; restrict after the hackathon).
3. Open the user → **Security credentials** → **Create access key** → choose **Command Line Interface (CLI)**.
4. Back in PowerShell, run:
   ```powershell
   aws configure
   ```
   Enter:
   - **AWS Access Key ID:** *(paste from IAM)*
   - **AWS Secret Access Key:** *(paste from IAM)*
   - **Default region name:** `ap-south-1`
   - **Default output format:** `json`
5. Verify your identity:
   ```powershell
   aws sts get-caller-identity
   ```

*(These credentials are stored locally in `~/.aws/credentials` and are NEVER committed to Git or placed in `frontend/` or `backend/` files.)*

---

## Step 3: Install Backend Dependencies for AWS Lambda

Because AWS Lambda needs `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, and `aws-jwt-verify` packaged inside `backend/node_modules`, run:

```powershell
cd backend
npm.cmd install --omit=dev
cd ..
```

---

## Step 4: Build & Deploy Backend Infrastructure (DynamoDB + Lambda + API Gateway + Cognito)

Your project already includes:
- [infrastructure/template.yaml](../infrastructure/template.yaml) — defines 8 DynamoDB tables, Cognito User Pool, API Gateway, and Lambda (`nodejs24.x`).
- [infrastructure/samconfig.toml.example](../infrastructure/samconfig.toml.example) — safe template with non-secret defaults for **`region = "ap-south-1"`**.

1. **Create your local `samconfig.toml` from the example (ignored by Git):**
   ```powershell
   Copy-Item infrastructure/samconfig.toml.example infrastructure/samconfig.toml
   ```
   *(Update `CorsAllowedOrigin` in `infrastructure/samconfig.toml` to your Amplify URL once deployed.)*

2. **Build the SAM deployment package:**
   ```powershell
   sam build -t infrastructure/template.yaml
   ```
3. **Deploy to `ap-south-1` (Mumbai):**
   ```powershell
   sam deploy --config-file infrastructure/samconfig.toml
   ```
   SAM will show a **changeset preview** of all resources before creating anything and ask `Deploy this changeset? [y/N]`. Type `y` and press Enter.

3. **Save the Stack Outputs** printed at the end:
   - `ApiEndpointUrl` (example: `https://xyz123.execute-api.ap-south-1.amazonaws.com/prod`)
   - `CognitoUserPoolId` (example: `ap-south-1_AbCdEfGhI`)
   - `CognitoClientId` (example: `1a2b3c4d5e6f7g8h9i0j`)

---

## Step 5: Seed Initial Data into Amazon DynamoDB (Optional)

To populate your 8 DynamoDB tables in `ap-south-1` with starter collection points, shelters, and requests:

```powershell
cd backend
$env:AWS_REGION="ap-south-1"
$env:USERS_TABLE="BlanketRun_Users_prod"
$env:COLLECTION_POINTS_TABLE="BlanketRun_CollectionPoints_prod"
$env:SHELTERS_TABLE="BlanketRun_Shelters_prod"
$env:INVENTORY_TABLE="BlanketRun_Inventory_prod"
$env:SHELTER_REQUESTS_TABLE="BlanketRun_ShelterRequests_prod"
$env:VOLUNTEER_CLAIMS_TABLE="BlanketRun_VolunteerClaims_prod"
$env:DELIVERIES_TABLE="BlanketRun_Deliveries_prod"
$env:NOTIFICATIONS_TABLE="BlanketRun_Notifications_prod"
npm.cmd run seed:aws
```

You can verify the items in **AWS Console → DynamoDB → Tables → Explore table items** (make sure the top-right region selector is set to **Mumbai `ap-south-1`**).

---

## Step 6: Test Frontend Against Real AWS Locally (Before Amplify)

Edit `frontend/.env` temporarily to point your local React app to your live AWS API Gateway + Cognito:

```env
VITE_APP_MODE=aws
VITE_API_BASE_URL=https://<your-api-id>.execute-api.ap-south-1.amazonaws.com/prod
VITE_AWS_REGION=ap-south-1
VITE_COGNITO_USER_POOL_ID=<your-CognitoUserPoolId>
VITE_COGNITO_CLIENT_ID=<your-CognitoClientId>
```

Restart the frontend (`npm.cmd run dev` inside `frontend/`), open `http://localhost:5173`, register a new user (you will receive a 6-digit email verification code from Amazon Cognito), confirm your email in the UI, and sign in!

*(To switch back to local mock mode anytime, set `VITE_APP_MODE=mock` and `VITE_API_BASE_URL=http://localhost:4000`.)*

---

## Step 7: Host Frontend on AWS Amplify

1. Push the `blanket-run/` repository to **GitHub** (ensure `.env` and `node_modules/` remain ignored by `.gitignore`).
2. Open **AWS Console (Mumbai `ap-south-1`) → AWS Amplify → Create new app → Host web app**.
3. Connect your GitHub repository and branch. Amplify automatically reads [amplify.yml](../amplify.yml).
4. In **Amplify Console → App settings → Environment variables**, add:
   - `VITE_APP_MODE` = `aws`
   - `VITE_API_BASE_URL` = `<ApiEndpointUrl from Step 4>`
   - `VITE_AWS_REGION` = `ap-south-1`
   - `VITE_COGNITO_USER_POOL_ID` = `<CognitoUserPoolId from Step 4>`
   - `VITE_COGNITO_CLIENT_ID` = `<CognitoClientId from Step 4>`
5. Save and trigger **Redeploy this version**.
6. *(Recommended)* Once Amplify gives you an HTTPS URL (e.g., `https://main.d123abc.amplifyapp.com`), tighten CORS in your SAM deploy:
   ```powershell
   sam deploy --config-file infrastructure/samconfig.toml --parameter-overrides EnvironmentName=prod CorsAllowedOrigin=https://main.d123abc.amplifyapp.com
   ```

---

## Step 8: Clean Up Resources After Hackathon (Avoid Ongoing Charges)

When you are finished demonstrating your project, you can delete the entire backend stack cleanly with one command:

```powershell
sam delete --stack-name blanket-run-prod --region ap-south-1
```
And delete the Amplify app from **AWS Console → AWS Amplify → App settings → General settings**.
