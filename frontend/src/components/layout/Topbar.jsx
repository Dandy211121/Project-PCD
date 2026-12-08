/**
 * Komponen bar atas (Topbar) khusus tampilan layar kecil/mobile
 * yang menyediakan tombol hamburger untuk membuka drawer Sidebar.
 */
import React from 'react';
import styles from './Topbar.module.css';

/** Bar atas hanya muncul di layar kecil, untuk membuka menu navigasi. */
export function Topbar({ onOpenMobileMenu, menuOpen = false }) {
  return (
    <header className={styles.topbar}>
      <button
        type="button"
        className={styles.menuBtn}
        onClick={onOpenMobileMenu}
        aria-label="Buka menu navigasi"
        aria-expanded={menuOpen}
        aria-controls="navigasi-utama"
      >
        {/* Ikon garis tiga (hamburger menu) */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>
      <span className={styles.title}>StrukturScan</span>
    </header>
  );
}
