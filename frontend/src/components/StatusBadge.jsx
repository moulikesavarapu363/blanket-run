import React from 'react';

export function DeliveryStatusBadge({ status }) {
  const map = {
    PENDING: 'badge-neutral',
    CLAIMED: 'badge-blue',
    'PICKED UP': 'badge-warning',
    'IN TRANSIT': 'badge-warning',
    DELIVERED: 'badge-success'
  };
  return <span className={`badge ${map[status] || 'badge-neutral'}`}>{status}</span>;
}

export function PriorityBadge({ priority }) {
  const map = {
    CRITICAL: 'badge-danger',
    HIGH: 'badge-warning',
    MEDIUM: 'badge-blue',
    LOW: 'badge-neutral'
  };
  return <span className={`badge ${map[priority] || 'badge-neutral'}`}>{priority}</span>;
}

export function RequestStatusBadge({ status }) {
  const map = {
    OPEN: 'badge-warning',
    PARTIALLY_CLAIMED: 'badge-blue',
    FULFILLED: 'badge-success'
  };
  const labels = {
    OPEN: 'OPEN',
    PARTIALLY_CLAIMED: 'PARTIALLY CLAIMED',
    FULFILLED: 'FULFILLED'
  };
  return <span className={`badge ${map[status] || 'badge-neutral'}`}>{labels[status] || status}</span>;
}
