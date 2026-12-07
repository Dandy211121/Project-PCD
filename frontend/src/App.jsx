import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Toast';
import { HasilPage } from './pages/HasilPage';
import { LaporanPage } from './pages/LaporanPage';
import { RiwayatPage } from './pages/RiwayatPage';
import { UploadPage } from './pages/UploadPage';
import { checkBackendHealth, fetchInspections } from './services/api';

export default function App() {
  const [activePage, setActivePage] = useState('upload');
  const [selectedId, setSelectedId] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [backendOnline, setBackendOnline] = useState(null);
  const [inspections, setInspections] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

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

  const openResult = useCallback((id) => {
    setSelectedId(id);
    setActivePage('hasil');
  }, []);

  const renderPage = (page) => {
    switch (page) {
      case 'hasil':
        return (
          <HasilPage
            inspection={selected}
            onGoUpload={() => setActivePage('upload')}
            onGoReport={() => setActivePage('laporan')}
            onDeleted={async () => {
              setSelectedId(null);
              await refreshData();
              setActivePage('riwayat');
            }}
            onNotify={notify}
          />
        );
      case 'laporan':
        return (
          <LaporanPage
            inspections={inspections}
            inspection={selected}
            onSelect={setSelectedId}
            onGoUpload={() => setActivePage('upload')}
          />
        );
      case 'riwayat':
        return (
          <RiwayatPage
            inspections={inspections}
            isLoading={loadingData}
            onOpen={openResult}
            onGoUpload={() => setActivePage('upload')}
          />
        );
      case 'upload':
      default:
        return (
          <UploadPage
            onUploaded={async (id) => {
              await refreshData();
              openResult(id);
            }}
            onNotify={notify}
          />
        );
    }
  };

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={setActivePage}
        backendOnline={backendOnline}
        renderPage={renderPage}
      />
      <ToastContainer toasts={toasts} />
    </>
  );
}
