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
  { id: 'overview', label: 'Ringkasan', icon: IconOverview },
  { id: 'inspeksi', label: 'Inspeksi', icon: IconInspeksi },
  { id: 'detail', label: 'Detail inspeksi', icon: IconDetail },
  { id: 'upload', label: 'Unggah & analisis', icon: IconUpload },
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
  const statusLabel =
    backendOnline === true
      ? 'Model aktif'
      : backendOnline === false
        ? 'Backend offline'
        : 'Menghubungkan';
  const statusDetail =
    backendOnline === true
      ? 'ResNet-18 · port 8000'
      : backendOnline === false
        ? 'Jalankan uvicorn di port 8000'
        : 'Memeriksa koneksi';

  return (
    <aside
      className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''} ${mobileOpen ? styles.mobileOpen : ''}`}
      aria-label="Navigasi utama"
    >
      <div>
        <div className={styles.brandRow}>
          <div className={styles.brand}>
            <div className={styles.logoBox} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
                <path d="M4 20 10 11l4 4 6-10" />
                <path d="M10 11l1-5" />
              </svg>
            </div>
            <div className={styles.brandText}>
              <span className={styles.brandName}>StrukturScan</span>
              <span className={styles.brandSub}>Inspeksi retakan</span>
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
                  <Icon size={17} />
                </span>
                <span className={styles.navLabel}>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className={styles.footer} title={`${statusLabel}: ${statusDetail}`}>
        <span
          className={`${styles.statusDot} ${
            backendOnline === true ? styles.online : backendOnline === false ? styles.offline : ''
          }`}
          aria-hidden="true"
        />
        <div className={styles.statusInfo}>
          <span className={styles.statusTitle}>{statusLabel}</span>
          <span className={styles.statusSub}>{statusDetail}</span>
        </div>
      </div>
    </aside>
  );
}
