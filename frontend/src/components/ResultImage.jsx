/**
 * Komponen penampil foto hasil pemeriksaan dengan lapisan overlay PNG transparan
 * (garis kontur & kotak penanda tiap segmen retakan) yang dapat dinyalakan/dimatikan.
 */
import React, { useState } from 'react';
import { getImageUrl } from '../services/api';
import { isCrack } from '../utils/severity';
import styles from './ResultImage.module.css';

/** Foto hasil pemeriksaan, dengan tombol opsional untuk menampilkan garis & kotak retakan. */
export function ResultImage({ inspection, showToggle = true }) {
  // Overlay hanya relevan bila foto terdeteksi retak dan file overlay tersedia di backend
  const canShowLines = isCrack(inspection) && Boolean(inspection?.overlay_url);
  const [showLines, setShowLines] = useState(true);

  return (
    <figure className={styles.figure}>
      <div className={styles.box}>
        <div className={styles.stage}>
          {/* Foto asli yang diunggah pengguna */}
          <img
            src={getImageUrl(inspection.image_url)}
            alt={`Foto ${inspection.structure}`}
            className={styles.photo}
          />
          {/* Lapisan overlay transparan hasil pcd_edges.py yang ditumpuk tepat di atas foto */}
          {canShowLines && showLines && (
            <img
              src={getImageUrl(inspection.overlay_url)}
              alt="Garis retakan yang terdeteksi"
              className={styles.overlay}
            />
          )}
        </div>
      </div>
      {/* Kotak centang untuk menyembunyikan atau menampilkan overlay retakan */}
      {canShowLines && showToggle && (
        <div className={styles.controls}>
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={showLines}
              onChange={(e) => setShowLines(e.target.checked)}
            />
            Tandai garis &amp; kotak retakan
          </label>
        </div>
      )}
    </figure>
  );
}
