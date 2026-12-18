import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BlanketRunLogo } from '../components/Icons.jsx';

const ROLES = ['Admin', 'Donation Centre', 'Shelter', 'Volunteer'];

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@blanketrun.org' },
  { label: 'Donation Centre', email: 'centre@blanketrun.org' },
  { label: 'Shelter', email: 'shelter@blanketrun.org' },
  { label: 'Volunteer', email: 'volunteer@blanketrun.org' }
];

export function AuthPage({ initialMode = 'login', onNavigate }) {
  const { login, register, confirmSignUp, resendCode, isCognito, backendMode } = useAuth();
  const { addToast } = useToast();

  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [role, setRole] = useState('Volunteer');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const routeForRole = (userRole) => {
    if (userRole === 'Volunteer') return 'volunteer';
    if (userRole === 'Donation Centre') return 'collection-points';
    if (userRole === 'Shelter') return 'shelters';
    return 'admin';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'confirm') {
      if (!email.trim() || !verificationCode.trim()) {
        setError('Email and verification code are required.');
        return;
      }
      setLoading(true);
      try {
        await confirmSignUp(email.trim(), verificationCode.trim());
        addToast('Email verified! You can now sign in.', 'success');
        setMode('login');
        setVerificationCode('');
      } catch (err) {
        setError(err.message || 'Verification failed.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setError('Full name is required to create an account.');
      return;
    }
    if (isCognito && mode === 'register') {
      if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
        setError('Cognito passwords require at least 8 characters with uppercase, lowercase, and a number.');
        return;
      }
    } else if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login({ email: email.trim(), password });
        addToast(`Welcome back, ${loggedUser.name}!`, 'success');
        onNavigate(routeForRole(loggedUser.role));
      } else {
        const res = await register({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          organization: organization.trim(),
          phone: phone.trim()
        });
        if (res.requiresVerification) {
          addToast('Verification code sent to your email via Amazon Cognito.', 'success');
          setMode('confirm');
        } else {
          addToast(`Account registered as ${res.user.role}.`, 'success');
          onNavigate(routeForRole(res.user.role));
        }
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError('');
    try {
      await resendCode(email.trim());
      addToast('A new verification code was sent to your email.', 'info');
    } catch (err) {
      setError(err.message || 'Could not resend verification code.');
    }
  };

  const fillDemo = (demoEmail) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('BlanketRun@2026');
    setError('');
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '28px 16px',
        background: 'linear-gradient(180deg, #EFF6FF 0%, #F8FAFC 55%)'
      }}
    >
      <div style={{ width: '100%', maxWidth: 460 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18
          }}
        >
          <div
            style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
            onClick={() => onNavigate('landing')}
          >
            <BlanketRunLogo size={32} />
            <span style={{ fontWeight: 700, fontSize: 18, color: 'var(--bg-navy)' }}>
              Blanket Run
            </span>
          </div>
          <span className={`badge ${isCognito ? 'badge-success' : 'badge-blue'}`}>
            {isCognito ? 'Amazon Cognito' : `Auth: ${backendMode.toUpperCase()} Mode`}
          </span>
        </div>

        <div className="card" style={{ boxShadow: 'var(--shadow-md)' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title" style={{ fontSize: 18 }}>
                {mode === 'login'
                  ? 'Sign in to Blanket Run'
                  : mode === 'confirm'
                  ? 'Verify your email'
                  : 'Create your Blanket Run account'}
              </h2>
              <p className="card-subtitle">
                {mode === 'login'
                  ? 'Access your role-based winter distribution workspace'
                  : mode === 'confirm'
                  ? 'Enter the 6-digit confirmation code sent by Amazon Cognito'
                  : 'Select your role to coordinate donations, shelters, or deliveries'}
              </p>
            </div>
          </div>

          <div className="card-body">
            {error && (
              <div className="alert alert-danger" style={{ marginBottom: 16 }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {mode === 'register' && (
                <>
                  <div className="form-field">
                    <label className="form-label" htmlFor="auth-name">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      className="form-input"
                      type="text"
                      placeholder="e.g. Jordan Rivera"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-field">
                    <label className="form-label" htmlFor="auth-role">
                      Platform Role
                    </label>
                    <select
                      id="auth-role"
                      className="form-select"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-grid">
                    <div className="form-field">
                      <label className="form-label" htmlFor="auth-org">
                        Organization (Optional)
                      </label>
                      <input
                        id="auth-org"
                        className="form-input"
                        type="text"
                        placeholder="Hub or Shelter name"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="auth-phone">
                        Phone (Optional)
                      </label>
                      <input
                        id="auth-phone"
                        className="form-input"
                        type="tel"
                        placeholder="+1 (206) 555-0100"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="auth-email">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  className="form-input"
                  type="email"
                  placeholder="you@organization.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {mode === 'confirm' ? (
                <div className="form-field">
                  <label className="form-label" htmlFor="auth-code">
                    Cognito Verification Code
                  </label>
                  <input
                    id="auth-code"
                    className="form-input mono"
                    type="text"
                    placeholder="123456"
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ alignSelf: 'flex-start', padding: '2px 0', color: 'var(--primary)' }}
                    onClick={handleResendCode}
                  >
                    Resend verification code
                  </button>
                </div>
              ) : (
                <div className="form-field">
                  <label className="form-label" htmlFor="auth-password">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    className="form-input"
                    type="password"
                    placeholder={
                      isCognito && mode === 'register'
                        ? '8+ chars with uppercase, lowercase & number'
                        : 'Minimum 6 characters'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: 4 }}>
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : mode === 'confirm'
                  ? 'Verify Email'
                  : 'Create Account'}
              </button>
            </form>

            {!isCognito && (
              <div
                style={{
                  marginTop: 20,
                  paddingTop: 16,
                  borderTop: '1px solid var(--border)'
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
                  QUICK DEMO SIGN-IN (LOCAL DEV MOCK MODE)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.label}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => fillDemo(acc.email)}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13.5, color: 'var(--text-secondary)' }}>
              {mode === 'login' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--primary)', padding: '2px 6px' }}
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                  >
                    Create one
                  </button>
                </>
              ) : (
                <>
                  Already registered?{' '}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--primary)', padding: '2px 6px' }}
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
