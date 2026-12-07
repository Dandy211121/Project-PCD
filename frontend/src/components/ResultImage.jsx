import React, { useState } from 'react';
import { getImageUrl } from '../services/api';
import { isCrack } from '../utils/severity';
import styles from './ResultImage.module.css';

/** Foto hasil pemeriksaan, dengan tombol untuk menampilkan garis & kotak retakan. */
export function ResultImage({ inspection, showToggle = true }) {
  const canShowLines = isCrack(inspection) && Boolean(inspection?.overlay_url);
  const [showLines, setShowLines] = useState(true);

  return (
    <figure className={styles.figure}>
      <div className={styles.box}>
        <div className={styles.stage}>
          <img
            src={getImageUrl(inspection.image_url)}
            alt={`Foto ${inspection.structure}`}
            className={styles.photo}
          />
          {canShowLines && showLines && (
            <img
              src={getImageUrl(inspection.overlay_url)}
              alt="Garis retakan yang terdeteksi"
              className={styles.overlay}
            />
          )}
        </div>
      </div>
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
