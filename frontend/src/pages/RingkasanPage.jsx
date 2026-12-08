/**
 * Halaman Ringkasan (Dashboard): menampilkan statistik menyeluruh dari
 * semua pemeriksaan yang tersimpan — kartu KPI, distribusi keparahan,
 * breakdown per jenis struktur, grafik tren per tanggal, dan daftar prioritas tinggi.
 */
import React, { useMemo } from 'react';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import {
  SEVERITY_META,
  SEVERITY_RANK,
  STRUCTURE_CATEGORIES,
  formatPercent,
  isCrack,
  needsCheck,
} from '../utils/severity';
import styles from './RingkasanPage.module.css';

export function RingkasanPage({ inspections = [], isLoading = false, onOpen, onGoUpload, onGoRiwayat }) {
  // Hitung seluruh metrik agregat (KPI, distribusi keparahan, kategori, tren, dan prioritas)
  const stats = useMemo(() => {
    const total = inspections.length;
    const cracks = inspections.filter((i) => isCrack(i));
    const urgent = cracks.filter((i) => i.severity === 'kritis' || i.severity === 'berat');
    const check = inspections.filter((i) => needsCheck(i));

    // Hitung jumlah inspeksi per tingkat keparahan
    const sevCounts = {
      kritis: 0,
      berat: 0,
      sedang: 0,
      ringan: 0,
      normal: 0,
    };
    for (const item of inspections) {
      if (!isCrack(item)) sevCounts.normal += 1;
      else sevCounts[item.severity] = (sevCounts[item.severity] || 0) + 1;
    }

    // Hitung total foto dan jumlah retak untuk tiap kategori struktur
    const catCounts = STRUCTURE_CATEGORIES.map((cat) => {
      const subset = inspections.filter((i) => i.category === cat);
      const crackSub = subset.filter((i) => isCrack(i)).length;
      return { category: cat, total: subset.length, crack: crackSub };
    });

    // Tren pemeriksaan per tanggal (maksimal 10 tanggal terakhir)
    const byDate = new Map();
    for (const item of inspections) {
      const d = item.date || (item.created_at || '').slice(0, 10) || 'Lainnya';
      const entry = byDate.get(d) || { date: d, crack: 0, normal: 0 };
      if (isCrack(item)) entry.crack += 1;
      else entry.normal += 1;
      byDate.set(d, entry);
    }
    const trend = [...byDate.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-10);

    // Ambil 5 lokasi retak dengan keparahan tertinggi (dan luas area terbesar sebagai tie-breaker)
    const priorityList = [...cracks]
      .sort((a, b) => {
        const rankDiff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
        if (rankDiff !== 0) return rankDiff;
        return (b.crack_ratio || 0) - (a.crack_ratio || 0);
      })
      .slice(0, 5);

    return { total, crackCount: cracks.length, urgentCount: urgent.length, checkCount: check.length, sevCounts, catCounts, trend, priorityList };
  }, [inspections]);

  if (isLoading) {
    return (
      <Card>
        <p className={styles.loading}>Memuat ringkasan pemeriksaan...</p>
      </Card>
    );
  }

  // Tampilan kosong saat belum ada satupun foto yang diperiksa
  if (inspections.length === 0) {
    return (
      <div>
        <div className="page-head">
          <div>
            <h1 className="page-title">Ringkasan</h1>
            <p className="page-sub">Gambaran kondisi seluruh struktur yang sudah diperiksa.</p>
          </div>
        </div>
        <Card>
          <EmptyState
            title="Belum ada data pemeriksaan"
            description="Unggah satu atau beberapa foto struktur terlebih dahulu untuk melihat statistik dan tren retakan."
            action={
              <Button variant="primary" size="sm" onClick={onGoUpload}>
                Unggah foto
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  // Nilai puncak harian untuk menskalakan tinggi batang grafik tren
  const maxTrend = Math.max(1, ...stats.trend.map((t) => t.crack + t.normal));
  const sevBars = [
    { key: 'kritis', label: 'Kritis', color: 'var(--sev-kritis)', count: stats.sevCounts.kritis },
    { key: 'berat', label: 'Berat', color: 'var(--sev-berat)', count: stats.sevCounts.berat },
    { key: 'sedang', label: 'Sedang', color: 'var(--sev-sedang)', count: stats.sevCounts.sedang },
    { key: 'ringan', label: 'Ringan', color: 'var(--sev-ringan)', count: stats.sevCounts.ringan },
    { key: 'normal', label: 'Normal', color: 'var(--border-strong)', count: stats.sevCounts.normal },
  ];

  return (
    <div>
      {/* Header halaman dan tombol navigasi cepat */}
      <div className="page-head">
        <div>
          <h1 className="page-title">Ringkasan</h1>
          <p className="page-sub">
            Statistik dari {stats.total} pemeriksaan tersimpan.
          </p>
        </div>
        <div className={styles.headActions}>
          <Button variant="secondary" onClick={onGoRiwayat}>
            Lihat riwayat
          </Button>
          <Button variant="primary" onClick={onGoUpload}>
            Unggah foto
          </Button>
        </div>
      </div>

      {/* Baris 4 kartu indikator utama (KPI) */}
      <div className={styles.kpiGrid}>
        <Card compact>
          <div className={styles.kpiLabel}>Total diperiksa</div>
          <div className={`${styles.kpiVal} mono-num`}>{stats.total}</div>
          <div className={styles.kpiSub}>foto struktur tersimpan</div>
        </Card>
        <Card compact>
          <div className={styles.kpiLabel}>Terdeteksi retak</div>
          <div className={`${styles.kpiVal} mono-num`}>{stats.crackCount}</div>
          <div className={styles.kpiSub}>
            {formatPercent(stats.crackCount / Math.max(stats.total, 1), 0)} dari total foto
          </div>
        </Card>
        <Card compact>
          <div className={styles.kpiLabel}>Prioritas tinggi</div>
          <div className={`${styles.kpiVal} ${stats.urgentCount > 0 ? styles.valDanger : ''} mono-num`}>
            {stats.urgentCount}
          </div>
          <div className={styles.kpiSub}>retak berat atau kritis</div>
        </Card>
        <Card compact>
          <div className={styles.kpiLabel}>Perlu dicek langsung</div>
          <div className={`${styles.kpiVal} mono-num`}>{stats.checkCount}</div>
          <div className={styles.kpiSub}>hasil belum pasti</div>
        </Card>
      </div>

      {/* Bagian distribusi tingkat keparahan & jenis struktur */}
      <div className={styles.gridTwo}>
        <Card>
          <h2 className={styles.cardTitle}>Distribusi tingkat keparahan</h2>
          <ul className={styles.barList}>
            {sevBars.map((row) => {
              const pct = stats.total ? (row.count / stats.total) * 100 : 0;
              return (
                <li key={row.key}>
                  <div className={styles.barHead}>
                    <span>{row.label}</span>
                    <span className="mono-num">
                      {row.count} ({pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={styles.barFill}
                      style={{ width: `${pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card>
          <h2 className={styles.cardTitle}>Pemeriksaan per jenis struktur</h2>
          <ul className={styles.barList}>
            {stats.catCounts.map((row) => {
              const pct = stats.total ? (row.total / stats.total) * 100 : 0;
              return (
                <li key={row.category}>
                  <div className={styles.barHead}>
                    <span>{row.category}</span>
                    <span className="mono-num">
                      {row.total} foto · {row.crack} retak
                    </span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={styles.barFill}
                      style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Bagian grafik batang tren harian & daftar 5 lokasi prioritas penanganan */}
      <div className={styles.gridTwo}>
        <Card>
          <div className={styles.cardHeadRow}>
            <h2 className={styles.cardTitle}>Tren pemeriksaan per tanggal</h2>
            <div className={styles.legend}>
              <span><i style={{ backgroundColor: 'var(--sev-berat)' }} /> Retak</span>
              <span><i style={{ backgroundColor: 'var(--border-strong)' }} /> Normal</span>
            </div>
          </div>
          <div className={styles.chart} role="img" aria-label="Grafik batang jumlah pemeriksaan per tanggal">
            {stats.trend.map((t) => {
              const totalDay = t.crack + t.normal;
              const hTotal = Math.max(8, Math.round((totalDay / maxTrend) * 130));
              const hCrack = totalDay ? Math.round((t.crack / totalDay) * hTotal) : 0;
              const hNormal = hTotal - hCrack;
              return (
                <div key={t.date} className={styles.chartCol} title={`${t.date}: ${t.crack} retak, ${t.normal} normal`}>
                  <span className={`${styles.chartCount} mono-num`}>{totalDay}</span>
                  <div className={styles.chartBars} style={{ height: `${hTotal}px` }}>
                    {hNormal > 0 && <div className={styles.segNormal} style={{ height: `${hNormal}px` }} />}
                    {hCrack > 0 && <div className={styles.segCrack} style={{ height: `${hCrack}px` }} />}
                  </div>
                  <span className={`${styles.chartDate} mono-num`}>{t.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <h2 className={styles.cardTitle}>Prioritas penanganan tertinggi</h2>
          {stats.priorityList.length === 0 ? (
            <p className={styles.emptySmall}>Tidak ada retakan yang memerlukan penanganan.</p>
          ) : (
            <ul className={styles.prioList}>
              {stats.priorityList.map((item) => (
                <li key={item.id}>
                  <button type="button" className={styles.prioItem} onClick={() => onOpen(item.id)}>
                    <div className={styles.prioMain}>
                      <span className={styles.prioName}>{item.structure}</span>
                      <span className={styles.prioMeta}>
                        {item.category} · area {formatPercent(item.crack_ratio)}
                        {item.crack_count > 1 ? ` · ${item.crack_count} retakan` : ''}
                      </span>
                    </div>
                    <SeverityBadge
                      severity={item.severity}
                      predictedClass={item.predicted_class}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {SEVERITY_META.kritis && stats.urgentCount > 0 && (
            <p className={styles.prioHint}>
              Klik salah satu lokasi untuk melihat detail atau mencetak laporan.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
