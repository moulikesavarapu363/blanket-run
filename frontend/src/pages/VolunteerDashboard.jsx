import React, { useEffect, useState } from 'react';
import { api } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal } from '../components/Modal.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { DeliveryStatusBadge, PriorityBadge, RequestStatusBadge } from '../components/StatusBadge.jsx';
import { Icon } from '../components/Icons.jsx';

const NEXT_STATUS_MAP = {
  CLAIMED: 'PICKED UP',
  'PICKED UP': 'IN TRANSIT',
  'IN TRANSIT': 'DELIVERED'
};

export function VolunteerDashboard() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canClaim = ['Admin', 'Volunteer'].includes(user?.role);

  const [collectionPoints, setCollectionPoints] = useState([]);
  const [openRequests, setOpenRequests] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Claim modal state
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimForm, setClaimForm] = useState({
    collectionPointId: '',
    requestId: '',
    blankets: 15,
    jackets: 10
  });
  const [submitting, setSubmitting] = useState(false);

  // Concurrency race simulation state
  const [simRunning, setSimRunning] = useState(false);
  const [simResults, setSimResults] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [oppRes, delRes] = await Promise.all([
        api.getVolunteerOpportunities(),
        api.getDeliveries(user?.role === 'Volunteer' ? { mine: true } : {})
      ]);
      const cps = oppRes.collectionPoints || [];
      const reqs = oppRes.openRequests || [];
      setCollectionPoints(cps);
      setOpenRequests(reqs);
      setDeliveries(delRes.deliveries || []);

      if (cps.length > 0 && reqs.length > 0) {
        setClaimForm((prev) => ({
          ...prev,
          collectionPointId: prev.collectionPointId || cps[0].collectionPointId,
          requestId: prev.requestId || reqs[0].requestId
        }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openClaimForRequest = (reqItem) => {
    const bestCp =
      collectionPoints.find(
        (c) =>
          c.availableBlankets >= Math.min(10, reqItem.remainingBlankets) &&
          c.availableJackets >= Math.min(5, reqItem.remainingJackets)
      ) || collectionPoints[0];

    setClaimForm({
      collectionPointId: bestCp?.collectionPointId || '',
      requestId: reqItem.requestId,
      blankets: Math.min(reqItem.remainingBlankets, bestCp?.availableBlankets ?? reqItem.remainingBlankets),
      jackets: Math.min(reqItem.remainingJackets, bestCp?.availableJackets ?? reqItem.remainingJackets)
    });
    setClaimModalOpen(true);
  };

  const handleClaimSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const idempotencyKey = `claim-${user?.userId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const res = await api.claimBundle(
        {
          collectionPointId: claimForm.collectionPointId,
          requestId: claimForm.requestId,
          blankets: Number(claimForm.blankets),
          jackets: Number(claimForm.jackets)
        },
        idempotencyKey
      );
      addToast(
        `Claimed ${res.claim.blankets} blankets & ${res.claim.jackets} jackets! Delivery ${res.delivery.deliveryId} assigned.`,
        'success'
      );
      setClaimModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceDelivery = async (delivery) => {
    const nextStatus = NEXT_STATUS_MAP[delivery.status];
    if (!nextStatus) return;
    try {
      await api.updateDeliveryStatus(delivery.deliveryId, {
        status: nextStatus,
        note: `Updated via Volunteer Hub to ${nextStatus}`
      });
      addToast(`Delivery ${delivery.deliveryId} marked ${nextStatus}.`, 'success');
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  /**
   * Fires two simultaneous POST /claims requests targeting the same remaining stock
   * to demonstrate DynamoDB atomic conditional transaction protection in real time.
   */
  const runConcurrentRaceDemo = async () => {
    const targetCp = collectionPoints.find((c) => c.availableBlankets > 0);
    const targetReq = openRequests.find((r) => r.remainingBlankets > 0);
    if (!targetCp || !targetReq) {
      addToast('Need at least 1 collection point with stock and 1 open request to run simulation.', 'warning');
      return;
    }

    // Claim 70% of remaining stock in BOTH parallel requests so only one can possibly succeed
    const claimBlankets = Math.max(1, Math.ceil(Math.min(targetCp.availableBlankets, targetReq.remainingBlankets) * 0.7));
    const claimJackets = 0;

    setSimRunning(true);
    setSimResults(null);

    const payloadA = {
      collectionPointId: targetCp.collectionPointId,
      requestId: targetReq.requestId,
      blankets: claimBlankets,
      jackets: claimJackets
    };
    const payloadB = { ...payloadA };

    const [resA, resB] = await Promise.allSettled([
      api.claimBundle(payloadA, `sim-a-${Date.now()}`),
      api.claimBundle(payloadB, `sim-b-${Date.now()}`)
    ]);

    setSimResults({
      cpName: targetCp.name,
      cpId: targetCp.collectionPointId,
      attemptedBlanketsEach: claimBlankets,
      reqId: targetReq.requestId,
      volunteerA:
        resA.status === 'fulfilled'
          ? { ok: true, msg: `Succeeded — Delivery ${resA.value.delivery.deliveryId} created.` }
          : { ok: false, msg: `Rejected (HTTP ${resA.reason.status}) — ${resA.reason.message}` },
      volunteerB:
        resB.status === 'fulfilled'
          ? { ok: true, msg: `Succeeded — Delivery ${resB.value.delivery.deliveryId} created.` }
          : { ok: false, msg: `Rejected (HTTP ${resB.reason.status}) — ${resB.reason.message}` }
    });

    setSimRunning(false);
    await loadData();
  };

  const activeDeliveries = deliveries.filter((d) => d.status !== 'DELIVERED');
  const pastDeliveries = deliveries.filter((d) => d.status === 'DELIVERED');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Volunteer Dispatch Hub</h1>
          <p className="page-desc">
            Match nearby collection points to shelter requests, atomically claim bundles, and update pickup progress.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={loadData}>
            <Icon name="refresh" size={15} />
            <span>Refresh</span>
          </button>
          {canClaim && (
            <button
              type="button"
              className="btn btn-navy"
              onClick={runConcurrentRaceDemo}
              disabled={simRunning}
            >
              <Icon name="bolt" size={15} />
              <span>{simRunning ? 'Simulating Race...' : 'Simulate Concurrent Claim Race'}</span>
            </button>
          )}
        </div>
      </div>

      {!canClaim && (
        <div className="alert alert-info" style={{ marginBottom: 18 }}>
          Signed in as <strong>{user?.role}</strong>. Volunteer & Admin accounts can claim bundles and
          update delivery statuses.
        </div>
      )}

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      {/* Concurrency Race Simulation Output */}
      {simResults && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--primary-border)' }}>
          <div className="card-header" style={{ background: 'var(--primary-soft)' }}>
            <div>
              <h3 className="card-title">Atomic Concurrency Test Result ({simResults.cpId})</h3>
              <p className="card-subtitle">
                Fired 2 simultaneous claims of {simResults.attemptedBlanketsEach} blankets each from{' '}
                {simResults.cpName} for {simResults.reqId}
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSimResults(null)}>
              Dismiss
            </button>
          </div>
          <div className="card-body two-col">
            <div className={`alert ${simResults.volunteerA.ok ? 'alert-success' : 'alert-danger'}`}>
              <div>
                <strong>Concurrent Request #1:</strong>
                <div>{simResults.volunteerA.msg}</div>
              </div>
            </div>
            <div className={`alert ${simResults.volunteerB.ok ? 'alert-success' : 'alert-danger'}`}>
              <div>
                <strong>Concurrent Request #2:</strong>
                <div>{simResults.volunteerB.msg}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Available Delivery Opportunities */}
      <div className="two-col" style={{ marginBottom: 22 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Open Shelter Requirements</h2>
              <p className="card-subtitle">Prioritized by urgency; click Claim to reserve stock atomically</p>
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {loading ? (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <div className="spinner" />
                <span>Loading opportunities...</span>
              </div>
            ) : openRequests.length === 0 ? (
              <EmptyState
                icon="shelter"
                title="All shelter requests fulfilled"
                description="No uncommitted shelter requests remain right now."
              />
            ) : (
              openRequests.map((reqItem) => (
                <div
                  key={reqItem.requestId}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: '#F8FAFC',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <PriorityBadge priority={reqItem.priority} />
                      <RequestStatusBadge status={reqItem.status} />
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {reqItem.requestId}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{reqItem.shelterName}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {reqItem.location} · Remaining:{' '}
                      <strong>
                        {reqItem.remainingBlankets} blankets, {reqItem.remainingJackets} jackets
                      </strong>
                    </div>
                  </div>
                  {canClaim && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openClaimForRequest(reqItem)}
                    >
                      Claim Bundle
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Nearby Collection Points */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Nearby Collection Points</h2>
              <p className="card-subtitle">Live available inventory ready for pickup</p>
            </div>
          </div>
          <div className="table-wrap">
            {collectionPoints.length === 0 ? (
              <div className="card-body">
                <EmptyState
                  icon="warehouse"
                  title="No collection points available"
                  description="Collection hubs will appear here once registered."
                />
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Collection Point</th>
                    <th>Available Stock</th>
                    <th>Pickup Contact</th>
                  </tr>
                </thead>
                <tbody>
                  {collectionPoints.map((cp) => (
                    <tr key={cp.collectionPointId}>
                      <td>
                        <div className="mono" style={{ fontSize: 12, color: 'var(--primary)' }}>
                          {cp.collectionPointId}
                        </div>
                        <div style={{ fontWeight: 600 }}>{cp.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cp.address}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{cp.availableBlankets} Blankets</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          {cp.availableJackets} Jackets
                        </div>
                      </td>
                      <td>
                        <div>{cp.contactName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {cp.contactPhone}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Active Claimed Deliveries */}
      <div className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Active Pickups & Deliveries</h2>
            <p className="card-subtitle">Advance status: CLAIMED → PICKED UP → IN TRANSIT → DELIVERED</p>
          </div>
        </div>
        <div className="table-wrap">
          {activeDeliveries.length === 0 ? (
            <div className="card-body">
              <EmptyState
                icon="truck"
                title="No active deliveries"
                description="Claim an open shelter requirement above to start a delivery run."
              />
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Delivery ID</th>
                  <th>Pickup Hub → Shelter</th>
                  <th>Bundle</th>
                  <th>Status</th>
                  <th>Updated</th>
                  {canClaim && <th>Next Step</th>}
                </tr>
              </thead>
              <tbody>
                {activeDeliveries.map((del) => {
                  const nextStatus = NEXT_STATUS_MAP[del.status];
                  return (
                    <tr key={del.deliveryId}>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {del.deliveryId}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {del.collectionPointName} → {del.shelterName}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          Volunteer: {del.volunteerName}
                        </div>
                      </td>
                      <td>
                        {del.blankets}B / {del.jackets}J
                      </td>
                      <td>
                        <DeliveryStatusBadge status={del.status} />
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {new Date(del.updatedAt).toLocaleString()}
                      </td>
                      {canClaim && (
                        <td>
                          {nextStatus && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleAdvanceDelivery(del)}
                            >
                              Mark {nextStatus}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Delivery History */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Completed Delivery History</h2>
        </div>
        <div className="table-wrap">
          {pastDeliveries.length === 0 ? (
            <div className="card-body">
              <EmptyState
                icon="truck"
                title="No completed deliveries yet"
                description="Completed shelter drop-offs will be archived here."
              />
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Delivery ID</th>
                  <th>Route</th>
                  <th>Delivered Items</th>
                  <th>Status</th>
                  <th>Completed At</th>
                </tr>
              </thead>
              <tbody>
                {pastDeliveries.map((del) => (
                  <tr key={del.deliveryId}>
                    <td className="mono">{del.deliveryId}</td>
                    <td>
                      {del.collectionPointName} → <strong>{del.shelterName}</strong>
                    </td>
                    <td>
                      {del.blankets} Blankets / {del.jackets} Jackets
                    </td>
                    <td>
                      <DeliveryStatusBadge status={del.status} />
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {new Date(del.updatedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Atomic Claim Modal */}
      <Modal
        open={claimModalOpen}
        title="Claim Donation Bundle"
        subtitle="Protected by DynamoDB atomic conditional transaction"
        onClose={() => setClaimModalOpen(false)}
      >
        <form onSubmit={handleClaimSubmit} className="form-grid">
          <div className="form-field full">
            <label className="form-label">Pickup Collection Point</label>
            <select
              className="form-select"
              value={claimForm.collectionPointId}
              onChange={(e) => setClaimForm({ ...claimForm, collectionPointId: e.target.value })}
              required
            >
              {collectionPoints.map((cp) => (
                <option key={cp.collectionPointId} value={cp.collectionPointId}>
                  {cp.name} ({cp.availableBlankets}B / {cp.availableJackets}J available)
                </option>
              ))}
            </select>
          </div>

          <div className="form-field full">
            <label className="form-label">Destination Shelter Request</label>
            <select
              className="form-select"
              value={claimForm.requestId}
              onChange={(e) => setClaimForm({ ...claimForm, requestId: e.target.value })}
              required
            >
              {openRequests.map((r) => (
                <option key={r.requestId} value={r.requestId}>
                  {r.shelterName} ({r.remainingBlankets}B / {r.remainingJackets}J needed · {r.priority})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Blankets to Claim</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={claimForm.blankets}
              onChange={(e) => setClaimForm({ ...claimForm, blankets: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">Jackets to Claim</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={claimForm.jackets}
              onChange={(e) => setClaimForm({ ...claimForm, jackets: e.target.value })}
            />
          </div>

          <div
            className="form-field full"
            style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setClaimModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Claiming Atomically...' : 'Confirm Atomic Claim'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
