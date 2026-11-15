import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Toast';
import { DetailInspeksiPage } from './pages/DetailInspeksiPage';
import { InspeksiPage } from './pages/InspeksiPage';
import { LaporanPage } from './pages/LaporanPage';
import { OverviewPage } from './pages/OverviewPage';
import { PengaturanPage } from './pages/PengaturanPage';
import { UploadPage } from './pages/UploadPage';
import {
  checkBackendHealth,
  fetchInspections,
  fetchOverview,
} from './services/api';

export default function App() {
  const [theme, setTheme] = useState('dark');
  const [activePage, setActivePage] = useState('overview');
  const [selectedInspectionId, setSelectedInspectionId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState('30d');
  const [toasts, setToasts] = useState([]);
  const [backendOnline, setBackendOnline] = useState(null);

  const [overview, setOverview] = useState(null);
  const [inspections, setInspections] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const refreshData = useCallback(async () => {
    try {
      const [ov, listRes] = await Promise.all([
        fetchOverview(),
        fetchInspections(),
      ]);
      setOverview(ov);
      const items = listRes?.items || [];
      setInspections(items);
      setSelectedInspectionId((prev) => prev || items[0]?.id || null);
    } catch {
      // Backend offline handled via health indicator
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const ping = async () => {
      try {
        const res = await checkBackendHealth();
        if (active) {
          const online = Boolean(res?.model_loaded);
          setBackendOnline(online);
          if (online) refreshData();
        }
      } catch {
        if (active) {
          setBackendOnline(false);
          setLoadingData(false);
        }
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

  const openInspection = useCallback((id) => {
    setSelectedInspectionId(id);
    setActivePage('detail');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const selectedInspection = useMemo(
    () =>
      inspections.find((item) => item.id === selectedInspectionId) ||
      inspections[0] ||
      null,
    [inspections, selectedInspectionId]
  );

  const renderPage = (page) => {
    switch (page) {
      case 'overview':
        return (
          <OverviewPage
            overview={overview}
            onOpenInspection={openInspection}
            onGoUpload={() => setActivePage('upload')}
          />
        );
      case 'inspeksi':
        return (
          <InspeksiPage
            inspections={inspections}
            isLoading={loadingData}
            globalSearch={searchQuery}
            onOpenInspection={openInspection}
            onGoUpload={() => setActivePage('upload')}
            onDataChanged={refreshData}
            onNotify={notify}
          />
        );
      case 'detail':
        return (
          <DetailInspeksiPage
            inspection={selectedInspection}
            onBack={() => setActivePage('inspeksi')}
            onGoUpload={() => setActivePage('upload')}
            onDataChanged={refreshData}
            onNotify={notify}
          />
        );
      case 'upload':
        return (
          <UploadPage
            onOpenInspection={openInspection}
            onDataChanged={refreshData}
            onNotify={notify}
          />
        );
      case 'laporan':
        return (
          <LaporanPage
            inspections={inspections}
            onGoUpload={() => setActivePage('upload')}
            onNotify={notify}
          />
        );
      case 'pengaturan':
        return (
          <PengaturanPage
            theme={theme}
            onToggleTheme={toggleTheme}
            onNotify={notify}
          />
        );
      default:
        return (
          <OverviewPage
            overview={overview}
            onOpenInspection={openInspection}
            onGoUpload={() => setActivePage('upload')}
          />
        );
    }
  };

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={setActivePage}
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          if (val.trim() && activePage === 'overview') {
            setActivePage('inspeksi');
          }
        }}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        theme={theme}
        onToggleTheme={toggleTheme}
        backendOnline={backendOnline}
        renderPage={renderPage}
      />
      <ToastContainer toasts={toasts} />
    </>
  );
}
