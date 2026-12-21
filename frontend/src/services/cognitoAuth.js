const USER_POOL_ID = import.meta.env.VITE_COGNITO_USER_POOL_ID || '';
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID || '';
export const APP_MODE = import.meta.env.VITE_APP_MODE || 'mock';

export function isCognitoConfigured() {
  return APP_MODE === 'aws' && Boolean(USER_POOL_ID && CLIENT_ID);
}

async function getPool() {
  const { CognitoUserPool } = await import('amazon-cognito-identity-js');
  return new CognitoUserPool({
    UserPoolId: USER_POOL_ID,
    ClientId: CLIENT_ID
  });
}

export async function cognitoSignIn(email, password) {
  const { CognitoUser, AuthenticationDetails } = await import('amazon-cognito-identity-js');
  const userPool = await getPool();
  return new Promise((resolve, reject) => {
    const cognitoUser = new CognitoUser({ Username: email, Pool: userPool });
    const authDetails = new AuthenticationDetails({ Username: email, Password: password });

    cognitoUser.authenticateUser(authDetails, {
      onSuccess: (session) => {
        const idToken = session.getIdToken();
        const payload = idToken.decodePayload();
        resolve({
          token: idToken.getJwtToken(),
          user: {
            userId: payload.sub,
            email: payload.email,
            name: payload.name || payload.email,
            role: payload['custom:role'] || 'Volunteer'
          }
        });
      },
      onFailure: (err) => reject(new Error(err.message || 'Cognito authentication failed'))
    });
  });
}

export async function cognitoSignUp({ name, email, password }) {
  const { CognitoUserAttribute } = await import('amazon-cognito-identity-js');
  const userPool = await getPool();
  return new Promise((resolve, reject) => {
    // Public Cognito signups never self-assign custom:role; backend defaults new users to Volunteer
    const attributes = [
      new CognitoUserAttribute({ Name: 'email', Value: email }),
      new CognitoUserAttribute({ Name: 'name', Value: name })
    ];

    userPool.signUp(email, password, attributes, null, (err, result) => {
      if (err) {
        reject(new Error(err.message || 'Cognito registration failed'));
        return;
      }
      resolve(result);
    });
  });
}

export async function cognitoConfirmSignUp(email, code) {
  const { CognitoUser } = await import('amazon-cognito-identity-js');
  const userPool = await getPool();
  return new Promise((resolve, reject) => {
    const cognitoUser = new CognitoUser({ Username: email, Pool: userPool });
    cognitoUser.confirmRegistration(code.trim(), true, (err, result) => {
      if (err) {
        reject(new Error(err.message || 'Verification failed'));
        return;
      }
      resolve(result);
    });
  });
}

export async function cognitoResendCode(email) {
  const { CognitoUser } = await import('amazon-cognito-identity-js');
  const userPool = await getPool();
  return new Promise((resolve, reject) => {
    const cognitoUser = new CognitoUser({ Username: email, Pool: userPool });
    cognitoUser.resendConfirmationCode((err, result) => {
      if (err) {
        reject(new Error(err.message || 'Could not resend verification code'));
        return;
      }
      resolve(result);
    });
  });
}

export async function cognitoSignOut() {
  if (!isCognitoConfigured()) return;
  const userPool = await getPool();
  const currentUser = userPool.getCurrentUser();
  if (currentUser) currentUser.signOut();
}
