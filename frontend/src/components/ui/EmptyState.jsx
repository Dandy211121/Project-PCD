import React from 'react';
import styles from './EmptyState.module.css';

export function EmptyState({
  title = 'Tidak ada data ditemukan',
  description = 'Ubah filter atau kata kunci pencarian untuk menampilkan hasil inspeksi.',
  action,
}) {
  return (
    <div className={styles.empty}>
      <svg width="72" height="56" viewBox="0 0 72 56" fill="none" aria-hidden="true">
        <rect x="6" y="8" width="60" height="40" rx="6" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d="M18 34 L28 24 L36 31 L46 21 L54 29" stroke="var(--text-muted)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24" cy="20" r="3" stroke="var(--text-muted)" strokeWidth="1.5" />
      </svg>
      <p className={styles.title}>{title}</p>
      <p className={styles.desc}>{description}</p>
      {action}
    </div>
  );
}
