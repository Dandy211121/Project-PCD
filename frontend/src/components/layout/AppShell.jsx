import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import styles from './AppShell.module.css';

export function AppShell({
  activePage,
  onNavigate,
  searchQuery,
  onSearchChange,
  dateRange,
  onDateRangeChange,
  backendOnline,
  renderPage,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className={styles.shell}>
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        backendOnline={backendOnline}
      />

      {mobileOpen && (
        <div
          className={styles.mobileBackdrop}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className={`${styles.mainWrap} ${collapsed ? styles.mainWrapCollapsed : ''}`}>
        <Topbar
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          dateRange={dateRange}
          onDateRangeChange={onDateRangeChange}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />

        <main className={styles.content}>
          {backendOnline === false && (
            <div className={styles.offlineBanner} role="status">
              <strong>Backend belum aktif.</strong>
              <span>
                Jalankan <code>uvicorn main:app --reload --port 8000</code> di folder{' '}
                <code>Backend/</code> untuk mengaktifkan prediksi ResNet-18 dan database SQLite.
              </span>
            </div>
          )}
          {renderPage(activePage)}
        </main>
      </div>
    </div>
  );
}
