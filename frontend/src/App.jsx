import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Toast';
import { HasilPage } from './pages/HasilPage';
import { LaporanPage } from './pages/LaporanPage';
import { RingkasanPage } from './pages/RingkasanPage';
import { RiwayatPage } from './pages/RiwayatPage';
import { UploadPage } from './pages/UploadPage';
import { checkBackendHealth, fetchInspections } from './services/api';

const PAGES = ['ringkasan', 'upload', 'hasil', 'laporan', 'riwayat'];
const PAGE_TITLES = {
  ringkasan: 'Ringkasan',
  upload: 'Unggah foto',
  hasil: 'Hasil',
  laporan: 'Laporan',
  riwayat: 'Riwayat',
};

/** Halaman aktif disimpan di URL (#/hasil/INS-...) agar refresh dan tombol Kembali bekerja. */
function parseHash() {
  const [page, id] = window.location.hash.replace(/^#\/?/, '').split('/');
  return {
    page: PAGES.includes(page) ? page : 'upload',
    id: id ? decodeURIComponent(id) : null,
  };
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [toasts, setToasts] = useState([]);
  const [backendOnline, setBackendOnline] = useState(null);
  const [inspections, setInspections] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  const activePage = route.page;
  const selectedId = route.id;

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.title = `${PAGE_TITLES[activePage]} · StrukturScan`;
  }, [activePage]);

  const navigate = useCallback((page, id = null) => {
    const next = id ? `#/${page}/${encodeURIComponent(id)}` : `#/${page}`;
    if (window.location.hash !== next) window.location.hash = next;
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const listRes = await fetchInspections();
      setInspections(listRes?.items || []);
    } catch {
      // Status server ditampilkan lewat indikator di sidebar
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let wasOnline = false;
    const ping = async () => {
      try {
        const res = await checkBackendHealth();
        if (!active) return;
        const online = Boolean(res?.model_loaded);
        setBackendOnline(online);
        // Muat data saat pertama terhubung (atau setelah server menyala kembali)
        if (online && !wasOnline) refreshData();
        wasOnline = online;
      } catch {
        if (!active) return;
        setBackendOnline(false);
        setLoadingData(false);
        wasOnline = false;
      }
    };
    ping();
    const interval = setInterval(ping, 12000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [refreshData]);

  const notify = useCallback((type, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Hasil yang dipilih; bila belum memilih, pakai hasil terbaru
  const selected = useMemo(
    () => inspections.find((item) => item.id === selectedId) || inspections[0] || null,
    [inspections, selectedId]
  );

  const openResult = useCallback((id) => navigate('hasil', id), [navigate]);

  // Menu samping: Hasil dan Laporan tetap membawa hasil yang sedang dipilih
  const handleNavigate = useCallback(
    (page) => navigate(page, page === 'hasil' || page === 'laporan' ? selected?.id : null),
    [navigate, selected]
  );

  const renderPage = (page) => {
    switch (page) {
      case 'ringkasan':
        return (
          <RingkasanPage
            inspections={inspections}
            isLoading={loadingData}
            onOpen={openResult}
            onGoUpload={() => navigate('upload')}
            onGoRiwayat={() => navigate('riwayat')}
          />
        );
      case 'hasil':
        return (
          <HasilPage
            inspection={selected}
            inspections={inspections}
            onOpen={openResult}
            onGoUpload={() => navigate('upload')}
            onGoReport={() => navigate('laporan', selected?.id)}
            onUpdated={refreshData}
            onDeleted={async () => {
              await refreshData();
              navigate('riwayat');
            }}
            onNotify={notify}
          />
        );
      case 'laporan':
        return (
          <LaporanPage
            inspections={inspections}
            inspection={selected}
            onSelect={(id) => navigate('laporan', id)}
            onGoUpload={() => navigate('upload')}
          />
        );
      case 'riwayat':
        return (
          <RiwayatPage
            inspections={inspections}
            isLoading={loadingData}
            onOpen={openResult}
            onGoUpload={() => navigate('upload')}
          />
        );
      case 'upload':
      default:
        return (
          <UploadPage
            onUploaded={async (id) => {
              await refreshData();
              if (id) openResult(id);
            }}
            onBatchDone={refreshData}
            onOpen={openResult}
            onNotify={notify}
          />
        );
    }
  };

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={handleNavigate}
        backendOnline={backendOnline}
        renderPage={renderPage}
      />
      <ToastContainer toasts={toasts} />
    </>
  );
}
