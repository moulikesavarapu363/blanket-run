import React, { useEffect, useState } from 'react';
import { api } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { BlanketRunLogo, Icon, WinterHeroIllustration } from '../components/Icons.jsx';

export function LandingPage({ onNavigate }) {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  const fetchStats = async () => {
    setLoading(true);
    setApiError('');
    try {
      const res = await api.getPublicStats();
      setStats(res.stats);
    } catch (err) {
      setApiError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const goDashboard = () => {
    if (!user) {
      onNavigate('auth', { mode: 'login' });
      return;
    }
    if (user.role === 'Volunteer') onNavigate('volunteer');
    else if (user.role === 'Donation Centre') onNavigate('collection-points');
    else if (user.role === 'Shelter') onNavigate('shelters');
    else onNavigate('admin');
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-canvas)' }}>
      {/* Navigation Bar */}
      <nav className="landing-nav">
        <div className="landing-nav-inner">
          <div
            style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <BlanketRunLogo size={32} />
            <div>
              <span style={{ fontWeight: 700, fontSize: 16, color: 'var(--bg-navy)' }}>
                Blanket Run
              </span>
              <span
                className="badge badge-blue"
                style={{ marginLeft: 8, fontSize: 11, padding: '2px 8px' }}
              >
                AWS Winter Hacks 2026
              </span>
            </div>
          </div>

          <div className="landing-links">
            <a href="#home">Home</a>
            <a href="#about">About</a>
            <a href="#how-it-works">How It Works</a>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {user ? (
              <button type="button" className="btn btn-primary" onClick={goDashboard}>
                Open Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onNavigate('auth', { mode: 'login' })}
                >
                  Login
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onNavigate('auth', { mode: 'register' })}
                >
                  Get Started
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section id="home" className="hero-section">
        <div>
          <span className="badge badge-blue">
            <Icon name="shield" size={13} />
            Atomic Inventory & Real-Time Winter Dispatch
          </span>
          <h1 className="hero-title">Every Blanket Deserves a Destination.</h1>
          <p className="hero-desc">
            Connecting generous donors, caring shelters, and dedicated volunteers to deliver warmth
            where it matters most.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '12px 22px', fontSize: 15 }}
              onClick={() => onNavigate('auth', { mode: user ? 'login' : 'register' })}
            >
              <span>Get Started</span>
              <Icon name="arrow" size={16} />
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '12px 22px', fontSize: 15 }}
              onClick={goDashboard}
            >
              Explore Dashboard
            </button>
          </div>

          <div
            style={{
              marginTop: 28,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 18,
              fontSize: 13,
              color: 'var(--text-muted)'
            }}
          >
            <span>✓ DynamoDB Conditional Transactions</span>
            <span>✓ Zero Duplicate Volunteer Claims</span>
            <span>✓ Live Shelter Requirement Sync</span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <WinterHeroIllustration />
        </div>
      </section>

      {/* Live Statistics Band */}
      <section style={{ maxWidth: 1220, margin: '0 auto', padding: '10px 24px 54px' }}>
        {apiError && (
          <div className="alert alert-warning" style={{ marginBottom: 18 }}>
            <div>
              <strong>Live backend unavailable:</strong> {apiError}
              <div style={{ marginTop: 6 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={fetchStats}>
                  Retry Connection
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="stats-grid" style={{ marginBottom: 0 }}>
          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Total Blankets Donated</span>
              <span className="stat-icon">
                <Icon name="blanket" size={17} />
              </span>
            </div>
            <div className="stat-value">{loading ? '—' : stats?.totalBlanketsDonated ?? 0}</div>
            <div className="stat-sub">Live count from collection points</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Total Jackets Donated</span>
              <span className="stat-icon">
                <Icon name="jacket" size={17} />
              </span>
            </div>
            <div className="stat-value">{loading ? '—' : stats?.totalJacketsDonated ?? 0}</div>
            <div className="stat-sub">Verified winter outerwear stock</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Shelters Supported</span>
              <span className="stat-icon">
                <Icon name="shelter" size={17} />
              </span>
            </div>
            <div className="stat-value">{loading ? '—' : stats?.sheltersSupported ?? 0}</div>
            <div className="stat-sub">Active winter shelter partners</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Successful Deliveries</span>
              <span className="stat-icon" style={{ background: '#ECFDF5', color: '#059669' }}>
                <Icon name="truck" size={17} />
              </span>
            </div>
            <div className="stat-value">{loading ? '—' : stats?.successfulDeliveries ?? 0}</div>
            <div className="stat-sub">
              {loading ? 'Loading...' : `${stats?.activeDeliveries ?? 0} deliveries currently active`}
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section
        id="about"
        style={{
          background: '#FFFFFF',
          borderTop: '1px solid var(--border)',
          borderBottom: '1px solid var(--border)',
          padding: '64px 24px'
        }}
      >
        <div style={{ maxWidth: 1220, margin: '0 auto' }}>
          <div style={{ maxWidth: 660, marginBottom: 34 }}>
            <span className="badge badge-blue">About Blanket Run</span>
            <h2 style={{ margin: '10px 0 10px', fontSize: 28, letterSpacing: '-0.02em' }}>
              Built for coordination under winter urgency
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 15.5 }}>
              When multiple volunteers rush to pick up donations during a cold snap, spreadsheets and
              chat threads break down. Blanket Run replaces guesswork with atomic cloud inventory,
              transparent shelter needs, and end-to-end delivery tracking.
            </p>
          </div>

          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            <div className="card">
              <div className="card-body">
                <div className="stat-icon" style={{ marginBottom: 12 }}>
                  <Icon name="shield" size={18} />
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Atomic Claim Protection</h3>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
                  DynamoDB conditional transactions guarantee two volunteers can never claim the same
                  30 blankets simultaneously—eliminating wasted trips and negative stock.
                </p>
              </div>
            </div>

            <div className="card">
              <div className="card-body">
                <div className="stat-icon" style={{ marginBottom: 12 }}>
                  <Icon name="shelter" size={18} />
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Dynamic Shelter Needs</h3>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
                  Shelters can revise blanket or jacket counts anytime. Uncommitted allocations
                  recalculate automatically, and active volunteers are notified with confirmation
                  safeguards.
                </p>
              </div>
            </div>

            <div className="card">
              <div className="card-body">
                <div className="stat-icon" style={{ marginBottom: 12 }}>
                  <Icon name="truck" size={18} />
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Live Delivery State Machine</h3>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
                  Track every donation bundle from PENDING → CLAIMED → PICKED UP → IN TRANSIT →
                  DELIVERED with full timestamped audit trails.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" style={{ maxWidth: 1220, margin: '0 auto', padding: '64px 24px' }}>
        <div style={{ textAlign: 'center', maxWidth: 620, margin: '0 auto 38px' }}>
          <span className="badge badge-blue">How It Works</span>
          <h2 style={{ margin: '10px 0 8px', fontSize: 28, letterSpacing: '-0.02em' }}>
            From collection bin to warm shelter in three steps
          </h2>
        </div>

        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          {[
            {
              step: '01',
              title: 'Collection Centres Log Stock',
              desc: 'Donation hubs register blankets and jackets with real-time stock quantities and an immutable inventory transaction ledger.'
            },
            {
              step: '02',
              title: 'Shelters Publish Priority Needs',
              desc: 'Winter shelters post urgent requirements and dynamically update quantities as overnight occupancy changes.'
            },
            {
              step: '03',
              title: 'Volunteers Atomically Claim & Deliver',
              desc: 'Volunteers claim available bundles with race-condition protection and update pickup status until confirmed delivered.'
            }
          ].map((item) => (
            <div key={item.step} className="card">
              <div className="card-body">
                <div
                  className="mono"
                  style={{
                    fontWeight: 700,
                    fontSize: 13,
                    color: 'var(--primary)',
                    marginBottom: 10
                  }}
                >
                  STEP {item.step}
                </div>
                <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>{item.title}</h3>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer
        style={{
          borderTop: '1px solid var(--border)',
          background: '#FFFFFF',
          padding: '24px',
          textAlign: 'center',
          fontSize: 13,
          color: 'var(--text-muted)'
        }}
      >
        Blanket Run — Smart Winter Donation & Distribution Platform · AWS Winter Hacks 2026
      </footer>
    </div>
  );
}
