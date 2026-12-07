import React, { useEffect, useRef, useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import styles from './AppShell.module.css';

export function AppShell({
  activePage,
  onNavigate,
  backendOnline,
  renderPage,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef(null);

  // Escape menutup menu di layar kecil
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  // Pindah halaman: fokus ke konten dan gulir ke atas
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activePage]);

  return (
    <div className={styles.shell}>
      <a
        href="#konten"
        className={styles.skip}
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Lewati ke konten
      </a>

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
        <Topbar menuOpen={mobileOpen} onOpenMobileMenu={() => setMobileOpen(true)} />

        <main id="konten" ref={mainRef} tabIndex={-1} className={styles.content}>
          {backendOnline === false && (
            <div className={styles.offlineBanner} role="status">
              <strong>Server belum aktif.</strong>
              <span>
                Jalankan <code>uvicorn main:app --reload --port 8000</code> di folder{' '}
                <code>Backend</code>, lalu tunggu beberapa detik.
              </span>
            </div>
          )}
          {renderPage(activePage)}
        </main>
      </div>
    </div>
  );
}
