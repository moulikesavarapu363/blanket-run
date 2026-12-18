import React, { useEffect, useState } from 'react';
import { api } from '../services/apiClient.js';
import { DeliveryStatusBadge } from '../components/StatusBadge.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Icon } from '../components/Icons.jsx';

const STAGES = ['PENDING', 'CLAIMED', 'PICKED UP', 'IN TRANSIT', 'DELIVERED'];

export function DeliveriesPage() {
  const [deliveries, setDeliveries] = useState([]);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDeliveries = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getDeliveries();
      setDeliveries(res.deliveries || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDeliveries();
  }, []);

  const filtered =
    filterStatus === 'ALL' ? deliveries : deliveries.filter((d) => d.status === filterStatus);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Delivery Tracking</h1>
          <p className="page-desc">
            Live end-to-end visibility across every winter donation run from collection point to shelter.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadDeliveries}>
          <Icon name="refresh" size={15} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
        {['ALL', ...STAGES].map((stage) => (
          <button
            key={stage}
            type="button"
            className={`btn btn-sm ${filterStatus === stage ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterStatus(stage)}
          >
            {stage}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 24 }}>
          <div className="spinner" />
          <span>Loading live deliveries...</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="truck"
          title="No deliveries match this filter"
          description="Deliveries are automatically created when volunteers claim available donation bundles."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filtered.map((del) => {
            const currentIdx = STAGES.indexOf(del.status);
            return (
              <div key={del.deliveryId} className="card">
                <div className="card-body">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: 12,
                      marginBottom: 14
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                          {del.deliveryId}
                        </span>
                        <DeliveryStatusBadge status={del.status} />
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                        {del.collectionPointName} → {del.shelterName}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                        Assigned Volunteer: <strong>{del.volunteerName}</strong> · Bundle:{' '}
                        <strong>
                          {del.blankets} Blankets, {del.jackets} Jackets
                        </strong>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--text-muted)' }}>
                      <div>Last updated</div>
                      <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {new Date(del.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Stepper Progress */}
                  <div className="stepper" style={{ marginBottom: 12 }}>
                    {STAGES.map((st, idx) => {
                      const cls =
                        idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
                      return (
                        <span key={st} className={`step-chip ${cls}`}>
                          {idx < currentIdx ? '✓ ' : ''}
                          {st}
                        </span>
                      );
                    })}
                  </div>

                  {/* Audit Trail */}
                  {del.statusHistory && del.statusHistory.length > 0 && (
                    <div
                      style={{
                        background: '#F8FAFC',
                        borderRadius: 8,
                        padding: '10px 14px',
                        border: '1px solid var(--border)',
                        fontSize: 12.5
                      }}
                    >
                      {del.statusHistory.map((h, i) => (
                        <div
                          key={`${del.deliveryId}-h-${i}`}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '3px 0',
                            color: 'var(--text-secondary)'
                          }}
                        >
                          <span>
                            <strong className="mono">{h.status}</strong> — {h.note}
                          </span>
                          <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {new Date(h.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
