import React, { useMemo, useState } from 'react';
import { SEVERITY_META } from '../data/mockData';
import { getImageUrl } from '../services/api';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import styles from './OverviewPage.module.css';

function Kpi({ label, value, unit = '', note, tone }) {
  return (
    <div className={styles.kpi}>
      <span className={styles.kpiLabel}>{label}</span>
      <div className={styles.kpiValueRow}>
        <span
          className={`${styles.kpiValue} mono-num`}
          style={tone ? { color: tone } : undefined}
        >
          {value}
        </span>
        {unit && <span className={styles.kpiUnit}>{unit}</span>}
      </div>
      <span className={styles.kpiNote}>{note}</span>
    </div>
  );
}

export function OverviewPage({ overview, onOpenInspection, onGoUpload }) {
  const [hoverPoint, setHoverPoint] = useState(null);

  const totalInspections = overview?.total_inspections ?? 0;
  const criticalCount = overview?.critical_count ?? 0;
  const reviewedCount = overview?.reviewed_count ?? 0;
  const avgConfidencePct = overview?.avg_confidence
    ? (overview.avg_confidence * 100).toFixed(1)
    : '0';

  const series = useMemo(
    () => (overview?.trend?.length ? overview.trend : []),
    [overview]
  );
  const severityDist = overview?.severity_distribution || [
    { key: 'ringan', count: 0, percent: 0 },
    { key: 'sedang', count: 0, percent: 0 },
    { key: 'berat', count: 0, percent: 0 },
    { key: 'kritis', count: 0, percent: 0 },
  ];
  const classDist = overview?.class_distribution || [];
  const urgentItems = overview?.urgent || [];

  const chart = useMemo(() => {
    if (!series.length) return null;
    const w = 560;
    const h = 220;
    const padL = 32;
    const padR = 12;
    const padT = 14;
    const padB = 28;

    const rawMax = Math.max(...series.map((d) => d.value), 1);
    // pembulatan ke atas agar garis bantu jatuh di angka bulat
    const niceMax = rawMax <= 4 ? 4 : Math.ceil(rawMax / 4) * 4;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(niceMax * r));

    const coords = series.map((d, i) => {
      const x =
        series.length === 1
          ? (padL + w - padR) / 2
          : padL + (i / (series.length - 1)) * (w - padL - padR);
      const y = h - padB - (d.value / niceMax) * (h - padT - padB);
      return { ...d, x, y };
    });

    const line = coords
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    return { w, h, padL, padR, padT, padB, niceMax, ticks, coords, line };
  }, [series]);

  const maxBarCount = Math.max(...classDist.map((b) => b.count), 1);
  // Beri label sumbu pada setiap titik hanya jika datanya sedikit
  const labelEvery = series.length > 10 ? Math.ceil(series.length / 8) : 1;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Ringkasan inspeksi</h1>
          <p className="page-sub">
            Hasil klasifikasi ResNet-18 yang tersimpan di database, dari yang terbaru.
          </p>
        </div>
        <Button variant="primary" onClick={onGoUpload}>
          Unggah foto struktur
        </Button>
      </div>

      <div className={styles.kpiStrip}>
        <Kpi
          label="Total inspeksi"
          value={totalInspections}
          note="Gambar tersimpan"
        />
        <Kpi
          label="Retakan kritis"
          value={criticalCount}
          note="Perlu tindak lanjut"
          tone={criticalCount > 0 ? 'var(--sev-kritis)' : undefined}
        />
        <Kpi
          label="Rata-rata confidence"
          value={avgConfidencePct}
          unit="%"
          note="Keyakinan model"
        />
        <Kpi
          label="Sudah ditinjau"
          value={reviewedCount}
          unit={totalInspections ? `dari ${totalInspections}` : ''}
          note="Status ditinjau atau selesai"
        />
      </div>

      {totalInspections === 0 ? (
        <Card className={styles.onboarding}>
          <CardHeader
            title="Belum ada inspeksi"
            subtitle="Grafik dan riwayat temuan terisi otomatis setelah foto pertama dianalisis."
            action={
              <Button variant="primary" size="sm" onClick={onGoUpload}>
                Unggah foto pertama
              </Button>
            }
          />
          <ol className={styles.steps}>
            <li>
              <span className={styles.stepNum}>1</span>
              <div>
                <h3 className={styles.stepTitle}>Unggah foto struktur</h3>
                <p className={styles.stepDesc}>
                  Pilih foto beton, jembatan, dinding, atau jalan yang ingin diperiksa.
                </p>
              </div>
            </li>
            <li>
              <span className={styles.stepNum}>2</span>
              <div>
                <h3 className={styles.stepTitle}>Klasifikasi dan garis tepi</h3>
                <p className={styles.stepDesc}>
                  ResNet-18 menentukan jenis retakan, lalu garis tepinya ditandai di foto.
                </p>
              </div>
            </li>
            <li>
              <span className={styles.stepNum}>3</span>
              <div>
                <h3 className={styles.stepTitle}>Baca rekomendasi, lalu simpan</h3>
                <p className={styles.stepDesc}>
                  Saran tindakan teknis muncul sesuai tingkat keparahan dan confidence.
                </p>
              </div>
            </li>
          </ol>
        </Card>
      ) : (
        <div className={styles.sections}>
          <div className="grid-12">
            <Card className="col-span-7">
              <CardHeader
                title="Inspeksi per hari"
                subtitle="Jumlah foto yang dianalisis pada tiap tanggal"
              />
              {!chart ? (
                <EmptyState
                  title="Belum ada data tren"
                  description="Tren terbentuk setelah ada inspeksi pada lebih dari satu tanggal."
                />
              ) : (
                <div className={styles.chartWrap}>
                  <svg
                    viewBox={`0 0 ${chart.w} ${chart.h}`}
                    className={styles.chartSvg}
                    role="img"
                    aria-label="Grafik garis jumlah inspeksi per hari"
                  >
                    {chart.ticks.map((t) => {
                      const y =
                        chart.h -
                        chart.padB -
                        (t / chart.niceMax) * (chart.h - chart.padT - chart.padB);
                      return (
                        <g key={t}>
                          <line
                            x1={chart.padL}
                            x2={chart.w - chart.padR}
                            y1={y}
                            y2={y}
                            stroke={t === 0 ? 'var(--border-strong)' : 'var(--border)'}
                          />
                          <text
                            x={chart.padL - 8}
                            y={y + 4}
                            textAnchor="end"
                            fontSize="11"
                            fill="var(--text-muted)"
                          >
                            {t}
                          </text>
                        </g>
                      );
                    })}

                    <path
                      d={chart.line}
                      pathLength="1"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2"
                      strokeLinejoin="miter"
                      className={styles.chartLine}
                    />

                    {chart.coords.map((pt, i) => {
                      const active = hoverPoint?.label === pt.label;
                      const size = active ? 9 : 7;
                      return (
                        <g key={pt.label}>
                          <rect
                            x={pt.x - size / 2}
                            y={pt.y - size / 2}
                            width={size}
                            height={size}
                            fill={active ? 'var(--accent)' : 'var(--surface)'}
                            stroke="var(--accent)"
                            strokeWidth="2"
                          />
                          {/* area sentuh lebih besar dari penanda */}
                          <rect
                            x={pt.x - 14}
                            y={chart.padT}
                            width="28"
                            height={chart.h - chart.padT - chart.padB}
                            fill="transparent"
                            style={{ cursor: 'crosshair' }}
                            onMouseEnter={() => setHoverPoint(pt)}
                            onMouseLeave={() => setHoverPoint(null)}
                          >
                            <title>{`${pt.label}: ${pt.value} inspeksi`}</title>
                          </rect>
                          {i % labelEvery === 0 && (
                            <text
                              x={pt.x}
                              y={chart.h - 8}
                              textAnchor="middle"
                              fontSize="11"
                              fill="var(--text-muted)"
                            >
                              {pt.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>

                  {hoverPoint && (
                    <div className={styles.chartTooltip}>
                      {hoverPoint.label}: <strong className="mono-num">{hoverPoint.value}</strong>{' '}
                      inspeksi
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card className="col-span-5">
              <CardHeader
                title="Tingkat keparahan"
                subtitle="Proporsi dari seluruh hasil deteksi"
              />
              <div
                className={styles.stackBar}
                role="img"
                aria-label="Proporsi tingkat keparahan"
              >
                {severityDist
                  .filter((seg) => seg.percent > 0)
                  .map((seg) => (
                    <span
                      key={seg.key}
                      className={styles.stackSeg}
                      style={{
                        width: `${seg.percent}%`,
                        backgroundColor: SEVERITY_META[seg.key]?.colorVar,
                      }}
                      title={`${SEVERITY_META[seg.key]?.label}: ${seg.count} (${seg.percent}%)`}
                    />
                  ))}
              </div>

              <table className={styles.sevTable}>
                <tbody>
                  {severityDist.map((seg) => (
                    <tr key={seg.key}>
                      <td>
                        <SeverityBadge severity={seg.key} />
                      </td>
                      <td className="mono-num">{seg.count}</td>
                      <td className={`${styles.pct} mono-num`}>{seg.percent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>

          <div className="grid-12">
            <Card className={`col-span-6 ${styles.fillCard}`}>
              <CardHeader
                title="Jenis retakan"
                subtitle="Jumlah prediksi untuk setiap kelas"
              />
              {!classDist.length ? (
                <EmptyState
                  title="Belum ada klasifikasi"
                  description="Distribusi kelas terisi setelah foto dianalisis."
                />
              ) : (
                <div
                  className={styles.bars}
                  style={{ gridTemplateColumns: `repeat(${classDist.length}, minmax(0, 1fr))` }}
                  role="img"
                  aria-label="Grafik batang jumlah prediksi per kelas"
                >
                  {classDist.map((item, idx) => (
                    <div key={item.type} className={styles.barCol}>
                      <span className={`${styles.barCount} mono-num`}>{item.count}</span>
                      <div className={styles.barTrack}>
                        <div
                          className={styles.barFill}
                          style={{
                            height: `${Math.max(2, Math.round((item.count / maxBarCount) * 100))}%`,
                            animationDelay: `${idx * 50}ms`,
                          }}
                          title={`${item.type}: ${item.count}`}
                        />
                      </div>
                      <span className={styles.barLabel} title={item.type}>
                        {item.type}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="col-span-6">
              <CardHeader
                title="Perlu tindakan segera"
                subtitle="Temuan terbaru dengan keparahan tertinggi"
              />
              {!urgentItems.length ? (
                <EmptyState
                  title="Belum ada temuan"
                  description="Hasil unggahan akan muncul di sini beserta fotonya."
                />
              ) : (
                <ul className={styles.urgentList}>
                  {urgentItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={styles.urgentItem}
                        onClick={() => onOpenInspection(item.id)}
                      >
                        <span className={styles.thumb}>
                          <img src={getImageUrl(item.image_url)} alt="" />
                        </span>
                        <span className={styles.urgentInfo}>
                          <span className={styles.urgentLoc}>{item.structure}</span>
                          <span className={styles.urgentMeta}>
                            <span>{item.predicted_class}</span>
                            <span className="mono-num">
                              {(item.confidence * 100).toFixed(1)}%
                            </span>
                            <span className="mono-num">{item.date}</span>
                          </span>
                        </span>
                        <SeverityBadge severity={item.severity} predictedClass={item.predicted_class} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
