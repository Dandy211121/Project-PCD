import React from 'react';
import { getResultGuide } from '../utils/recommendations';
import { SEVERITY_META } from '../utils/severity';
import styles from './ResultGuide.module.css';

/** Penjelasan singkat + saran tindakan untuk satu hasil pemeriksaan. */
export function ResultGuide({ inspection }) {
  const guide = getResultGuide(inspection);
  const color =
    guide.key === 'periksa' || guide.key === 'pola'
      ? 'var(--sev-sedang)'
      : SEVERITY_META[guide.key]?.colorVar || 'var(--sev-ringan)';

  return (
    <section className={styles.panel} aria-label="Penjelasan dan saran">
      {guide.warning && (
        <div className={styles.warning} role="alert">
          <strong>{guide.key === 'pola' ? 'Catatan.' : 'Perlu dicek langsung.'}</strong>{' '}
          {guide.warning}
        </div>
      )}

      <div className={styles.block} style={{ borderLeftColor: color }}>
        <h2 className={styles.heading}>Penjelasan</h2>
        <p className={styles.text}>{guide.explanation}</p>
      </div>

      <div className={styles.block} style={{ borderLeftColor: color }}>
        <div className={styles.headRow}>
          <h2 className={styles.heading}>Saran</h2>
          <span className={styles.timeframe}>{guide.timeframe}</span>
        </div>
        <ul className={styles.list}>
          {guide.advice.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      {!['normal', 'periksa', 'pola'].includes(guide.key) && (
        <p className={styles.note}>
          Tingkat keparahan diperkirakan dari foto. Pastikan dengan pengukuran langsung di lokasi.
        </p>
      )}
    </section>
  );
}
