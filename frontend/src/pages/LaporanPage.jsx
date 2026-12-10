/**
 * Halaman Laporan Siap Cetak / PDF: mendukung dua mode, yaitu
 * 1. Laporan satu pemeriksaan (fakta, foto overlay, panduan, tabel segmen retak, skor probabilitas).
 * 2. Laporan gabungan proyek (memilih beberapa titik inspeksi untuk direkap menjadi 1 dokumen PDF).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ResultGuide } from '../components/ResultGuide';
import { ResultImage } from '../components/ResultImage';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { getResultGuide } from '../utils/recommendations';
import {
  SEVERITY_META,
  SEVERITY_RANK,
  STRUCTURE_CATEGORIES,
  conditionLabel,
  formatPercent,
  isCrack,
  needsCheck,
} from '../utils/severity';
import styles from './LaporanPage.module.css';

const DEFAULT_TITLE = 'Laporan Gabungan Inspeksi Struktur';

/**
 * Skor prioritas untuk pengurutan: kritis > berat > sedang > ringan > perlu dicek > normal.
 * Di dalam tingkat yang sama, luas area retakan yang lebih besar ditaruh lebih atas.
 */
function priorityScore(item) {
  if (isCrack(item)) return SEVERITY_RANK[item.severity] ?? 1;
  return needsCheck(item) ? 0.5 : 0;
}

function rankInspections(items) {
  return [...items].sort(
    (a, b) =>
      priorityScore(b) - priorityScore(a) ||
      (b.crack_ratio || 0) - (a.crack_ratio || 0) ||
      (b.confidence || 0) - (a.confidence || 0)
  );
}

/** Mengelompokkan inspeksi berdasarkan batch_id (hasil unggah folder/multi-foto). */
function groupBatches(inspections) {
  const map = new Map();
  for (const item of inspections) {
    if (!item.batch_id) continue;
    if (!map.has(item.batch_id)) map.set(item.batch_id, []);
    map.get(item.batch_id).push(item);
  }
  return [...map.entries()].map(([id, items]) => {
    const firstPath = items[items.length - 1]?.structure || '';
    const folder = firstPath.includes('/') ? firstPath.split('/')[0] : '';
    return { id, items, folder, date: items[items.length - 1]?.created_at || '' };
  });
}

export function LaporanPage({ inspections = [], inspection, batchId, onSelect, onSelectBatch, onGoUpload }) {
  const [mode, setMode] = useState(batchId ? 'combined' : 'single'); // single | combined (gabungan proyek)
  const [projectTitle, setProjectTitle] = useState(DEFAULT_TITLE);
  const [catFilter, setCatFilter] = useState('all');
  const [excludedIds, setExcludedIds] = useState(() => new Set()); // daftar ID yang tidak dicentang di mode gabungan
  const [reportDate] = useState(() => new Date().toISOString().slice(0, 10));

  const batches = useMemo(() => groupBatches(inspections), [inspections]);
  const activeBatch = batches.find((b) => b.id === batchId) || null;

  // Saat membuka laporan satu batch (mis. setelah impor folder), pindah ke mode gabungan dan atur judulnya
  useEffect(() => {
    if (!batchId) return;
    setMode('combined');
    setExcludedIds(new Set());
    setCatFilter('all');
    const batch = batches.find((b) => b.id === batchId);
    setProjectTitle(batch?.folder ? `Laporan Gabungan: ${batch.folder}` : DEFAULT_TITLE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, activeBatch?.folder]);

  // Kandidat inspeksi mode gabungan: satu batch tertentu atau seluruh riwayat, lalu disaring per jenis struktur
  const filteredPool = useMemo(() => {
    const source = batchId ? inspections.filter((i) => i.batch_id === batchId) : inspections;
    if (catFilter === 'all') return source;
    return source.filter((i) => i.category === catFilter);
  }, [inspections, batchId, catFilter]);

  // Daftar final yang dicentang, diurutkan dari tingkat keparahan tertinggi
  const combinedItems = useMemo(
    () => rankInspections(filteredPool.filter((i) => !excludedIds.has(i.id))),
    [filteredPool, excludedIds]
  );

  // Tampilan kosong bila belum ada data inspeksi
  if (!inspection) {
    return (
      <Card>
        <EmptyState
          title="Belum ada laporan"
          description="Laporan dibuat dari hasil pemeriksaan. Unggah foto struktur terlebih dahulu."
          action={
            <Button variant="primary" size="sm" onClick={onGoUpload}>
              Unggah foto
            </Button>
          }
        />
      </Card>
    );
  }

  /** Menambah atau menghapus ID inspeksi dari daftar pengecualian pada laporan gabungan. */
  const toggleInclude = (id) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const crack = isCrack(inspection);
  // Urutkan skor probabilitas kelas dari tertinggi ke terendah untuk tabel rincian
  const scores = Object.entries(inspection.probabilities || {}).sort((a, b) => b[1] - a[1]);
  const combinedCracks = combinedItems.filter((i) => isCrack(i));
  const combinedUrgent = combinedCracks.filter(
    (i) => i.severity === 'kritis' || i.severity === 'berat'
  );
  const worst = combinedCracks[0] || null; // sudah terurut, jadi elemen pertama = paling parah
  // Jumlah titik per tingkat keparahan untuk ringkasan distribusi
  const severityCounts = ['kritis', 'berat', 'sedang', 'ringan'].map((key) => ({
    key,
    label: SEVERITY_META[key].label,
    count: combinedCracks.filter((i) => i.severity === key).length,
  }));

  return (
    <div>
      {/* Kontrol pemilihan mode laporan, pemilihan inspeksi, dan tombol cetak (disembunyikan saat print) */}
      <div className={`page-head ${styles.noPrint}`}>
        <div>
          <h1 className="page-title">Laporan</h1>
          <p className="page-sub">
            Cetak laporan satu pemeriksaan atau gabungkan beberapa titik menjadi laporan proyek PDF.
          </p>
        </div>
        <div className={styles.controls}>
          <div className={styles.modeSwitch} role="group" aria-label="Mode laporan">
            <Button
              variant={mode === 'single' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setMode('single')}
            >
              Satu pemeriksaan
            </Button>
            <Button
              variant={mode === 'combined' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setMode('combined')}
            >
              Laporan gabungan ({combinedItems.length})
            </Button>
          </div>

          {mode === 'single' && (
            <select
              className="input"
              value={inspection.id}
              onChange={(e) => onSelect(e.target.value)}
              aria-label="Pilih hasil pemeriksaan"
            >
              {inspections.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.structure} ({item.date})
                </option>
              ))}
            </select>
          )}
          <Button variant="primary" onClick={() => window.print()}>
            Cetak / simpan PDF
          </Button>
        </div>
      </div>

      {mode === 'single' ? (
        /* === MODE 1: LEMBAR LAPORAN TUNGGAL === */
        <Card className={styles.sheet}>
          <header className={styles.header}>
            <div>
              <div className={styles.kicker}>Laporan pemeriksaan retakan</div>
              <h2 className={styles.title}>{inspection.structure}</h2>
            </div>
            <div className={`${styles.ref} mono-num`}>{inspection.id}</div>
          </header>

          {/* Ringkasan fakta pemeriksaan */}
          <dl className={styles.facts}>
            <div>
              <dt>Tanggal</dt>
              <dd className="mono-num">{inspection.created_at}</dd>
            </div>
            <div>
              <dt>Jenis struktur</dt>
              <dd>{inspection.category}</dd>
            </div>
            {inspection.inspector && inspection.inspector !== '-' && (
              <div>
                <dt>Inspektur</dt>
                <dd>{inspection.inspector}</dd>
              </div>
            )}
            <div>
              <dt>Hasil</dt>
              <dd>{conditionLabel(inspection)}</dd>
            </div>
            {crack && (
              <>
                <div>
                  <dt>Tingkat keparahan</dt>
                  <dd>{SEVERITY_META[inspection.severity]?.label || '-'}</dd>
                </div>
                <div>
                  <dt>Luas area retakan</dt>
                  <dd className="mono-num">{formatPercent(inspection.crack_ratio)} dari foto</dd>
                </div>
              </>
            )}
            <div>
              <dt>Keyakinan hasil</dt>
              <dd className="mono-num">{formatPercent(inspection.confidence)}</dd>
            </div>
          </dl>

          {/* Foto hasil pemeriksaan beserta overlay retakan */}
          <div className={styles.image}>
            <ResultImage inspection={inspection} showToggle={false} />
          </div>

          {/* Penjelasan kondisi dan saran perbaikan */}
          <ResultGuide inspection={inspection} />

          {/* Tabel distribusi probabilitas keluaran model ResNet-18 */}
          {scores.length > 0 && (
            <>
              <h3 className={styles.subHead}>Skor pemeriksaan per kondisi</h3>
              <div className={styles.tableWrap}>
                <table className={styles.recapTable}>
                  <thead>
                    <tr>
                      <th>Kondisi</th>
                      <th>Skor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scores.map(([label, value]) => (
                      <tr key={label}>
                        <td>{label}</td>
                        <td className="mono-num">{formatPercent(value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      ) : (
        /* === MODE 2: LAPORAN GABUNGAN PROYEK === */
        <>
          {/* Panel pengaturan judul, filter kategori, dan centang titik pemeriksaan (tidak ikut dicetak) */}
          <Card className={`${styles.picker} ${styles.noPrint}`}>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Sumber foto</span>
                <select
                  className="input"
                  value={batchId || ''}
                  onChange={(e) => onSelectBatch?.(e.target.value || null)}
                >
                  <option value="">Semua riwayat (pilih manual)</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.folder ? `Folder ${b.folder}` : b.id} · {b.items.length} foto · {b.date.slice(0, 16)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Judul laporan gabungan / nama proyek</span>
                <input
                  type="text"
                  className="input"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Filter jenis struktur</span>
                <select
                  className="input"
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                >
                  <option value="all">Semua jenis struktur</option>
                  {STRUCTURE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className={styles.checkList}>
              {filteredPool.map((item) => (
                <label key={item.id} className={styles.checkItem}>
                  <input
                    type="checkbox"
                    checked={!excludedIds.has(item.id)}
                    onChange={() => toggleInclude(item.id)}
                  />
                  <span>
                    {item.structure} ({item.date})
                  </span>
                </label>
              ))}
            </div>
          </Card>

          {/* Lembar cetak laporan gabungan proyek */}
          <Card className={styles.sheet}>
            <header className={styles.header}>
              <div>
                <div className={styles.kicker}>StrukturScan · Laporan gabungan proyek</div>
                <h2 className={styles.title}>{projectTitle || 'Laporan Gabungan Inspeksi'}</h2>
              </div>
              <div className={`${styles.ref} mono-num`}>{reportDate}</div>
            </header>

            <dl className={styles.facts}>
              {batchId && (
                <div>
                  <dt>Kelompok unggahan</dt>
                  <dd className="mono-num">{batchId}</dd>
                </div>
              )}
              <div>
                <dt>Total titik diperiksa</dt>
                <dd className="mono-num">{combinedItems.length}</dd>
              </div>
              <div>
                <dt>Titik terdeteksi retak</dt>
                <dd className="mono-num">{combinedCracks.length}</dd>
              </div>
              <div>
                <dt>Prioritas tinggi (Berat/Kritis)</dt>
                <dd className="mono-num">{combinedUrgent.length}</dd>
              </div>
              <div>
                <dt>Kondisi normal</dt>
                <dd className="mono-num">{combinedItems.length - combinedCracks.length}</dd>
              </div>
            </dl>

            {/* Ringkasan peringkat: kerusakan terparah dan distribusi tingkat keparahan */}
            <h3 className={styles.subHead}>Peringkat tingkat keparahan</h3>
            <p className={styles.rankNote}>
              {worst ? (
                <>
                  Kerusakan paling parah ada pada <strong>{worst.structure}</strong> ({worst.id}) dengan tingkat{' '}
                  <strong>{SEVERITY_META[worst.severity]?.label || worst.severity}</strong> dan luas retakan{' '}
                  {formatPercent(worst.crack_ratio)} dari foto.{' '}
                </>
              ) : (
                'Tidak ada retakan yang terdeteksi pada foto yang dipilih. '
              )}
              Distribusi:{' '}
              {severityCounts.map((s) => `${s.label} ${s.count}`).join(', ')}, perlu dicek{' '}
              {combinedItems.filter((i) => needsCheck(i)).length}, normal{' '}
              {combinedItems.filter((i) => !isCrack(i) && !needsCheck(i)).length}. Tabel dan lampiran di bawah
              diurutkan dari kerusakan paling parah.
            </p>

            {/* Tabel rekapitulasi seluruh titik pemeriksaan, terurut dari prioritas tertinggi */}
            <h3 className={styles.subHead}>Rekap seluruh titik pemeriksaan</h3>
            <div className={styles.tableWrap}>
              <table className={styles.recapTable}>
                <thead>
                  <tr>
                    <th>Peringkat</th>
                    <th>ID</th>
                    <th>Lokasi / Struktur</th>
                    <th>Jenis</th>
                    <th>Tanggal</th>
                    <th>Kondisi</th>
                    <th>Luas Area</th>
                    <th>Keparahan</th>
                    <th>Keyakinan</th>
                  </tr>
                </thead>
                <tbody>
                  {combinedItems.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="mono-num">{idx + 1}</td>
                      <td className="mono-num">{item.id}</td>
                      <td>{item.structure}</td>
                      <td>{item.category}</td>
                      <td className="mono-num">{item.date}</td>
                      <td>{conditionLabel(item)}</td>
                      <td className="mono-num">{formatPercent(item.crack_ratio)}</td>
                      <td>
                        {isCrack(item) ? SEVERITY_META[item.severity]?.label || item.severity : 'Normal'}
                      </td>
                      <td className="mono-num">{formatPercent(item.confidence)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Lampiran foto + rekomendasi ringkas untuk setiap titik */}
            <h3 className={styles.subHead}>Lampiran foto dan rekomendasi per titik</h3>
            <div className={styles.appendix}>
              {combinedItems.map((item, idx) => {
                const g = getResultGuide(item);
                return (
                  <article key={item.id} className={styles.appendixItem}>
                    <div className={styles.appendixHead}>
                      <strong>
                        #{idx + 1} · {item.id} — {item.structure}
                      </strong>
                      <span>
                        {item.category} · {item.date}
                        {item.inspector && item.inspector !== '-' ? ` · ${item.inspector}` : ''}
                      </span>
                    </div>
                    <div className={styles.appendixGrid}>
                      <ResultImage inspection={item} showToggle={false} />
                      <div className={styles.appendixInfo}>
                        <p>
                          <strong>{g.title}</strong> ({g.timeframe})
                        </p>
                        <p>{g.explanation}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
