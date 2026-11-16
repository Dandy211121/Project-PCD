import React, { useEffect, useRef, useState } from 'react';
import { getImageUrl, predictCrackImage } from '../services/api';
import { RecommendationPanel } from '../components/RecommendationPanel';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { IconUpload } from '../components/ui/Icons';
import styles from './UploadPage.module.css';

const PIPELINE_STEPS = [
  'Mengunggah',
  'Pra-proses',
  'Mendeteksi',
  'Menyimpan',
  'Selesai',
];

export function UploadPage({ onOpenInspection, onDataChanged, onNotify }) {
  const [dropState, setDropState] = useState('idle'); // idle | drag-over | uploading | done | error
  const [stepIndex, setStepIndex] = useState(-1);
  const [fileName, setFileName] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [prediction, setPrediction] = useState(null);
  const [structure, setStructure] = useState('');
  const [category, setCategory] = useState('Beton');
  const inputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setDropState('error');
      onNotify('error', 'Format file tidak didukung. Unggah gambar JPG/PNG.');
      setTimeout(() => setDropState('idle'), 900);
      return;
    }

    setPrediction(null);
    setFileName(file.name);
    setPreviewUrl(URL.createObjectURL(file));
    setDropState('uploading');
    setStepIndex(0);

    try {
      setStepIndex(1);
      const stepTimer = setTimeout(() => setStepIndex(2), 180);
      const result = await predictCrackImage(file, {
        structure: structure.trim() || file.name,
        category,
      });
      clearTimeout(stepTimer);

      setStepIndex(3);
      await onDataChanged();
      setStepIndex(4);
      setDropState('done');
      setPrediction(result);
      onNotify(
        'success',
        `Tersimpan (${result.id}): ${result.predicted_class} (${(result.confidence * 100).toFixed(1)}%)`
      );
    } catch (err) {
      setDropState('error');
      setStepIndex(-1);
      onNotify(
        'error',
        `${err.message}. Pastikan backend berjalan di http://localhost:8000`
      );
      setTimeout(() => setDropState('idle'), 1200);
    }
  };

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.title}>Upload & Analisis Gambar Struktur</h1>
        <p className={styles.subtitle}>
          Unggah foto permukaan beton, dinding, atau jembatan untuk klasifikasi ResNet-18 dan simpan otomatis ke SQLite
        </p>
      </div>

      <Card>
        <CardHeader
          title="Unggah Citra Inspeksi"
          subtitle="Terhubung ke FastAPI ResNet-18 + SQLite"
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 'var(--space-3)',
            marginBottom: 'var(--space-4)',
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Lokasi / Nama Struktur</span>
            <input
              type="text"
              placeholder="Misal: Jembatan Cisadane Pier 3"
              value={structure}
              onChange={(e) => setStructure(e.target.value)}
              style={{
                height: '36px',
                padding: '0 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Kategori Struktur</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{
                height: '36px',
                padding: '0 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="Beton">Beton</option>
              <option value="Jembatan">Jembatan</option>
              <option value="Dinding">Dinding</option>
              <option value="Jalan">Jalan</option>
            </select>
          </label>
        </div>

        <div
          role="button"
          tabIndex={0}
          aria-label="Area unggah gambar struktur"
          className={`${styles.dropzone} ${
            dropState === 'drag-over'
              ? styles.dragOver
              : dropState === 'error'
                ? styles.errorState
                : ''
          }`}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (dropState !== 'uploading') setDropState('drag-over');
          }}
          onDragLeave={() => {
            if (dropState === 'drag-over') setDropState('idle');
          }}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            handleFile(file);
          }}
        >
          <svg className={styles.borderSvg} aria-hidden="true">
            <rect
              x="1"
              y="1"
              width="calc(100% - 2px)"
              height="calc(100% - 2px)"
              rx="12"
              className={styles.borderRect}
            />
          </svg>

          {dropState === 'uploading' && (
            <div className={`${styles.scanOverlay} motion-disable-reduced`} aria-hidden="true">
              <div className={styles.scanLine} />
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          <div className={styles.dropIcon}>
            <IconUpload size={22} />
          </div>

          <div className={styles.dropTitle}>
            {dropState === 'uploading'
              ? `Memproses ${fileName}...`
              : dropState === 'done'
                ? `Tersimpan (${prediction?.id}): ${fileName}`
                : 'Seret & lepas gambar di sini, atau klik untuk memilih'}
          </div>
          <p className={styles.dropDesc}>
            Gambar akan dikirim ke backend FastAPI, diprediksi oleh ResNet-18, dan disimpan ke SQLite.
          </p>
        </div>

        {/* Pipeline Stepper */}
        <div className={styles.stepper} aria-label="Tahapan pipeline analisis">
          {PIPELINE_STEPS.map((label, idx) => {
            const isDone = dropState === 'done' || (stepIndex > idx && dropState === 'uploading');
            const isActive = dropState === 'uploading' && stepIndex === idx;

            return (
              <div
                key={label}
                className={`${styles.step} ${isDone ? styles.stepDone : isActive ? styles.stepActive : ''}`}
              >
                <div className={styles.stepTop}>
                  <span className="mono-num">0{idx + 1}</span>
                  {isActive && <span className={styles.spinner} aria-hidden="true" />}
                  {isDone && (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--sev-ringan)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 13 L10 18 L19 7" className={styles.checkPath} />
                    </svg>
                  )}
                </div>
                <span className={styles.stepName}>{label}</span>
              </div>
            );
          })}
        </div>

        {/* Real Prediction Result */}
        {prediction && (
          <div className={styles.resultCard}>
            <div className={styles.previewBox} style={{ position: 'relative' }}>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt={`Preview ${prediction.filename}`}
                  className={styles.previewImg}
                />
              )}
              {prediction.overlay_url && (
                <img
                  src={getImageUrl(prediction.overlay_url)}
                  alt="Garis tepi retakan"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    pointerEvents: 'none',
                  }}
                />
              )}
            </div>

            <div className={styles.resultMain}>
              <div className={styles.resultHeader}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Hasil Klasifikasi ResNet-18 ({prediction.id})
                  </div>
                  <div className={styles.resultClass}>{prediction.predicted_class}</div>
                </div>
                <div className="mono-num" style={{ fontSize: '18px', fontWeight: 700, color: 'var(--accent-text)' }}>
                  {(prediction.confidence * 100).toFixed(2)}%
                </div>
              </div>

              <div className={styles.probList}>
                {(prediction.predicted_class || '').toLowerCase().includes('tidak ada retakan') ? (
                  <div
                    style={{
                      padding: 'var(--space-3)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--sev-ringan-border)',
                      backgroundColor: 'var(--sev-ringan-bg)',
                      color: 'var(--sev-ringan-text)',
                      fontSize: '12.5px',
                      lineHeight: 1.5,
                    }}
                  >
                    Permukaan terdeteksi <strong>mulus / utuh</strong> (tidak ditemukan celah retakan pada citra), sehingga skor 3 kelas retakan tidak diterapkan.
                  </div>
                ) : (
                  Object.entries(prediction.probabilities || {}).map(([cls, prob]) => (
                    <div key={cls} className={styles.probRow}>
                      <div className={styles.probTop}>
                        <span>{cls}</span>
                        <span className="mono-num">{(prob * 100).toFixed(2)}%</span>
                      </div>
                      <div className={styles.probTrack}>
                        <div
                          className={styles.probFill}
                          style={{ width: `${Math.round(prob * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {prediction?.id && (
          <div className={styles.actions}>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onOpenInspection(prediction.id)}
            >
              Buka {prediction.id} di Detail Inspeksi →
            </Button>
          </div>
        )}
      </Card>

      {prediction && (
        <div style={{ marginTop: 'var(--space-4)' }}>
          <RecommendationPanel
            confidence={prediction.confidence}
            severity={prediction.severity}
            predictedClass={prediction.predicted_class}
            category={prediction.category || category}
          />
        </div>
      )}
    </div>
  );
}
