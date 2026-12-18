import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/apiClient.js';
import {
  APP_MODE,
  cognitoConfirmSignUp,
  cognitoResendCode,
  cognitoSignIn,
  cognitoSignOut,
  cognitoSignUp,
  isCognitoConfigured
} from '../services/cognitoAuth.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backendMode, setBackendMode] = useState(APP_MODE);

  const loadSession = useCallback(async () => {
    try {
      const health = await api.health().catch(() => null);
      if (health?.mode) setBackendMode(health.mode);

      const token = getStoredToken();
      if (!token) {
        setUser(null);
        return;
      }
      const res = await api.me();
      setUser(res.user);
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async ({ email, password }) => {
    if (isCognitoConfigured()) {
      const cognitoRes = await cognitoSignIn(email, password);
      setStoredToken(cognitoRes.token);
      const profile = await api.me();
      setUser(profile.user);
      return profile.user;
    }

    const res = await api.login({ email, password });
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload) => {
    if (isCognitoConfigured()) {
      await cognitoSignUp(payload);
      // After Cognito registration, user may need email verification depending on User Pool settings
      return { requiresVerification: true };
    }

    const res = await api.register(payload);
    setStoredToken(res.token);
    setUser(res.user);
    return { user: res.user, requiresVerification: false };
  };

  const confirmSignUp = async (email, code) => cognitoConfirmSignUp(email, code);
  const resendCode = async (email) => cognitoResendCode(email);

  const logout = () => {
    cognitoSignOut();
    setStoredToken('');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        backendMode,
        isCognito: isCognitoConfigured(),
        login,
        register,
        confirmSignUp,
        resendCode,
        logout,
        refreshUser: loadSession
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
