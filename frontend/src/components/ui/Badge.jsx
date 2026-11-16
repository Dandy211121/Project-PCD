import React from 'react';
import { SEVERITY_META } from '../../data/mockData';
import { IconSeverity } from './Icons';
import styles from './Badge.module.css';

export function SeverityBadge({ severity, predictedClass = '', className = '' }) {
  if (predictedClass.toLowerCase().includes('tidak ada retakan') || severity === 'normal') {
    return (
      <span
        className={`${styles.badge} ${styles.ringan} ${className}`}
        aria-label="Kondisi: Normal / Tidak Ada Retakan"
      >
        <IconSeverity severity="ringan" size={12} />
        <span>Normal</span>
      </span>
    );
  }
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
