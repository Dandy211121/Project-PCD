/**
 * Komponen lencana tingkat keparahan (SeverityBadge).
 * Menampilkan meter 4 batang (0 = normal, 1 = ringan, 2 = sedang, 3 = berat, 4 = kritis)
 * beserta label teks agar mudah dibaca termasuk bagi pengguna buta warna.
 */
import React from 'react';
import { SEVERITY_META } from '../../utils/severity';
import styles from './Badge.module.css';

/* Keparahan ditulis sebagai meter 4 batang: jumlah batang terisi = tingkat.
   Warna hanya penguat; labelnya selalu ada sebagai teks. */
export function SeverityBadge({ severity, predictedClass = '', className = '' }) {
  const isNormal =
    predictedClass.toLowerCase().includes('tidak ada retakan') || severity === 'normal';
  const meta = isNormal
    ? {
        label: 'Normal',
        priority: 0,
        colorVar: 'var(--sev-ringan)',
        textVar: 'var(--sev-ringan-text)',
      }
    : SEVERITY_META[severity] || SEVERITY_META.ringan;
  return (
    <span
      className={`${styles.severity} ${className}`}
      style={{ '--sev': meta.colorVar, '--sev-text': meta.textVar }}
      aria-label={
        isNormal ? 'Kondisi: Normal / Tidak Ada Retakan' : `Tingkat keparahan: ${meta.label}`
      }
    >
      {/* Indikator visual 4 batang prioritas */}
      <span className={styles.meter} aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <i key={n} className={n <= meta.priority ? styles.on : ''} />
        ))}
      </span>
      <span className={styles.sevLabel}>{meta.label}</span>
    </span>
  );
}
