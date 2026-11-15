import React, { useEffect, useState } from 'react';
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
  theme,
  onToggleTheme,
  backendOnline,
  renderPage,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [displayedPage, setDisplayedPage] = useState(activePage);
  const [transitionStage, setTransitionStage] = useState('enter');

  useEffect(() => {
    if (activePage === displayedPage) return undefined;
    setTransitionStage('exit');
    const timer = setTimeout(() => {
      setDisplayedPage(activePage);
      setTransitionStage('enter');
    }, 150);
    return () => clearTimeout(timer);
  }, [activePage, displayedPage]);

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
          theme={theme}
          onToggleTheme={onToggleTheme}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />

        <main
          className={`${styles.content} ${
            transitionStage === 'exit' ? styles.pageExit : styles.pageEnter
          }`}
        >
          {backendOnline === false && (
            <div className={styles.offlineBanner} role="status">
              <span>
                <strong>Backend belum aktif:</strong> Jalankan{' '}
                <code className="mono-num">uvicorn main:app --reload --port 8000</code> di folder{' '}
                <code className="mono-num">Backend/</code> untuk mengaktifkan prediksi ResNet-18 & SQLite.
              </span>
            </div>
          )}
          {renderPage(displayedPage)}
        </main>
      </div>
    </div>
  );
}
