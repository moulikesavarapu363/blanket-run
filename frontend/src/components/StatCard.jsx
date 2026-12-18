import React from 'react';
import { Icon } from './Icons.jsx';

export function StatCard({ label, value, subtitle, icon = 'dashboard', accent = 'blue' }) {
  const palette = {
    blue: { bg: '#EFF6FF', color: '#2563EB' },
    navy: { bg: '#E2E8F0', color: '#0F172A' },
    green: { bg: '#ECFDF5', color: '#059669' },
    amber: { bg: '#FFFBEB', color: '#D97706' }
  }[accent] || { bg: '#EFF6FF', color: '#2563EB' };

  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className="stat-icon" style={{ background: palette.bg, color: palette.color }}>
          <Icon name={icon} size={17} />
        </span>
      </div>
      <div className="stat-value">{value}</div>
      {subtitle && <div className="stat-sub">{subtitle}</div>}
    </div>
  );
}
