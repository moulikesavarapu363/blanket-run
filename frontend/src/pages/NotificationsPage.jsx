import React, { useEffect, useState } from 'react';
import { api } from '../services/apiClient.js';
import { useToast } from '../context/ToastContext.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Icon } from '../components/Icons.jsx';

export function NotificationsPage({ onUnreadChange }) {
  const { addToast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getNotifications();
      const list = res.notifications || [];
      setNotifications(list);
      if (onUnreadChange) {
        onUnreadChange(list.filter((n) => !n.read).length);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (item) => {
    try {
      await api.markNotificationRead(item.recipientScope, item.notificationId);
      await loadNotifications();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.markAllNotificationsRead();
      addToast('All notifications marked as read.', 'success');
      await loadNotifications();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const badgeClass = (severity) => {
    if (severity === 'success') return 'badge-success';
    if (severity === 'warning') return 'badge-warning';
    if (severity === 'error') return 'badge-danger';
    return 'badge-blue';
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifications & Event Alerts</h1>
          <p className="page-desc">
            Real-time alerts for shelter requests, volunteer claims, stock conflicts, and deliveries.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={loadNotifications}>
            <Icon name="refresh" size={15} />
            <span>Refresh</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleMarkAll}>
            Mark All Read
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 24 }}>
          <div className="spinner" />
          <span>Loading notifications...</span>
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon="bell"
          title="No notifications yet"
          description="System events such as new shelter requests, claims, and requirement changes appear here."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notifications.map((n) => (
            <div
              key={`${n.recipientScope}-${n.notificationId}`}
              className="card"
              style={{
                borderLeft: n.read ? '1px solid var(--border)' : '4px solid var(--primary)',
                background: n.read ? '#FFFFFF' : '#F8FAFC'
              }}
            >
              <div
                className="card-body"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 14,
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span className={`badge ${badgeClass(n.severity)}`}>{n.type}</span>
                    {!n.read && <span className="badge badge-blue">Unread</span>}
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>{n.title}</div>
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {n.message}
                  </div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMarkRead(n)}
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
