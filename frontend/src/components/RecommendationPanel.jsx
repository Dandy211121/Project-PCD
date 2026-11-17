import React from 'react';
import { SEVERITY_META } from '../data/mockData';
import {
  buildAnalysisExplanation,
  getConfidenceAdvice,
  getSeverityActionPlan,
} from '../utils/recommendations';
import styles from './RecommendationPanel.module.css';

const BANDS = [
  { range: '0% – 64,9%', desc: 'Foto ulang atau verifikasi manual' },
  { range: '65% – 84,9%', desc: 'Konfirmasi visual di lapangan' },
  { range: '85% – 100%', desc: 'Jalankan SOP sesuai keparahan' },
];

export function RecommendationPanel({
  confidence,
  severity = 'sedang',
  predictedClass = '',
  category = 'Struktur',
}) {
  const confAdvice = getConfidenceAdvice(confidence);
  const sevPlan = getSeverityActionPlan(severity, predictedClass);
  const explanation = buildAnalysisExplanation({
    predictedClass,
    confidence,
    severity,
    category,
  });
  const sevColor = SEVERITY_META[severity]?.colorVar || 'var(--accent)';
  const pct = confidence * 100;
  const activeBand = pct >= 85 ? 2 : pct >= 65 ? 1 : 0;

  return (
    <section className={styles.panel} aria-label="Penjelasan hasil analisis dan rekomendasi">
      <div className={styles.header}>
        <h2 className={styles.title}>Penjelasan dan rekomendasi</h2>
        <span className={styles.timeframe}>
          Batas waktu tindak lanjut: <strong className="mono-num">{sevPlan.timeframe}</strong>
        </span>
      </div>

      <p className={styles.summary} style={{ borderLeftColor: sevColor }}>
        {explanation}
      </p>

      <div className={styles.columns}>
        <div className={styles.box}>
          <div className={styles.boxTitle}>
            <h3>{confAdvice.level}</h3>
            <span className="mono-num">Rentang {confAdvice.range}</span>
          </div>
          <p className={styles.boxText}>{confAdvice.advice}</p>
        </div>

        <div className={styles.box}>
          <div className={styles.boxTitle}>
            <h3>{sevPlan.title}</h3>
            <span className="mono-num">{sevPlan.range}</span>
          </div>
          <ul className={styles.steps}>
            {sevPlan.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.bands} aria-label="Panduan tindakan berdasarkan confidence">
        {BANDS.map((band, i) => (
          <div
            key={band.range}
            className={`${styles.band} ${i === activeBand ? styles.bandActive : ''}`}
            aria-current={i === activeBand ? 'true' : undefined}
          >
            <div className={`${styles.bandRange} mono-num`}>{band.range}</div>
            <div className={styles.bandDesc}>{band.desc}</div>
          </div>
        ))}
      </div>

      <p className={styles.refs}>
        Acuan: ACI 224R (batas toleransi retak), ACI 224.1R (evaluasi dan metode perbaikan
        injeksi epoxy atau sealing), dan SNI 2847:2019 (kontrol retak beton struktural).
      </p>
    </section>
  );
}
