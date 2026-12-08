/**
 * Kerangka tata letak utama aplikasi (AppShell): menggabungkan Sidebar navigasi,
 * Topbar untuk layar kecil, banner peringatan saat backend offline, dan area konten halaman.
 */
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
  const [collapsed, setCollapsed] = useState(false);   // status sidebar diciutkan pada desktop
  const [mobileOpen, setMobileOpen] = useState(false); // status drawer menu pada layar mobile
  const mainRef = useRef(null);

  // Tombol Escape menutup menu navigasi di layar kecil
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  // Setiap berpindah halaman, kembalikan posisi scroll ke paling atas
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activePage]);

  return (
    <div className={styles.shell}>
      {/* Tautan aksesibilitas keyboard untuk langsung melompat ke konten utama */}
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

      {/* Menu navigasi samping (Sidebar) */}
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        backendOnline={backendOnline}
      />

      {/* Latar gelap semi-transparan di belakang drawer saat menu mobile terbuka */}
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
          {/* Banner petunjuk jika server backend FastAPI belum dijalankan */}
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
