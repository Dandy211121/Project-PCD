/**
 * Halaman Riwayat Pemeriksaan: menampilkan daftar seluruh inspeksi tersimpan
 * dengan fitur pencarian teks, filter kondisi/keparahan/jenis/rentang tanggal,
 * pengurutan multi-kriteria, dan ekspor hasil terfilter ke file CSV.
 */
import React, { useMemo, useState } from 'react';
import { downloadInspectionsCsv, getImageUrl } from '../services/api';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { IconSearch } from '../components/ui/Icons';
import {
  SEVERITY_RANK,
  STRUCTURE_CATEGORIES,
  conditionLabel,
  isCrack,
  needsCheck,
} from '../utils/severity';
import styles from './RiwayatPage.module.css';

export function RiwayatPage({ inspections = [], isLoading = false, onOpen, onGoUpload }) {
  // State seluruh kontrol pencarian, filter, dan pengurutan
  const [query, setQuery] = useState('');
  const [condFilter, setCondFilter] = useState('all'); // all | crack | normal | check
  const [sevFilter, setSevFilter] = useState('all'); // all | kritis | berat | sedang | ringan
  const [catFilter, setCatFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // newest | oldest | severity | size | name

  // Terapkan filter dan pengurutan secara reaktif setiap kali data atau kriteria berubah
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = inspections.filter((r) => {
      if (q) {
        const hay = `${r.structure} ${r.category} ${r.inspector || ''} ${r.date} ${r.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (condFilter === 'crack' && !isCrack(r)) return false;
      if (condFilter === 'normal' && (isCrack(r) || needsCheck(r))) return false;
      if (condFilter === 'check' && !needsCheck(r)) return false;
      if (sevFilter !== 'all' && (!isCrack(r) || r.severity !== sevFilter)) return false;
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      const d = r.date || (r.created_at || '').slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'oldest') return (a.created_at || '').localeCompare(b.created_at || '');
      if (sortBy === 'severity') {
        const ra = isCrack(a) ? SEVERITY_RANK[a.severity] || 0 : 0;
        const rb = isCrack(b) ? SEVERITY_RANK[b.severity] || 0 : 0;
        if (rb !== ra) return rb - ra;
        return (b.crack_ratio || 0) - (a.crack_ratio || 0);
      }
      if (sortBy === 'size') {
        return (b.crack_ratio || 0) - (a.crack_ratio || 0);
      }
      if (sortBy === 'name') return (a.structure || '').localeCompare(b.structure || '');
      return (b.created_at || '').localeCompare(a.created_at || '');
    });
  }, [inspections, query, condFilter, sevFilter, catFilter, dateFrom, dateTo, sortBy]);

  // Menandai apakah ada minimal satu filter aktif (untuk menampilkan tombol Reset)
  const hasFilters =
    Boolean(query.trim()) ||
    condFilter !== 'all' ||
    sevFilter !== 'all' ||
    catFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  /** Mengembalikan seluruh filter dan urutan ke pengaturan awal. */
  const resetFilters = () => {
    setQuery('');
    setCondFilter('all');
    setSevFilter('all');
    setCatFilter('all');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
  };

  return (
    <div>
      {/* Header halaman dengan tombol ekspor CSV (mengikuti filter aktif) & unggah baru */}
      <div className="page-head">
        <div>
          <h1 className="page-title">Riwayat</h1>
          <p className="page-sub">
            Menampilkan {rows.length} dari {inspections.length} pemeriksaan tersimpan.
          </p>
        </div>
        <div className={styles.headActions}>
          {rows.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => downloadInspectionsCsv(rows, `riwayat-strukturscan-${rows.length}.csv`)}
            >
              Unduh CSV ({rows.length})
            </Button>
          )}
          <Button variant="primary" onClick={onGoUpload}>
            Unggah foto baru
          </Button>
        </div>
      </div>

      <Card className={styles.panel}>
        {/* Toolbar pencarian, dropdown filter, rentang tanggal, dan pengurutan */}
        {inspections.length > 0 && (
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <span className={styles.searchIcon}>
                <IconSearch size={15} />
              </span>
              <input
                type="search"
                className={`input ${styles.searchInput}`}
                placeholder="Cari lokasi, inspektur, tanggal, atau ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Cari riwayat"
              />
            </div>

            <div className={styles.filters}>
              <select
                className="input"
                value={condFilter}
                onChange={(e) => setCondFilter(e.target.value)}
                aria-label="Filter kondisi"
              >
                <option value="all">Semua kondisi</option>
                <option value="crack">Ada retakan</option>
                <option value="normal">Normal</option>
                <option value="check">Perlu dicek</option>
              </select>

              <select
                className="input"
                value={sevFilter}
                onChange={(e) => setSevFilter(e.target.value)}
                aria-label="Filter tingkat keparahan"
              >
                <option value="all">Semua keparahan</option>
                <option value="kritis">Kritis</option>
                <option value="berat">Berat</option>
                <option value="sedang">Sedang</option>
                <option value="ringan">Ringan</option>
              </select>

              <select
                className="input"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                aria-label="Filter jenis struktur"
              >
                <option value="all">Semua jenis</option>
                {STRUCTURE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <input
                type="date"
                className="input"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Dari tanggal"
                title="Dari tanggal"
              />
              <input
                type="date"
                className="input"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Sampai tanggal"
                title="Sampai tanggal"
              />

              <select
                className="input"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Urutkan"
              >
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
                <option value="severity">Keparahan tertinggi</option>
                <option value="size">Retakan terbesar</option>
                <option value="name">Nama A–Z</option>
              </select>

              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  Reset
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Daftar item riwayat inspeksi atau pesan loading/kosong */}
        {isLoading ? (
          <p className={styles.loading}>Memuat riwayat...</p>
        ) : rows.length === 0 ? (
          <EmptyState
            title={inspections.length === 0 ? 'Belum ada riwayat' : 'Tidak ditemukan'}
            description={
              inspections.length === 0
                ? 'Foto yang sudah diperiksa akan muncul di sini.'
                : 'Tidak ada data yang cocok dengan filter atau kata kunci.'
            }
            action={
              inspections.length === 0 ? (
                <Button variant="primary" size="sm" onClick={onGoUpload}>
                  Unggah foto
                </Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset filter
                </Button>
              )
            }
          />
        ) : (
          <ul className={styles.list}>
            {rows.map((item) => (
              <li key={item.id}>
                <button type="button" className={styles.item} onClick={() => onOpen(item.id)}>
                  <span className={styles.thumbFrame}>
                    <img
                      src={getImageUrl(item.image_url)}
                      alt=""
                      className={styles.thumb}
                      loading="lazy"
                    />
                  </span>
                  <span className={styles.main}>
                    <span className={styles.name}>{item.structure}</span>
                    <span className={styles.meta}>
                      {item.category}
                      {item.inspector && item.inspector !== '-' ? ` · ${item.inspector}` : ''}
                      {' · '}
                      <span className="mono-num">{item.created_at}</span>
                      {item.crack_count > 1 ? ` · ${item.crack_count} retakan` : ''}
                    </span>
                  </span>
                  <span className={styles.side}>
                    <span className={styles.condition}>{conditionLabel(item)}</span>
                    {!needsCheck(item) && (
                      <SeverityBadge severity={item.severity} predictedClass={item.predicted_class} />
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
