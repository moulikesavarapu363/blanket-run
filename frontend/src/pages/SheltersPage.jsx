import React, { useEffect, useState } from 'react';
import { api } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal } from '../components/Modal.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { DeliveryStatusBadge, PriorityBadge, RequestStatusBadge } from '../components/StatusBadge.jsx';
import { Icon } from '../components/Icons.jsx';

export function SheltersPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canEdit = ['Admin', 'Shelter'].includes(user?.role);
  const canCreate = user?.role === 'Admin';

  const [shelters, setShelters] = useState([]);
  const [requests, setRequests] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [editReqTarget, setEditReqTarget] = useState(null);
  const [impactConfirm, setImpactConfirm] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [shelterForm, setShelterForm] = useState({
    shelterName: '',
    location: '',
    address: '',
    requiredBlankets: 30,
    requiredJackets: 15,
    priority: 'HIGH',
    contactName: user?.name || '',
    contactPhone: '',
    contactEmail: user?.email || ''
  });

  const [reqForm, setReqForm] = useState({
    shelterId: '',
    requiredBlankets: 30,
    requiredJackets: 20,
    priority: 'HIGH',
    notes: ''
  });

  const [editForm, setEditForm] = useState({
    requiredBlankets: 0,
    requiredJackets: 0,
    priority: 'HIGH'
  });

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [shRes, reqRes, delRes] = await Promise.all([
        api.getShelters(),
        api.getShelterRequests(),
        api.getDeliveries()
      ]);
      const shList = shRes.shelters || [];
      setShelters(shList);
      setRequests(reqRes.requests || []);
      setDeliveries(delRes.deliveries || []);
      if (shList.length > 0 && !reqForm.shelterId) {
        setReqForm((prev) => ({ ...prev, shelterId: shList[0].shelterId }));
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

  const handleRegisterShelter = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createShelter({
        ...shelterForm,
        requiredBlankets: Number(shelterForm.requiredBlankets),
        requiredJackets: Number(shelterForm.requiredJackets)
      });
      addToast(`Shelter "${shelterForm.shelterName}" registered.`, 'success');
      setShowRegisterModal(false);
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createShelterRequest({
        ...reqForm,
        requiredBlankets: Number(reqForm.requiredBlankets),
        requiredJackets: Number(reqForm.requiredJackets)
      });
      addToast('New shelter request published for volunteers.', 'success');
      setShowRequestModal(false);
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditRequirement = (reqItem) => {
    setEditReqTarget(reqItem);
    setImpactConfirm(null);
    setEditForm({
      requiredBlankets: reqItem.requiredBlankets,
      requiredJackets: reqItem.requiredJackets,
      priority: reqItem.priority
    });
  };

  const submitRequirementUpdate = async (confirmActiveImpact = false) => {
    if (!editReqTarget) return;
    setSubmitting(true);
    try {
      const res = await api.updateShelterRequest(editReqTarget.requestId, {
        requiredBlankets: Number(editForm.requiredBlankets),
        requiredJackets: Number(editForm.requiredJackets),
        priority: editForm.priority,
        confirmActiveImpact
      });
      addToast(
        `Requirement updated. Uncommitted remaining: ${res.recalculatedUncommitted.remainingBlankets}B / ${res.recalculatedUncommitted.remainingJackets}J.${
          res.notifiedVolunteerCount > 0
            ? ` Notified ${res.notifiedVolunteerCount} active volunteer(s).`
            : ''
        }`,
        'success'
      );
      setEditReqTarget(null);
      setImpactConfirm(null);
      await loadData();
    } catch (err) {
      if (err.status === 409 && err.details?.requiresConfirmation) {
        setImpactConfirm(err.details);
      } else {
        addToast(err.message, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Shelters & Dynamic Requirements</h1>
          <p className="page-desc">
            Manage partner shelters, publish winter supply requests, and safely update needs mid-delivery.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={loadData}>
            <Icon name="refresh" size={15} />
            <span>Refresh</span>
          </button>
          {canCreate && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowRegisterModal(true)}
            >
              <Icon name="plus" size={15} />
              <span>Register Shelter</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowRequestModal(true)}
            >
              <Icon name="plus" size={15} />
              <span>New Request</span>
            </button>
          )}
        </div>
      </div>

      {!canEdit && (
        <div className="alert alert-info" style={{ marginBottom: 18 }}>
          Signed in as <strong>{user?.role}</strong>. Shelter & Admin accounts can register shelters
          and modify active requirement quantities.
        </div>
      )}

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      {/* Active Requests Table */}
      <div className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Shelter Supply Requests</h2>
            <p className="card-subtitle">
              Updating requirements recalculates uncommitted quantities and notifies active volunteers
            </p>
          </div>
        </div>
        <div className="table-wrap">
          {loading ? (
            <div className="card-body" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div className="spinner" />
              <span>Loading shelter requests...</span>
            </div>
          ) : requests.length === 0 ? (
            <div className="card-body">
              <EmptyState
                icon="shelter"
                title="No shelter requests found"
                description="Create a shelter request to notify volunteers of needed blankets and jackets."
              />
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Request & Shelter</th>
                  <th>Required</th>
                  <th>Claimed</th>
                  <th>Uncommitted Need</th>
                  <th>Priority</th>
                  <th>Status</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.requestId}>
                    <td>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--primary)' }}>
                        {r.requestId} · {r.shelterId}
                      </div>
                      <div style={{ fontWeight: 600 }}>{r.shelterName}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.location}</div>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {r.requiredBlankets}B / {r.requiredJackets}J
                    </td>
                    <td>
                      {r.committedBlankets}B / {r.committedJackets}J
                    </td>
                    <td>
                      <span className="badge badge-blue">
                        {r.remainingBlankets}B / {r.remainingJackets}J left
                      </span>
                    </td>
                    <td>
                      <PriorityBadge priority={r.priority} />
                    </td>
                    <td>
                      <RequestStatusBadge status={r.status} />
                    </td>
                    {canEdit && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openEditRequirement(r)}
                        >
                          Update Need
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Partner Shelters & Tracked Deliveries */}
      <div className="two-col">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Registered Shelters</h2>
          </div>
          <div className="table-wrap">
            {shelters.length === 0 ? (
              <div className="card-body">
                <EmptyState
                  icon="shelter"
                  title="No shelters registered"
                  description="Register a partner shelter to manage winter requests."
                />
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Shelter</th>
                    <th>Current Need</th>
                    <th>Priority</th>
                    <th>Contact</th>
                  </tr>
                </thead>
                <tbody>
                  {shelters.map((s) => (
                    <tr key={s.shelterId}>
                      <td>
                        <div className="mono" style={{ fontSize: 12, color: 'var(--primary)' }}>
                          {s.shelterId}
                        </div>
                        <div style={{ fontWeight: 600 }}>{s.shelterName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.location}</div>
                      </td>
                      <td>
                        {s.requiredBlankets}B / {s.requiredJackets}J
                      </td>
                      <td>
                        <PriorityBadge priority={s.priority} />
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{s.contactName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {s.contactPhone}
                        </div>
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
            <h2 className="card-title">Inbound Shelter Deliveries</h2>
          </div>
          <div className="table-wrap">
            {deliveries.length === 0 ? (
              <div className="card-body">
                <EmptyState
                  icon="truck"
                  title="No inbound deliveries"
                  description="Once volunteers claim requests, inbound deliveries appear here."
                />
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Delivery</th>
                    <th>Volunteer</th>
                    <th>Bundle</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.map((d) => (
                    <tr key={d.deliveryId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{d.shelterName}</div>
                        <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {d.deliveryId} ← {d.collectionPointId}
                        </div>
                      </td>
                      <td>{d.volunteerName}</td>
                      <td>
                        {d.blankets}B / {d.jackets}J
                      </td>
                      <td>
                        <DeliveryStatusBadge status={d.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Register Shelter Modal */}
      <Modal
        open={showRegisterModal}
        title="Register Winter Shelter"
        subtitle="Add a shelter and optionally publish its initial winter requirement"
        onClose={() => setShowRegisterModal(false)}
      >
        <form onSubmit={handleRegisterShelter} className="form-grid">
          <div className="form-field full">
            <label className="form-label">Shelter Name</label>
            <input
              className="form-input"
              required
              placeholder="e.g. Pioneer Square Warming Center"
              value={shelterForm.shelterName}
              onChange={(e) => setShelterForm({ ...shelterForm, shelterName: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Location / Neighborhood</label>
            <input
              className="form-input"
              required
              placeholder="e.g. Pioneer Square, WA"
              value={shelterForm.location}
              onChange={(e) => setShelterForm({ ...shelterForm, location: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Priority</label>
            <select
              className="form-select"
              value={shelterForm.priority}
              onChange={(e) => setShelterForm({ ...shelterForm, priority: e.target.value })}
            >
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Required Blankets</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={shelterForm.requiredBlankets}
              onChange={(e) => setShelterForm({ ...shelterForm, requiredBlankets: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Required Jackets</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={shelterForm.requiredJackets}
              onChange={(e) => setShelterForm({ ...shelterForm, requiredJackets: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Contact Name</label>
            <input
              className="form-input"
              required
              value={shelterForm.contactName}
              onChange={(e) => setShelterForm({ ...shelterForm, contactName: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Contact Phone</label>
            <input
              className="form-input"
              required
              placeholder="+1 (206) 555-0144"
              value={shelterForm.contactPhone}
              onChange={(e) => setShelterForm({ ...shelterForm, contactPhone: e.target.value })}
            />
          </div>
          <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowRegisterModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Registering...' : 'Register Shelter'}
            </button>
          </div>
        </form>
      </Modal>

      {/* New Request Modal */}
      <Modal
        open={showRequestModal}
        title="Request Blankets & Jackets"
        subtitle="Create a new supply request for volunteers to claim"
        onClose={() => setShowRequestModal(false)}
      >
        <form onSubmit={handleCreateRequest} className="form-grid">
          <div className="form-field full">
            <label className="form-label">Shelter</label>
            <select
              className="form-select"
              value={reqForm.shelterId}
              onChange={(e) => setReqForm({ ...reqForm, shelterId: e.target.value })}
              required
            >
              {shelters.map((s) => (
                <option key={s.shelterId} value={s.shelterId}>
                  {s.shelterName} ({s.shelterId})
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Required Blankets</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={reqForm.requiredBlankets}
              onChange={(e) => setReqForm({ ...reqForm, requiredBlankets: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Required Jackets</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={reqForm.requiredJackets}
              onChange={(e) => setReqForm({ ...reqForm, requiredJackets: e.target.value })}
            />
          </div>
          <div className="form-field full">
            <label className="form-label">Priority</label>
            <select
              className="form-select"
              value={reqForm.priority}
              onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value })}
            >
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
          <div className="form-field full">
            <label className="form-label">Delivery Notes</label>
            <textarea
              className="form-textarea"
              rows="2"
              placeholder="Receiving hours or dock instructions"
              value={reqForm.notes}
              onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
            />
          </div>
          <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowRequestModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Dynamic Requirement Update + Active Delivery Safeguard Modal */}
      <Modal
        open={Boolean(editReqTarget)}
        title={`Update Requirement — ${editReqTarget?.requestId || ''}`}
        subtitle={`${editReqTarget?.shelterName || ''} · Already committed by volunteers: ${editReqTarget?.committedBlankets ?? 0} blankets, ${editReqTarget?.committedJackets ?? 0} jackets`}
        onClose={() => {
          setEditReqTarget(null);
          setImpactConfirm(null);
        }}
      >
        {impactConfirm ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="alert alert-warning">
              <div>
                <strong>Active Deliveries Safeguard Triggered</strong>
                <p style={{ margin: '6px 0 0' }}>
                  You proposed reducing the requirement to{' '}
                  <strong>
                    {impactConfirm.proposedRequired.blankets}B / {impactConfirm.proposedRequired.jackets}J
                  </strong>
                  , which is below the{' '}
                  <strong>
                    {impactConfirm.committed.blankets}B / {impactConfirm.committed.jackets}J
                  </strong>{' '}
                  already claimed by active volunteers.
                </p>
                <p style={{ margin: '6px 0 0' }}>
                  Blanket Run will <strong>never silently cancel</strong> claimed deliveries. If you
                  confirm, uncommitted allocation will become 0 and the responsible volunteer(s) below
                  will be notified immediately:
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {impactConfirm.affectedDeliveries.map((d) => (
                <div
                  key={d.deliveryId}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: '#F8FAFC',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                      {d.volunteerName} (<span className="mono">{d.deliveryId}</span>)
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Carrying {d.blankets} blankets, {d.jackets} jackets
                    </div>
                  </div>
                  <DeliveryStatusBadge status={d.status} />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setImpactConfirm(null)}
              >
                Adjust Numbers
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={submitting}
                onClick={() => submitRequirementUpdate(true)}
              >
                {submitting ? 'Confirming...' : 'Confirm & Notify Volunteers'}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitRequirementUpdate(false);
            }}
            className="form-grid"
          >
            <div className="form-field">
              <label className="form-label">Updated Required Blankets</label>
              <input
                className="form-input"
                type="number"
                min="0"
                required
                value={editForm.requiredBlankets}
                onChange={(e) => setEditForm({ ...editForm, requiredBlankets: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">Updated Required Jackets</label>
              <input
                className="form-input"
                type="number"
                min="0"
                required
                value={editForm.requiredJackets}
                onChange={(e) => setEditForm({ ...editForm, requiredJackets: e.target.value })}
              />
            </div>
            <div className="form-field full">
              <label className="form-label">Priority</label>
              <select
                className="form-select"
                value={editForm.priority}
                onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
            <div
              className="form-field full"
              style={{
                background: '#F8FAFC',
                padding: '10px 12px',
                borderRadius: 8,
                fontSize: 13,
                color: 'var(--text-secondary)'
              }}
            >
              Recalculated uncommitted need:{' '}
              <strong>
                {Math.max(
                  0,
                  Number(editForm.requiredBlankets || 0) - (editReqTarget?.committedBlankets ?? 0)
                )}{' '}
                blankets /{' '}
                {Math.max(
                  0,
                  Number(editForm.requiredJackets || 0) - (editReqTarget?.committedJackets ?? 0)
                )}{' '}
                jackets
              </strong>
            </div>
            <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditReqTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Updating...' : 'Save Updated Requirement'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
