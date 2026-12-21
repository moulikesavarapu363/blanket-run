import React, { useEffect, useState } from 'react';
import { api } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Modal } from '../components/Modal.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Icon } from '../components/Icons.jsx';

export function CollectionPointsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canEdit = ['Admin', 'Donation Centre'].includes(user?.role);
  const canCreate = user?.role === 'Admin';

  const [points, setPoints] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [stockTarget, setStockTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [newForm, setNewForm] = useState({
    name: '',
    address: '',
    location: '',
    availableBlankets: 0,
    availableJackets: 0,
    contactName: user?.name || '',
    contactPhone: '',
    contactEmail: user?.email || ''
  });

  const [stockForm, setStockForm] = useState({
    mode: 'add',
    blanketsDelta: 20,
    jacketsDelta: 10,
    note: ''
  });

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [cpRes, histRes] = await Promise.all([
        api.getCollectionPoints(),
        api.getInventoryHistory()
      ]);
      setPoints(cpRes.collectionPoints || []);
      setHistory(histRes.history || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createCollectionPoint({
        ...newForm,
        availableBlankets: Number(newForm.availableBlankets),
        availableJackets: Number(newForm.availableJackets)
      });
      addToast(`Collection point "${newForm.name}" registered.`, 'success');
      setShowCreateModal(false);
      setNewForm({
        name: '',
        address: '',
        location: '',
        availableBlankets: 0,
        availableJackets: 0,
        contactName: user?.name || '',
        contactPhone: '',
        contactEmail: user?.email || ''
      });
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openStockModal = (cp) => {
    setStockTarget(cp);
    setStockForm({
      mode: 'add',
      blanketsDelta: 25,
      jacketsDelta: 15,
      note: 'New donor batch intake'
    });
  };

  const handleStockUpdate = async (e) => {
    e.preventDefault();
    if (!stockTarget) return;
    setSubmitting(true);
    try {
      await api.updateCollectionPointStock(stockTarget.collectionPointId, {
        mode: stockForm.mode,
        blanketsDelta: Number(stockForm.blanketsDelta),
        jacketsDelta: Number(stockForm.jacketsDelta),
        note: stockForm.note
      });
      addToast(`Inventory updated for ${stockTarget.name}.`, 'success');
      setStockTarget(null);
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Collection Point Management</h1>
          <p className="page-desc">
            Manage donation centres, available & claimed stock, and atomic inventory transaction history.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={loadData}>
            <Icon name="refresh" size={15} />
            <span>Refresh</span>
          </button>
          {canCreate && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreateModal(true)}
            >
              <Icon name="plus" size={15} />
              <span>Register Collection Point</span>
            </button>
          )}
        </div>
      </div>

      {!canEdit && (
        <div className="alert alert-info" style={{ marginBottom: 18 }}>
          Signed in as <strong>{user?.role}</strong>. You have read-only access to collection point
          stock; Donation Centre & Admin accounts can add or adjust inventory.
        </div>
      )}

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      <div className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Registered Collection Points</h2>
            <p className="card-subtitle">Real-time available and volunteer-claimed quantities</p>
          </div>
        </div>
        <div className="table-wrap">
          {loading ? (
            <div className="card-body" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div className="spinner" />
              <span>Loading collection points...</span>
            </div>
          ) : points.length === 0 ? (
            <div className="card-body">
              <EmptyState
                icon="warehouse"
                title="No collection points registered"
                description="Register a donation hub to begin logging blankets and jackets."
              />
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID & Name</th>
                  <th>Address & Location</th>
                  <th>Available Stock</th>
                  <th>Claimed Stock</th>
                  <th>Contact Details</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {points.map((cp) => (
                  <tr key={cp.collectionPointId}>
                    <td>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--primary)' }}>
                        {cp.collectionPointId}
                      </div>
                      <div style={{ fontWeight: 600 }}>{cp.name}</div>
                    </td>
                    <td>
                      <div>{cp.address}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cp.location}</div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-blue">{cp.availableBlankets} Blankets</span>
                        <span className="badge badge-neutral">{cp.availableJackets} Jackets</span>
                      </div>
                    </td>
                    <td>
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {cp.claimedBlankets}B / {cp.claimedJackets}J
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{cp.contactName}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {cp.contactPhone}
                      </div>
                    </td>
                    {canEdit && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openStockModal(cp)}
                        >
                          Update Stock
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

      {/* Inventory Transaction History */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Inventory Transaction Ledger</h2>
            <p className="card-subtitle">
              Immutable audit log of all stock additions, claims, adjustments, and completions
            </p>
          </div>
        </div>
        <div className="table-wrap">
          {history.length === 0 ? (
            <div className="card-body">
              <EmptyState
                icon="blanket"
                title="No inventory transactions recorded"
                description="Every stock update or volunteer claim appends a record here."
              />
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Transaction</th>
                  <th>Hub ID</th>
                  <th>Event</th>
                  <th>Delta</th>
                  <th>Stock After</th>
                  <th>Actor & Note</th>
                </tr>
              </thead>
              <tbody>
                {history.map((txn) => (
                  <tr key={`${txn.collectionPointId}-${txn.transactionId}`}>
                    <td>
                      <div className="mono" style={{ fontSize: 12 }}>
                        {txn.transactionId}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {new Date(txn.createdAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="mono">{txn.collectionPointId}</td>
                    <td>
                      <span
                        className={`badge ${
                          txn.type === 'CLAIM_COMMITTED'
                            ? 'badge-warning'
                            : txn.type === 'DELIVERY_COMPLETED'
                            ? 'badge-success'
                            : 'badge-blue'
                        }`}
                      >
                        {txn.type}
                      </span>
                    </td>
                    <td className="mono">
                      {txn.blanketsDelta >= 0 ? `+${txn.blanketsDelta}` : txn.blanketsDelta}B /{' '}
                      {txn.jacketsDelta >= 0 ? `+${txn.jacketsDelta}` : txn.jacketsDelta}J
                    </td>
                    <td className="mono">
                      {txn.availableBlanketsAfter}B / {txn.availableJacketsAfter}J
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{txn.actorName}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{txn.note}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Register Modal */}
      <Modal
        open={showCreateModal}
        title="Register Collection Point"
        subtitle="Add a new winter donation centre to the network"
        onClose={() => setShowCreateModal(false)}
      >
        <form onSubmit={handleCreate} className="form-grid">
          <div className="form-field full">
            <label className="form-label">Collection Point Name</label>
            <input
              className="form-input"
              required
              placeholder="e.g. Ballard Community Hub"
              value={newForm.name}
              onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
            />
          </div>
          <div className="form-field full">
            <label className="form-label">Street Address</label>
            <input
              className="form-input"
              required
              placeholder="e.g. 5400 Ballard Ave NW"
              value={newForm.address}
              onChange={(e) => setNewForm({ ...newForm, address: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">City / Area</label>
            <input
              className="form-input"
              required
              placeholder="e.g. Ballard, WA"
              value={newForm.location}
              onChange={(e) => setNewForm({ ...newForm, location: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Contact Phone</label>
            <input
              className="form-input"
              required
              placeholder="+1 (206) 555-0190"
              value={newForm.contactPhone}
              onChange={(e) => setNewForm({ ...newForm, contactPhone: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Initial Blankets</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={newForm.availableBlankets}
              onChange={(e) => setNewForm({ ...newForm, availableBlankets: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Initial Jackets</label>
            <input
              className="form-input"
              type="number"
              min="0"
              required
              value={newForm.availableJackets}
              onChange={(e) => setNewForm({ ...newForm, availableJackets: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Contact Name</label>
            <input
              className="form-input"
              required
              value={newForm.contactName}
              onChange={(e) => setNewForm({ ...newForm, contactName: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Contact Email</label>
            <input
              className="form-input"
              type="email"
              value={newForm.contactEmail}
              onChange={(e) => setNewForm({ ...newForm, contactEmail: e.target.value })}
            />
          </div>
          <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Create Collection Point'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Stock Modal */}
      <Modal
        open={Boolean(stockTarget)}
        title={`Update Stock — ${stockTarget?.name || ''}`}
        subtitle={`Current available: ${stockTarget?.availableBlankets ?? 0} blankets, ${stockTarget?.availableJackets ?? 0} jackets`}
        onClose={() => setStockTarget(null)}
      >
        <form onSubmit={handleStockUpdate} className="form-grid">
          <div className="form-field full">
            <label className="form-label">Update Mode</label>
            <select
              className="form-select"
              value={stockForm.mode}
              onChange={(e) => setStockForm({ ...stockForm, mode: e.target.value })}
            >
              <option value="add">Add / Subtract Delta (+/-)</option>
              <option value="set">Set Exact Available Count</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">
              {stockForm.mode === 'add' ? 'Blankets Delta' : 'Exact Available Blankets'}
            </label>
            <input
              className="form-input"
              type="number"
              required
              value={stockForm.blanketsDelta}
              onChange={(e) => setStockForm({ ...stockForm, blanketsDelta: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">
              {stockForm.mode === 'add' ? 'Jackets Delta' : 'Exact Available Jackets'}
            </label>
            <input
              className="form-input"
              type="number"
              required
              value={stockForm.jacketsDelta}
              onChange={(e) => setStockForm({ ...stockForm, jacketsDelta: e.target.value })}
            />
          </div>
          <div className="form-field full">
            <label className="form-label">Audit Note</label>
            <input
              className="form-input"
              placeholder="Reason for stock change"
              value={stockForm.note}
              onChange={(e) => setStockForm({ ...stockForm, note: e.target.value })}
            />
          </div>
          <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setStockTarget(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Updating...' : 'Apply Atomic Update'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
