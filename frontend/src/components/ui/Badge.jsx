import React from 'react';
import { SEVERITY_META } from '../../data/mockData';
import styles from './Badge.module.css';

/* Keparahan ditulis sebagai meter 4 batang: jumlah batang terisi = tingkat.
   Warna hanya penguat; labelnya selalu ada sebagai teks. */
export function SeverityBadge({ severity, className = '' }) {
  const meta = SEVERITY_META[severity] || SEVERITY_META.ringan;
  return (
    <span
      className={`${styles.severity} ${className}`}
      style={{ '--sev': meta.colorVar, '--sev-text': meta.textVar }}
      aria-label={`Tingkat keparahan: ${meta.label}`}
    >
      <span className={styles.meter} aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <i key={n} className={n <= meta.priority ? styles.on : ''} />
        ))}
      </span>
      <span className={styles.sevLabel}>{meta.label}</span>
    </span>
  );
}

export function StatusBadge({ status, className = '' }) {
  const tone =
    status === 'Selesai' ? 'done' : status === 'Ditinjau' ? 'review' : 'new';
  return (
    <span className={`${styles.status} ${styles[tone]} ${className}`}>
      <span className={styles.statusMark} aria-hidden="true" />
      {status}
    </span>
  );
}
