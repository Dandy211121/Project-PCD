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
          {t.type === 'success' && (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--sev-ringan)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" opacity="0.3" />
              <path d="M8 12.5 L11 15.5 L16.5 9.5" className={styles.checkPath} />
            </svg>
          )}
          {t.type === 'error' && (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--sev-kritis)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <line x1="9" y1="9" x2="15" y2="15" />
            </svg>
          )}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
