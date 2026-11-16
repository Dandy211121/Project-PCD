import React, { useMemo, useState } from 'react';
import { SEVERITY_META } from '../data/mockData';
import { useCountUp } from '../hooks/useCountUp';
import { getImageUrl } from '../services/api';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { IconSeverity } from '../components/ui/Icons';
import styles from './OverviewPage.module.css';

function Sparkline({ data, color }) {
  const hasRealVariation = data.length >= 2 && data.some((v) => v > 0);
  const pts = useMemo(() => {
    const safe = data.length >= 2 ? data : [0, 0];
    const min = Math.min(...safe);
    const max = Math.max(...safe);
    const span = max - min || 1;
    return safe
      .map((val, i) => {
        const x = (i / (safe.length - 1)) * 88;
        const y = 26 - ((val - min) / span) * 20;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [data]);

  if (!hasRealVariation) return null;

  return (
    <svg width="88" height="30" viewBox="0 0 88 30" fill="none" aria-hidden="true">
      <polyline
        points={pts}
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={styles.sparklinePath}
      />
    </svg>
  );
}

function KpiCard({ label, targetValue, decimals = 0, unit = '', badgeText, subtitle, sparkData, index }) {
  const { value, done } = useCountUp(targetValue, 680, decimals);

  return (
    <Card
      className={`${styles.kpiCard} col-span-3`}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className={styles.kpiTop}>
        <span className={styles.kpiLabel}>{label}</span>
        {badgeText && (
          <span
            className={`${styles.deltaBadge} ${styles.deltaGood} ${done ? styles.deltaVisible : ''} mono-num`}
          >
            {badgeText}
          </span>
        )}
      </div>

      <div className={styles.kpiMiddle}>
        <div>
          <span className={`${styles.kpiValue} mono-num`}>
            {decimals > 0 ? value.toFixed(decimals) : value}
          </span>
          {unit && <span className={styles.kpiUnit}>{unit}</span>}
        </div>
        <Sparkline data={sparkData} color="var(--accent)" />
      </div>

      <span className={styles.kpiSub}>{subtitle}</span>
    </Card>
  );
}

export function OverviewPage({ overview, onOpenInspection, onGoUpload }) {
  const [hoverPoint, setHoverPoint] = useState(null);
  const [hoverDonut, setHoverDonut] = useState(null);

  const totalInspections = overview?.total_inspections ?? 0;
  const criticalCount = overview?.critical_count ?? 0;
  const reviewedCount = overview?.reviewed_count ?? 0;
  const avgConfidencePct = overview?.avg_confidence
    ? Number((overview.avg_confidence * 100).toFixed(1))
    : 0;

  const series = overview?.trend?.length ? overview.trend : [];
  const severityDist = overview?.severity_distribution || [
    { key: 'ringan', count: 0, percent: 0 },
    { key: 'sedang', count: 0, percent: 0 },
    { key: 'berat', count: 0, percent: 0 },
    { key: 'kritis', count: 0, percent: 0 },
  ];
  const classDist = overview?.class_distribution || [];
  const urgentItems = overview?.urgent || [];

  const chartGeometry = useMemo(() => {
    const w = 520;
    const h = 190;
    const padX = 28;
    const padY = 18;
    if (!series.length) return null;

    const maxVal = Math.max(...series.map((d) => d.value), 1) * 1.15;
    const coords = series.map((d, i) => {
      const x =
        series.length === 1
          ? w / 2
          : padX + (i / (series.length - 1)) * (w - padX * 2);
      const y = h - padY - (d.value / maxVal) * (h - padY * 2);
      return { ...d, x, y };
    });

    const lineD = coords
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${h - padY} L ${coords[0].x.toFixed(1)} ${h - padY} Z`;

    return { w, h, padY, coords, lineD, areaD };
  }, [series]);

  const donutSegments = useMemo(() => {
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    const result = [];
    let accOffset = 0;
    for (const seg of severityDist) {
      const len = (seg.percent / 100) * circumference;
      result.push({
        ...seg,
        label: SEVERITY_META[seg.key]?.label || seg.key,
        radius,
        circumference,
        dashArray: `${len} ${circumference - len}`,
        dashOffset: -accOffset,
        color: SEVERITY_META[seg.key]?.colorVar || 'var(--accent)',
      });
      accOffset += len;
    }
    return result;
  }, [severityDist]);

  const maxBarCount = Math.max(...classDist.map((b) => b.count), 1);

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>Overview Analisis Retakan</h1>
          <p className={styles.pageSubtitle}>
            Ringkasan real-time dari database SQLite & klasifikasi ResNet-18
          </p>
        </div>
        <Button variant="primary" className={styles.headerCta} onClick={onGoUpload}>
          + Unggah Foto Struktur
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid-12" style={{ marginBottom: 'var(--space-4)' }}>
        <KpiCard
          index={0}
          label="Total Inspeksi"
          targetValue={totalInspections}
          badgeText="SQLite Live"
          subtitle="Total gambar tersimpan"
          sparkData={series.map((s) => s.value)}
        />
        <KpiCard
          index={1}
          label="Retakan Kritis"
          targetValue={criticalCount}
          subtitle="Prioritas tindak lanjut"
          sparkData={[0, criticalCount]}
        />
        <KpiCard
          index={2}
          label="Rata-rata Confidence"
          targetValue={avgConfidencePct}
          decimals={1}
          unit="%"
          subtitle="Skor keyakinan ResNet-18"
          sparkData={[0, avgConfidencePct]}
        />
        <KpiCard
          index={3}
          label="Sudah Ditinjau"
          targetValue={reviewedCount}
          subtitle={`Dari ${totalInspections} inspeksi`}
          sparkData={[0, reviewedCount]}
        />
      </div>

      {totalInspections === 0 ? (
        <Card className={styles.onboardingCard}>
          <CardHeader
            title="Mulai Inspeksi Pertama Anda"
            subtitle="Database SQLite masih kosong. Grafik tren, distribusi keparahan, dan riwayat temuan akan terisi otomatis setelah gambar pertama dianalisis."
            action={
              <Button variant="primary" size="sm" onClick={onGoUpload}>
                Unggah Gambar Pertama →
              </Button>
            }
          />
          <div className={styles.onboardingSteps}>
            <div className={styles.onboardingStep}>
              <div className={`${styles.onboardingNum} mono-num`}>01</div>
              <div className={styles.onboardingTitle}>Unggah Citra Struktur</div>
              <p className={styles.onboardingDesc}>
                Pilih foto beton, jembatan, dinding, atau jalan yang ingin diperiksa.
              </p>
            </div>
            <div className={styles.onboardingStep}>
              <div className={`${styles.onboardingNum} mono-num`}>02</div>
              <div className={styles.onboardingTitle}>Klasifikasi & Garis Tepi PCD</div>
              <p className={styles.onboardingDesc}>
                ResNet-18 mengklasifikasikan tingkat retakan sekaligus menandai garis tepinya.
              </p>
            </div>
            <div className={styles.onboardingStep}>
              <div className={`${styles.onboardingNum} mono-num`}>03</div>
              <div className={styles.onboardingTitle}>Rekomendasi & Simpan</div>
              <p className={styles.onboardingDesc}>
                Dapatkan saran tindakan teknis sesuai persentase dan kelola datanya di SQLite.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* Row 2: Area Chart & Donut Chart */}
      <div className="grid-12" style={{ marginBottom: 'var(--space-4)' }}>
        <Card className="col-span-7">
          <CardHeader
            title="Tren Inspeksi Harian"
            subtitle="Jumlah gambar struktur yang dianalisis per tanggal"
          />
          {!chartGeometry ? (
            <EmptyState
              title="Belum ada data tren"
              description="Unggah gambar pertama Anda di menu Upload & Analisis untuk mulai merekam tren."
              action={
                <Button size="sm" variant="primary" onClick={onGoUpload}>
                  Unggah Gambar
                </Button>
              }
            />
          ) : (
            <div className={styles.chartWrap}>
              <svg
                viewBox={`0 0 ${chartGeometry.w} ${chartGeometry.h}`}
                className={styles.areaSvg}
                role="img"
                aria-label="Grafik area tren inspeksi harian"
              >
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75].map((ratio) => {
                  const y = chartGeometry.padY + ratio * (chartGeometry.h - chartGeometry.padY * 2);
                  return (
                    <line
                      key={ratio}
                      x1="16"
                      y1={y}
                      x2={chartGeometry.w - 16}
                      y2={y}
                      stroke="var(--border)"
                      strokeDasharray="3 4"
                    />
                  );
                })}

                <path d={chartGeometry.areaD} fill="url(#areaGrad)" className={styles.areaFill} />
                <path
                  d={chartGeometry.lineD}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={styles.areaLine}
                />

                {chartGeometry.coords.map((pt) => (
                  <g key={pt.label}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoverPoint?.label === pt.label ? 5.5 : 4}
                      fill="var(--surface)"
                      stroke="var(--accent)"
                      strokeWidth="2.2"
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoverPoint(pt)}
                      onMouseLeave={() => setHoverPoint(null)}
                    />
                    <text
                      x={pt.x}
                      y={chartGeometry.h - 2}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="var(--text-muted)"
                    >
                      {pt.label}
                    </text>
                  </g>
                ))}
              </svg>

              {hoverPoint && (
                <div className={styles.chartTooltip}>
                  <span style={{ color: 'var(--text-muted)' }}>{hoverPoint.label}: </span>
                  <strong className="mono-num">{hoverPoint.value} inspeksi</strong>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card className="col-span-5">
          <CardHeader
            title="Distribusi Keparahan"
            subtitle="Proporsi hasil deteksi tersimpan"
          />
          <div className={styles.donutLayout}>
            <div className={styles.donutSvgWrap}>
              <svg
                width="168"
                height="168"
                viewBox="0 0 168 168"
                role="img"
                aria-label="Grafik donat distribusi tingkat keparahan"
              >
                <circle
                  cx="84"
                  cy="84"
                  r="58"
                  fill="none"
                  stroke="var(--surface-subtle)"
                  strokeWidth="22"
                />
                <g transform="rotate(-90 84 84)">
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.key}
                      cx="84"
                      cy="84"
                      r={seg.radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="22"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      className={styles.donutSegment}
                      onMouseEnter={() => setHoverDonut(seg)}
                      onMouseLeave={() => setHoverDonut(null)}
                    />
                  ))}
                </g>
              </svg>
              <div className={styles.donutCenter}>
                <span className={`${styles.donutTotal} mono-num`}>
                  {hoverDonut ? hoverDonut.count : totalInspections}
                </span>
                <span className={styles.donutCaption}>
                  {hoverDonut ? hoverDonut.label : 'Total Data'}
                </span>
              </div>
            </div>

            <div className={styles.legend}>
              {donutSegments.map((seg) => (
                <div key={seg.key} className={styles.legendRow}>
                  <span className={styles.legendLeft}>
                    <span
                      className={styles.legendDot}
                      style={{ backgroundColor: seg.color }}
                    />
                    <IconSeverity severity={seg.key} size={13} />
                    <span>{seg.label}</span>
                  </span>
                  <span className="mono-num" style={{ fontWeight: 600 }}>
                    {seg.count}{' '}
                    <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                      ({seg.percent}%)
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Row 3: Class Bar Chart & Urgent Actions */}
      <div className="grid-12">
        <Card className="col-span-6">
          <CardHeader
            title="Distribusi Kelas ResNet-18"
            subtitle="Jumlah prediksi per kelas hasil clustering"
          />
          {!classDist.length ? (
            <EmptyState
              title="Belum ada klasifikasi"
              description="Distribusi kelas akan terisi otomatis setelah Anda mengunggah gambar."
            />
          ) : (
            <div
              className={styles.barsGrid}
              style={{ gridTemplateColumns: `repeat(${classDist.length}, minmax(0, 1fr))` }}
              role="img"
              aria-label="Grafik batang distribusi kelas ResNet-18"
            >
              {classDist.map((item, idx) => {
                const heightPct = Math.round((item.count / maxBarCount) * 100);
                return (
                  <div key={item.type} className={styles.barCol}>
                    <span className={`${styles.barCount} mono-num`}>{item.count}</span>
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barFill}
                        style={{
                          height: `${heightPct}%`,
                          animationDelay: `${idx * 40}ms`,
                        }}
                        title={`${item.type}: ${item.count}`}
                      />
                    </div>
                    <span className={styles.barLabel} title={item.type}>
                      {item.type}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="col-span-6">
          <CardHeader
            title="Perlu Tindakan Segera"
            subtitle="Inspeksi terbaru berdasarkan prioritas keparahan"
          />
          {!urgentItems.length ? (
            <EmptyState
              title="Belum ada temuan"
              description="Hasil upload gambar akan muncul di sini beserta thumbnail aslinya."
            />
          ) : (
            <div className={styles.urgentList}>
              {urgentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.urgentItem}
                  onClick={() => onOpenInspection(item.id)}
                >
                  <div className={styles.thumb}>
                    <img
                      src={getImageUrl(item.image_url)}
                      alt={item.structure}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                  <div className={styles.urgentInfo}>
                    <div className={styles.urgentLoc}>{item.structure}</div>
                    <div className={styles.urgentMeta}>
                      {item.predicted_class} ·{' '}
                      <span className="mono-num">
                        {(item.confidence * 100).toFixed(1)}%
                      </span>{' '}
                      · <span className="mono-num">{item.date}</span>
                    </div>
                  </div>
                  <SeverityBadge severity={item.severity} predictedClass={item.predicted_class} />
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
        </>
      )}
    </div>
  );
}
