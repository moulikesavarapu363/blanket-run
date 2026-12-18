/**
 * Environment configuration for Blanket Run backend.
 * Supports two clearly separated modes:
 *  - 'aws': Uses Amazon DynamoDB and Amazon Cognito
 *  - 'mock': Uses local atomic JSON store and local HMAC JWT auth for development
 */
export const env = {
  appMode: process.env.APP_MODE || (process.env.AWS_LAMBDA_FUNCTION_NAME ? 'aws' : 'mock'),
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  awsRegion: process.env.AWS_REGION || 'ap-south-1',
  jwtSecret: process.env.JWT_SECRET || 'blanket-run-local-dev-secret-2026',
  cognitoUserPoolId: process.env.COGNITO_USER_POOL_ID || '',
  cognitoClientId: process.env.COGNITO_CLIENT_ID || '',
  tables: {
    users: process.env.USERS_TABLE || 'BlanketRun_Users_prod',
    collectionPoints: process.env.COLLECTION_POINTS_TABLE || 'BlanketRun_CollectionPoints_prod',
    shelters: process.env.SHELTERS_TABLE || 'BlanketRun_Shelters_prod',
    inventory: process.env.INVENTORY_TABLE || 'BlanketRun_Inventory_prod',
    shelterRequests: process.env.SHELTER_REQUESTS_TABLE || 'BlanketRun_ShelterRequests_prod',
    volunteerClaims: process.env.VOLUNTEER_CLAIMS_TABLE || 'BlanketRun_VolunteerClaims_prod',
    deliveries: process.env.DELIVERIES_TABLE || 'BlanketRun_Deliveries_prod',
    notifications: process.env.NOTIFICATIONS_TABLE || 'BlanketRun_Notifications_prod'
  }
};
