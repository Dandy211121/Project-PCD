import React from 'react';
import {
  IconChevronLeft,
  IconDetail,
  IconInspeksi,
  IconLaporan,
  IconOverview,
  IconPengaturan,
  IconUpload,
} from '../ui/Icons';
import styles from './Sidebar.module.css';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: IconOverview },
  { id: 'inspeksi', label: 'Inspeksi', icon: IconInspeksi },
  { id: 'detail', label: 'Detail Inspeksi', icon: IconDetail },
  { id: 'upload', label: 'Upload & Analisis', icon: IconUpload },
  { id: 'laporan', label: 'Laporan', icon: IconLaporan },
  { id: 'pengaturan', label: 'Pengaturan', icon: IconPengaturan },
];

export function Sidebar({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  backendOnline = null,
}) {
  return (
    <aside
      className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''} ${mobileOpen ? styles.mobileOpen : ''}`}
      aria-label="Navigasi utama"
    >
      <div>
        <div className={styles.brandRow}>
          <div className={styles.brand}>
            <div className={styles.logoBox} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19L10 11L14 14L20 5" />
                <path d="M10 11L11 6" />
              </svg>
            </div>
            <div className={styles.brandText}>
              <span className={styles.brandName}>StrukturScan</span>
              <span className={styles.brandSub}>Deteksi Retakan</span>
            </div>
          </div>

          <button
            type="button"
            className={styles.collapseBtn}
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            <IconChevronLeft size={14} />
          </button>
        </div>

        <nav className={styles.nav}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`${styles.navItem} ${active ? styles.navItemActive : ''}`}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
              >
                <span className={styles.navIcon}>
                  <Icon size={18} />
                </span>
                <span className={styles.navLabel}>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className={styles.footer}>
        <div
          className={styles.statusCard}
          title={
            backendOnline === true
              ? 'ResNet-18 Backend Terhubung'
              : backendOnline === false
                ? 'Backend belum dijalankan (port 8000)'
                : 'Memeriksa koneksi backend...'
          }
        >
          <span
            className={`${styles.liveDot} motion-disable-reduced`}
            style={
              backendOnline === false
                ? {
                    backgroundColor: 'var(--sev-kritis)',
                    boxShadow: '0 0 0 3px var(--sev-kritis-bg)',
                  }
                : undefined
            }
            aria-hidden="true"
          />
          <div className={styles.statusInfo}>
            <span className={styles.statusTitle}>
              {backendOnline === false ? 'Backend Offline' : 'ResNet-18 Aktif'}
            </span>
            <span className={`${styles.statusSub} mono-num`}>
              {backendOnline === true
                ? 'API :8000 Terhubung'
                : backendOnline === false
                  ? 'Jalankan uvicorn :8000'
                  : 'Menghubungkan...'}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
