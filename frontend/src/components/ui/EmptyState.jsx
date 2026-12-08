/**
 * Komponen tampilan keadaan kosong (EmptyState) saat belum ada data inspeksi
 * atau ketika hasil pencarian/filter tidak menemukan kecocokan.
 */
import React from 'react';
import styles from './EmptyState.module.css';

export function EmptyState({
  title = 'Tidak ada data ditemukan',
  description = 'Ubah filter atau kata kunci pencarian untuk menampilkan hasil inspeksi.',
  action,
}) {
  return (
    <div className={styles.empty}>
      {/* Ilustrasi bingkai gambar sederhana */}
      <svg width="56" height="40" viewBox="0 0 56 40" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="54" height="38" stroke="var(--border-strong)" strokeWidth="1.5" />
        <path d="M10 30 20 19l6 6 8-12 12 14" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="square" />
      </svg>
      <p className={styles.title}>{title}</p>
      <p className={styles.desc}>{description}</p>
      {/* Slot opsional untuk tombol aksi lanjutan (mis. "Unggah foto" atau "Reset filter") */}
      {action}
    </div>
  );
}
