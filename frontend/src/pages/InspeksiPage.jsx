import React, { useMemo, useState } from 'react';
import { SEVERITY_META } from '../data/mockData';
import { deleteInspection, updateInspection } from '../services/api';
import { EditInspectionModal } from '../components/EditInspectionModal';
import { SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/EmptyState';
import { IconSearch, IconSort } from '../components/ui/Icons';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import styles from './InspeksiPage.module.css';

const PAGE_SIZE = 7;

export function InspeksiPage({
  inspections = [],
  isLoading = false,
  globalSearch = '',
  onOpenInspection,
  onGoUpload,
  onDataChanged,
  onNotify,
}) {
  const [localSearch, setLocalSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('semua');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [sortBy, setSortBy] = useState({ key: 'created_at', dir: 'desc' });
  const [page, setPage] = useState(1);

  const [editingItem, setEditingItem] = useState(null);
  const [deletingItem, setDeletingItem] = useState(null);
  const [busy, setBusy] = useState(false);

  const combinedQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredAndSorted = useMemo(() => {
    const filtered = inspections.filter((row) => {
      if (severityFilter !== 'semua' && row.severity !== severityFilter) {
        return false;
      }
      if (statusFilter !== 'semua' && row.status !== statusFilter) {
        return false;
      }
      if (combinedQuery) {
        const hay = `${row.id} ${row.structure} ${row.category} ${row.predicted_class} ${row.inspector}`.toLowerCase();
        if (!hay.includes(combinedQuery)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const mul = sortBy.dir === 'asc' ? 1 : -1;
      if (sortBy.key === 'severity') {
        return (
          ((SEVERITY_META[a.severity]?.priority || 0) -
            (SEVERITY_META[b.severity]?.priority || 0)) *
          mul
        );
      }
      if (sortBy.key === 'confidence') {
        return (a.confidence - b.confidence) * mul;
      }
      return String(a[sortBy.key] || '').localeCompare(String(b[sortBy.key] || '')) * mul;
    });
  }, [inspections, severityFilter, statusFilter, combinedQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const toggleSort = (key) => {
    setSortBy((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc',
    }));
  };

  const resetFilters = () => {
    setLocalSearch('');
    setSeverityFilter('semua');
    setStatusFilter('semua');
    setPage(1);
  };

  const handleSaveEdit = async (payload) => {
    if (!editingItem) return;
    const targetId = editingItem.id;
    setBusy(true);
    try {
      await updateInspection(targetId, payload);
      await onDataChanged?.();
      onNotify?.('success', `Inspeksi ${targetId} berhasil diperbarui.`);
      setEditingItem(null);
      onOpenInspection?.(targetId);
    } catch (err) {
      onNotify?.('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setBusy(true);
    try {
      await deleteInspection(deletingItem.id);
      await onDataChanged?.();
      onNotify?.('success', `Inspeksi ${deletingItem.id} berhasil dihapus.`);
      setDeletingItem(null);
    } catch (err) {
      onNotify?.('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Daftar Inspeksi Struktur</h1>
          <p className={styles.subtitle}>
            Kelola riwayat hasil prediksi ResNet-18 di SQLite (Tambah, Lihat, Edit, Hapus)
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onGoUpload}>
          + Unggah Gambar Baru
        </Button>
      </div>

      <Card>
        <div className={styles.controls}>
          <div className={styles.filterRow}>
            <div className={styles.chipGroup} role="group" aria-label="Filter keparahan">
              <span className={styles.groupLabel}>Keparahan:</span>
              {['semua', 'ringan', 'sedang', 'berat', 'kritis'].map((sev) => (
                <Chip
                  key={sev}
                  active={severityFilter === sev}
                  onClick={() => {
                    setSeverityFilter(sev);
                    setPage(1);
                  }}
                >
                  {sev === 'semua' ? 'Semua' : SEVERITY_META[sev].label}
                </Chip>
              ))}
            </div>

            <div className={styles.localSearch}>
              <span className={styles.localSearchIcon}>
                <IconSearch size={14} />
              </span>
              <input
                type="search"
                className={styles.localInput}
                placeholder="Filter tabel..."
                value={localSearch}
                onChange={(e) => {
                  setLocalSearch(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter baris inspeksi"
              />
            </div>
          </div>

          <div className={styles.chipGroup} role="group" aria-label="Filter status">
            <span className={styles.groupLabel}>Status:</span>
            {['semua', 'Baru', 'Ditinjau', 'Selesai'].map((st) => (
              <Chip
                key={st}
                active={statusFilter === st}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
              >
                {st === 'semua' ? 'Semua' : st}
              </Chip>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px 0' }}>
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} height={42} />
            ))}
          </div>
        ) : pageRows.length === 0 ? (
          <EmptyState
            title={inspections.length === 0 ? 'Belum ada riwayat inspeksi' : 'Tidak ada data cocok'}
            description={
              inspections.length === 0
                ? 'Unggah foto retakan di menu Upload & Analisis untuk mengisi database SQLite.'
                : 'Ubah filter atau kata kunci pencarian.'
            }
            action={
              inspections.length === 0 ? (
                <Button variant="primary" size="sm" onClick={onGoUpload}>
                  Unggah Gambar Pertama
                </Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset Filter
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>
                      <button type="button" className={styles.sortBtn} onClick={() => toggleSort('id')}>
                        ID
                        <IconSort direction={sortBy.key === 'id' ? sortBy.dir : 'none'} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className={styles.sortBtn} onClick={() => toggleSort('structure')}>
                        Struktur / Lokasi
                        <IconSort direction={sortBy.key === 'structure' ? sortBy.dir : 'none'} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className={styles.sortBtn} onClick={() => toggleSort('date')}>
                        Tanggal
                        <IconSort direction={sortBy.key === 'date' ? sortBy.dir : 'none'} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className={styles.sortBtn} onClick={() => toggleSort('predicted_class')}>
                        Hasil Kelas
                        <IconSort direction={sortBy.key === 'predicted_class' ? sortBy.dir : 'none'} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className={styles.sortBtn} onClick={() => toggleSort('severity')}>
                        Keparahan
                        <IconSort direction={sortBy.key === 'severity' ? sortBy.dir : 'none'} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className={styles.sortBtn} onClick={() => toggleSort('confidence')}>
                        Confidence
                        <IconSort direction={sortBy.key === 'confidence' ? sortBy.dir : 'none'} />
                      </button>
                    </th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row, index) => (
                    <tr
                      key={row.id}
                      className={`${styles.row} ${index < 10 ? styles.rowCascade : ''}`}
                      style={index < 10 ? { animationDelay: `${index * 25}ms` } : undefined}
                      onClick={() => onOpenInspection(row.id)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenInspection(row.id);
                        }
                      }}
                    >
                      <td className={`${styles.idCell} mono-num`}>{row.id}</td>
                      <td>
                        <div className={styles.structName}>{row.structure}</div>
                        <div className={styles.structCat}>
                          {row.category} · {row.inspector}
                        </div>
                      </td>
                      <td className="mono-num">{row.date}</td>
                      <td style={{ fontWeight: 600 }}>{row.predicted_class}</td>
                      <td>
                        <SeverityBadge severity={row.severity} predictedClass={row.predicted_class} />
                      </td>
                      <td className="mono-num">{(row.confidence * 100).toFixed(1)}%</td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td
                        style={{ textAlign: 'right', whiteSpace: 'nowrap' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setEditingItem(row)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            style={{ color: 'var(--sev-kritis-text)' }}
                            onClick={() => setDeletingItem(row)}
                          >
                            Hapus
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.pagination}>
              <span>
                Menampilkan <strong className="mono-num">{pageRows.length}</strong> dari{' '}
                <strong className="mono-num">{filteredAndSorted.length}</strong> inspeksi
              </span>
              <div className={styles.pageBtns}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <span className="mono-num">
                  Hal {safePage} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <EditInspectionModal
        inspection={editingItem}
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveEdit}
        saving={busy}
      />

      <Modal
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        title={`Hapus Inspeksi ${deletingItem?.id || ''}?`}
      >
        <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginBottom: 'var(--space-5)' }}>
          Data inspeksi <strong>{deletingItem?.structure}</strong> beserta foto yang tersimpan akan dihapus permanen dari database SQLite.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="ghost" onClick={() => setDeletingItem(null)}>
            Batal
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            style={{ backgroundColor: 'var(--sev-kritis)', borderColor: 'var(--sev-kritis)' }}
            onClick={handleConfirmDelete}
          >
            {busy ? 'Menghapus...' : 'Ya, Hapus'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
