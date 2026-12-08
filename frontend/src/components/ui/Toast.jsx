/**
 * Komponen wadah notifikasi melayang (ToastContainer) untuk menampilkan pesan
 * sukses maupun error singkat secara non-intrusif (aksesibel via aria-live).
 */
import React from 'react';
import styles from './Toast.module.css';

export function ToastContainer({ toasts }) {
  if (!toasts.length) return null;

  return (
    <div className={styles.stack} aria-live="polite" aria-atomic="true">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`${styles.toast} ${t.type === 'error' ? styles.error : t.type === 'success' ? styles.success : ''}`}
          role="status"
        >
          {/* Ikon centang hijau untuk notifikasi sukses */}
          {t.type === 'success' && (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7fd39f" strokeWidth="2.4" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
              <path d="M5 12.5 L10 17.5 L19 7.5" className={styles.checkPath} />
            </svg>
          )}
          {/* Ikon silang merah untuk notifikasi error */}
          {t.type === 'error' && (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff8f8a" strokeWidth="2.4" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          )}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
