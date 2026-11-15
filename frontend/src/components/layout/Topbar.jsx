import React from 'react';
import { IconMoon, IconSearch, IconSun } from '../ui/Icons';
import styles from './Topbar.module.css';

export function Topbar({
  searchQuery,
  onSearchChange,
  dateRange,
  onDateRangeChange,
  theme,
  onToggleTheme,
  onOpenMobileMenu,
}) {
  return (
    <header className={styles.topbar}>
      <div className={styles.left}>
        <button
          type="button"
          className={styles.menuBtn}
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <div className={styles.searchBox}>
          <span className={styles.searchIcon}>
            <IconSearch size={15} />
          </span>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Cari ID inspeksi atau lokasi struktur..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Cari inspeksi atau lokasi"
          />
        </div>
      </div>

      <div className={styles.right}>
        <select
          className={styles.dateSelect}
          value={dateRange}
          onChange={(e) => onDateRangeChange(e.target.value)}
          aria-label="Filter rentang tanggal"
        >
          <option value="7d">7 Hari Terakhir</option>
          <option value="30d">30 Hari Terakhir</option>
          <option value="90d">90 Hari Terakhir</option>
          <option value="all">Semua Periode</option>
        </select>

        <button
          type="button"
          className={styles.themeBtn}
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
          title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
        >
          {theme === 'dark' ? <IconSun size={17} /> : <IconMoon size={17} />}
        </button>
      </div>
    </header>
  );
}
