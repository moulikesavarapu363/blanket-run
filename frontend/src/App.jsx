import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { Layout } from './components/Layout.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { AdminDashboard } from './pages/AdminDashboard.jsx';
import { CollectionPointsPage } from './pages/CollectionPointsPage.jsx';
import { SheltersPage } from './pages/SheltersPage.jsx';
import { VolunteerDashboard } from './pages/VolunteerDashboard.jsx';
import { DeliveriesPage } from './pages/DeliveriesPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { api } from './services/apiClient.js';
import { getDefaultPageForRole, isPageAllowedForRole } from './utils/roleAccess.js';

const PROTECTED_PAGES = [
  'admin',
  'collection-points',
  'shelters',
  'volunteer',
  'deliveries',
  'notifications'
];

function RouterView() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState(() => {
    const hash = window.location.hash.replace('#', '');
    return hash || 'landing';
  });
  const [authMode, setAuthMode] = useState('login');
  const [unreadCount, setUnreadCount] = useState(0);

  const navigate = (nextPage, opts = {}) => {
    if (opts.mode) setAuthMode(opts.mode);
    setPage(nextPage);
    window.location.hash = nextPage;
  };

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace('#', '') || 'landing';
      setPage(hash);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    api
      .getNotifications()
      .then((res) => {
        const unread = (res.notifications || []).filter((n) => !n.read).length;
        setUnreadCount(unread);
      })
      .catch(() => {});
  }, [user, page]);

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12
        }}
      >
        <div className="spinner" />
        <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
          Initializing Blanket Run...
        </span>
      </div>
    );
  }

  if (page === 'landing') {
    return <LandingPage onNavigate={navigate} />;
  }

  if (page === 'auth' || (PROTECTED_PAGES.includes(page) && !user)) {
    return <AuthPage initialMode={authMode} onNavigate={navigate} />;
  }

  const effectivePage =
    user && PROTECTED_PAGES.includes(page) && !isPageAllowedForRole(user.role, page)
      ? getDefaultPageForRole(user.role)
      : page;

  const renderDashboardPage = () => {
    switch (effectivePage) {
      case 'collection-points':
        return <CollectionPointsPage />;
      case 'shelters':
        return <SheltersPage />;
      case 'volunteer':
        return <VolunteerDashboard />;
      case 'deliveries':
        return <DeliveriesPage />;
      case 'notifications':
        return <NotificationsPage onUnreadChange={setUnreadCount} />;
      case 'admin':
      default:
        return <AdminDashboard onNavigate={navigate} />;
    }
  };

  return (
    <Layout activePage={effectivePage} onNavigate={navigate} unreadCount={unreadCount}>
      {renderDashboardPage()}
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterView />
      </AuthProvider>
    </ToastProvider>
  );
}
