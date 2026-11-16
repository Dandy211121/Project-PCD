import React from 'react';
import {
  buildAnalysisExplanation,
  getConfidenceAdvice,
  getSeverityActionPlan,
} from '../utils/recommendations';
import styles from './RecommendationPanel.module.css';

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

  return (
    <section className={styles.panel} aria-label="Penjelasan hasil analisis dan rekomendasi">
      <div className={styles.header}>
        <span className={styles.title}>Penjelasan Hasil Analisis & Rekomendasi</span>
        <span className={`${styles.timeframe} mono-num`}>{sevPlan.timeframe}</span>
      </div>

      {/* Ringkasan Naratif Hasil Analisis */}
      <div className={styles.summaryBox}>{explanation}</div>

      <div className={styles.columns}>
        {/* Rekomendasi berdasarkan Confidence (%) */}
        <div className={styles.box}>
          <div className={styles.boxTitle}>
            <span>{confAdvice.level}</span>
            <span className="mono-num" style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>
              Rentang {confAdvice.range}
            </span>
          </div>
          <p className={styles.boxText}>{confAdvice.advice}</p>
        </div>

        {/* Rekomendasi berdasarkan Tingkat Keparahan */}
        <div className={styles.box}>
          <div className={styles.boxTitle}>
            <span>{sevPlan.title}</span>
            <span className="mono-num" style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>
              {sevPlan.range}
            </span>
          </div>
          <ul className={styles.steps}>
            {sevPlan.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Panduan Ambang Persentase */}
      <div className={styles.guideGrid}>
        <div className={styles.guideItem}>
          <div className={`${styles.guideRange} mono-num`}>0% – 64.9%</div>
          <div className={styles.guideDesc}>Foto ulang / verifikasi manual</div>
        </div>
        <div className={styles.guideItem}>
          <div className={`${styles.guideRange} mono-num`}>65% – 84.9%</div>
          <div className={styles.guideDesc}>Konfirmasi visual di lapangan</div>
        </div>
        <div className={styles.guideItem}>
          <div className={`${styles.guideRange} mono-num`}>85% – 100%</div>
          <div className={styles.guideDesc}>Eksekusi SOP sesuai keparahan</div>
        </div>
      </div>

      <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
        Acuan standar teknik sipil: <strong>ACI 224R</strong> (batas toleransi retak),{' '}
        <strong>ACI 224.1R</strong> (evaluasi & metode perbaikan injeksi epoxy/sealing), dan{' '}
        <strong>SNI 2847:2019</strong> (kontrol retak beton struktural).
      </p>
    </section>
  );
}
