/**
 * Komponen Sidebar navigasi utama StrukturScan: menampilkan logo merek,
 * tombol ciutkan/perluas sidebar, daftar menu 5 halaman, dan indikator status server backend.
 */
import React from 'react';
import {
  IconChevronLeft,
  IconDetail,
  IconInspeksi,
  IconLaporan,
  IconRingkasan,
  IconUpload,
} from '../ui/Icons';
import styles from './Sidebar.module.css';

// Daftar menu navigasi aplikasi beserta ikon masing-masing
const NAV_ITEMS = [
  { id: 'ringkasan', label: 'Ringkasan', icon: IconRingkasan },
  { id: 'upload', label: 'Unggah', icon: IconUpload },
  { id: 'hasil', label: 'Hasil', icon: IconDetail },
  { id: 'laporan', label: 'Laporan', icon: IconLaporan },
  { id: 'riwayat', label: 'Riwayat', icon: IconInspeksi },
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
  // Tentukan teks status koneksi server backend pada bagian bawah sidebar
  const statusLabel =
    backendOnline === true
      ? 'Siap digunakan'
      : backendOnline === false
        ? 'Server belum aktif'
        : 'Menghubungkan';
  const statusDetail =
    backendOnline === true
      ? 'Server terhubung'
      : backendOnline === false
        ? 'Jalankan server backend'
        : 'Memeriksa koneksi';

  return (
    <aside
      id="navigasi-utama"
      className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''} ${mobileOpen ? styles.mobileOpen : ''}`}
      aria-label="Navigasi utama"
    >
      <div>
        {/* Baris identitas merek & tombol toggle lebar sidebar */}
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

        {/* Daftar tombol navigasi halaman */}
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

      {/* Indikator status koneksi ke API backend & kesiapan model AI */}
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
