/**
 * Komponen dialog modal (Modal) dengan latar belakang overlay.
 * Mendukung penutupan otomatis lewat tombol Escape maupun klik di luar kotak dialog.
 */
import React, { useEffect } from 'react';
import styles from './Modal.module.css';

export function Modal({ open, onClose, title, children }) {
  // Pasang listener tombol Escape hanya saat modal sedang terbuka
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        // Tutup modal jika pengguna mengklik area latar gelap di luar dialog
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Tutup dialog"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
