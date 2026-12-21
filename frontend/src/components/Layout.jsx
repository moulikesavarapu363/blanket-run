import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { BlanketRunLogo, Icon } from './Icons.jsx';
import { getAllowedPagesForRole, getDefaultPageForRole } from '../utils/roleAccess.js';

const NAV_ITEMS = [
  { id: 'admin', label: 'Overview', icon: 'dashboard' },
  { id: 'collection-points', label: 'Collection Points', icon: 'warehouse' },
  { id: 'shelters', label: 'Shelters & Requests', icon: 'shelter' },
  { id: 'volunteer', label: 'Volunteer Hub', icon: 'volunteer' },
  { id: 'deliveries', label: 'Delivery Tracking', icon: 'truck' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' }
];

export function Layout({ activePage, onNavigate, unreadCount = 0, children }) {
  const { user, logout, backendMode } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const allowedPages = getAllowedPagesForRole(user?.role);
  const visibleNavItems = NAV_ITEMS.filter((item) => allowedPages.includes(item.id));

  const handleNav = (id) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="app-shell">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.45)',
            zIndex: 40
          }}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand" onClick={() => handleNav('landing')}>
          <BlanketRunLogo size={32} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#FFFFFF', lineHeight: 1.2 }}>
              Blanket Run
            </div>
            <div style={{ fontSize: 11, color: '#94A3B8' }}>Winter Relief Ops</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Dashboard navigation">
          {visibleNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => handleNav(item.id)}
            >
              <span className="nav-item-left">
                <Icon name={item.icon} size={17} />
                <span>{item.label}</span>
              </span>
              {item.id === 'notifications' && unreadCount > 0 && (
                <span className="nav-pill">{unreadCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(255,255,255,0.06)',
              marginBottom: 10
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>{user?.name}</div>
            <div style={{ fontSize: 11.5, color: '#93C5FD', marginTop: 2 }}>{user?.role}</div>
            <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>{user?.email}</div>
          </div>
          <button
            type="button"
            className="nav-item"
            onClick={() => {
              logout();
              onNavigate('landing');
            }}
          >
            <span className="nav-item-left">
              <Icon name="logout" size={16} />
              <span>Sign Out</span>
            </span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Icon name="menu" size={16} />
            </button>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
              AWS Winter Hacks 2026
            </span>
            <span className={`badge ${backendMode === 'aws' ? 'badge-success' : 'badge-blue'}`}>
              {backendMode === 'aws' ? 'AWS Cloud Connected' : 'Local Dev Mock Mode'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleNav('notifications')}
            >
              <Icon name="bell" size={15} />
              <span>Alerts</span>
              {unreadCount > 0 && <span className="nav-pill">{unreadCount}</span>}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => handleNav('landing')}
            >
              Public Home
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
