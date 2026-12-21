import React, { useEffect, useState } from 'react';
import { api } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { StatCard } from '../components/StatCard.jsx';
import { DeliveryStatusBadge, PriorityBadge, RequestStatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Icon } from '../components/Icons.jsx';

export function AdminDashboard({ onNavigate }) {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [savingUserId, setSavingUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, usersRes, sheltersRes] = await Promise.all([
        api.getAdminDashboard(),
        api.getAdminUsers().catch(() => ({ users: [] })),
        api.getShelters().catch(() => ({ shelters: [] }))
      ]);
      setData(dashRes);
      setUsers(usersRes.users || []);
      setShelters(sheltersRes.shelters || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUserUpdate = async (targetUserId, patch) => {
    setSavingUserId(targetUserId);
    try {
      const res = await api.updateAdminUser(targetUserId, patch);
      setUsers((prev) => prev.map((u) => (u.userId === targetUserId ? res.user : u)));
      addToast(`Updated account ${res.user.name}.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingUserId('');
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 32 }}>
        <div className="spinner" />
        <span style={{ color: 'var(--text-secondary)' }}>Loading live operational telemetry...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger">
        <div>
          <strong>Unable to load dashboard:</strong> {error}
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const {
    stats,
    deliveryStatusCounts,
    recentActivities,
    recentRequests,
    collectionPoints,
    recentDeliveries
  } = data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Overview</h1>
          <p className="page-desc">
            Real-time inventory, shelter demand, and active volunteer deliveries computed from stored records.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadDashboard}>
          <Icon name="refresh" size={15} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* 6 Required Admin Stat Cards */}
      <div className="stats-grid">
        <StatCard
          label="Total Blankets"
          value={stats.totalBlankets}
          subtitle={`${stats.totalClaimedBlankets} currently claimed`}
          icon="blanket"
          accent="blue"
        />
        <StatCard
          label="Total Jackets"
          value={stats.totalJackets}
          subtitle={`${stats.totalClaimedJackets} currently claimed`}
          icon="jacket"
          accent="navy"
        />
        <StatCard
          label="Active Shelters"
          value={stats.activeShelters}
          subtitle="Receiving winter support"
          icon="shelter"
          accent="blue"
        />
        <StatCard
          label="Available Volunteers"
          value={stats.availableVolunteers}
          subtitle="Registered field drivers"
          icon="volunteer"
          accent="navy"
        />
        <StatCard
          label="Pending Requests"
          value={stats.pendingRequests}
          subtitle="Open or partially fulfilled"
          icon="bell"
          accent="amber"
        />
        <StatCard
          label="Completed Deliveries"
          value={stats.completedDeliveries}
          subtitle="Verified shelter drop-offs"
          icon="truck"
          accent="green"
        />
      </div>

      {/* Delivery Status Overview */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Delivery Pipeline Status</h2>
            <p className="card-subtitle">Live counts across every stage of distribution</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('deliveries')}
          >
            Track All Deliveries
          </button>
        </div>
        <div className="card-body">
          <div className="stats-grid" style={{ marginBottom: 0 }}>
            {Object.entries(deliveryStatusCounts).map(([stage, count]) => (
              <div
                key={stage}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: '#F8FAFC',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <DeliveryStatusBadge status={stage} />
                <span style={{ fontWeight: 700, fontSize: 18 }}>{count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="two-col" style={{ marginBottom: 18 }}>
        {/* Collection Point Overview */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Collection Point Overview</h2>
              <p className="card-subtitle">Available vs. claimed stock per hub</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('collection-points')}
            >
              Manage Stock
            </button>
          </div>
          <div className="table-wrap">
            {collectionPoints.length === 0 ? (
              <div className="card-body">
                <EmptyState
                  icon="warehouse"
                  title="No collection points yet"
                  description="Register a collection centre to start tracking donated blankets and jackets."
                />
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hub</th>
                    <th>Blankets</th>
                    <th>Jackets</th>
                    <th>Claimed</th>
                  </tr>
                </thead>
                <tbody>
                  {collectionPoints.map((cp) => (
                    <tr key={cp.collectionPointId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{cp.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          <span className="mono">{cp.collectionPointId}</span> · {cp.location}
                        </div>
                      </td>
                      <td style={{ fontWeight: 600 }}>{cp.availableBlankets}</td>
                      <td style={{ fontWeight: 600 }}>{cp.availableJackets}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>
                        {cp.claimedBlankets}B / {cp.claimedJackets}J
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Recent Donation Requests */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Shelter Requests</h2>
              <p className="card-subtitle">Uncommitted remaining needs & priority</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('shelters')}
            >
              View Shelters
            </button>
          </div>
          <div className="table-wrap">
            {recentRequests.length === 0 ? (
              <div className="card-body">
                <EmptyState
                  icon="shelter"
                  title="No shelter requests"
                  description="Shelters can submit requests for blankets and jackets here."
                />
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Shelter</th>
                    <th>Remaining</th>
                    <th>Priority</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentRequests.map((req) => (
                    <tr key={req.requestId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{req.shelterName}</div>
                        <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {req.requestId}
                        </div>
                      </td>
                      <td>
                        {req.remainingBlankets}B / {req.remainingJackets}J
                      </td>
                      <td>
                        <PriorityBadge priority={req.priority} />
                      </td>
                      <td>
                        <RequestStatusBadge status={req.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Deliveries & Recent Activities */}
      <div className="two-col">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Deliveries</h2>
          </div>
          <div className="table-wrap">
            {recentDeliveries.length === 0 ? (
              <div className="card-body">
                <EmptyState
                  icon="truck"
                  title="No deliveries yet"
                  description="Deliveries appear automatically when a volunteer claims a donation bundle."
                />
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Route</th>
                    <th>Volunteer</th>
                    <th>Items</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentDeliveries.map((del) => (
                    <tr key={del.deliveryId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{del.shelterName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          From {del.collectionPointName}
                        </div>
                      </td>
                      <td>{del.volunteerName}</td>
                      <td>
                        {del.blankets}B / {del.jackets}J
                      </td>
                      <td>
                        <DeliveryStatusBadge status={del.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent System Activities</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('notifications')}
            >
              All Alerts
            </button>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {recentActivities.length === 0 ? (
              <EmptyState
                icon="bell"
                title="No recent activity"
                description="Stock updates, claims, and deliveries will appear here."
              />
            ) : (
              recentActivities.map((act) => (
                <div
                  key={act.notificationId}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#F8FAFC',
                    border: '1px solid var(--border)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{act.title}</span>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {new Date(act.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                    {act.message}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Admin User & Resource Ownership Management */}
      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">User Accounts & Resource Ownership</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Assign roles, bind Donation Centres or Shelters to their authorized resource, and manage account status.
            </div>
          </div>
        </div>
        <div className="card-body table-wrap" style={{ padding: 0 }}>
          {users.length === 0 ? (
            <EmptyState
              icon="volunteer"
              title="No user accounts found"
              description="Registered accounts will appear here for Admin management."
            />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Assigned Resource</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.userId === currentUser?.userId;
                  const busy = savingUserId === u.userId;
                  return (
                    <tr key={u.userId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{u.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</div>
                      </td>
                      <td>
                        <select
                          className="form-select"
                          aria-label={`Role for ${u.name}`}
                          value={u.role}
                          disabled={busy || isSelf}
                          onChange={(e) => handleUserUpdate(u.userId, { role: e.target.value })}
                          style={{ minWidth: 150 }}
                        >
                          {['Admin', 'Donation Centre', 'Shelter', 'Volunteer'].map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {u.role === 'Donation Centre' ? (
                          <select
                            className="form-select"
                            aria-label={`Collection point for ${u.name}`}
                            value={u.collectionPointId || ''}
                            disabled={busy}
                            onChange={(e) =>
                              handleUserUpdate(u.userId, { collectionPointId: e.target.value })
                            }
                            style={{ minWidth: 190 }}
                          >
                            <option value="">Unassigned</option>
                            {collectionPoints.map((cp) => (
                              <option key={cp.collectionPointId} value={cp.collectionPointId}>
                                {cp.collectionPointId} — {cp.name}
                              </option>
                            ))}
                          </select>
                        ) : u.role === 'Shelter' ? (
                          <select
                            className="form-select"
                            aria-label={`Shelter for ${u.name}`}
                            value={u.shelterId || ''}
                            disabled={busy}
                            onChange={(e) =>
                              handleUserUpdate(u.userId, { shelterId: e.target.value })
                            }
                            style={{ minWidth: 190 }}
                          >
                            <option value="">Unassigned</option>
                            {shelters.map((s) => (
                              <option key={s.shelterId} value={s.shelterId}>
                                {s.shelterId} — {s.shelterName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                            {u.role === 'Admin' ? 'Platform-wide' : 'Assigned deliveries'}
                          </span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            u.status === 'DISABLED' ? 'badge-danger' : 'badge-success'
                          }`}
                        >
                          {u.status || 'ACTIVE'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            u.status === 'DISABLED' ? 'btn-primary' : 'btn-secondary'
                          }`}
                          disabled={busy || isSelf}
                          onClick={() =>
                            handleUserUpdate(u.userId, {
                              status: u.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED'
                            })
                          }
                        >
                          {u.status === 'DISABLED' ? 'Enable' : 'Disable'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
