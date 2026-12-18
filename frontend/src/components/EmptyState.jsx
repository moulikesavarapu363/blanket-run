import React from 'react';
import { Icon } from './Icons.jsx';

export function EmptyState({ icon = 'blanket', title, description, action = null }) {
  return (
    <div
      style={{
        padding: '38px 20px',
        textAlign: 'center',
        border: '1px dashed var(--border-strong)',
        borderRadius: '12px',
        background: '#F8FAFC'
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          background: '#EFF6FF',
          color: '#2563EB',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 12
        }}
      >
        <Icon name={icon} size={20} />
      </div>
      <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-primary)' }}>{title}</div>
      <p style={{ margin: '6px auto 0', maxWidth: 420, fontSize: 13.5, color: 'var(--text-muted)' }}>
        {description}
      </p>
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}
