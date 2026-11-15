import React from 'react';
import { SEVERITY_META } from '../../data/mockData';
import { IconSeverity } from './Icons';
import styles from './Badge.module.css';

export function SeverityBadge({ severity, className = '' }) {
  const meta = SEVERITY_META[severity] || SEVERITY_META.ringan;
  return (
    <span
      className={`${styles.badge} ${styles[meta.key]} ${className}`}
      aria-label={`Tingkat keparahan: ${meta.label}`}
    >
      <IconSeverity severity={meta.key} size={12} />
      <span>{meta.label}</span>
    </span>
  );
}

export function StatusBadge({ status, className = '' }) {
  const tone =
    status === 'Selesai'
      ? 'ringan'
      : status === 'Ditinjau'
        ? 'accent'
        : 'neutral';
  return (
    <span className={`${styles.badge} ${styles[tone]} ${className}`}>
      {status}
    </span>
  );
}
