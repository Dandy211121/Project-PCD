import React, { useEffect, useRef, useState } from 'react';
import { getImageUrl, predictCrackImage } from '../services/api';
import { RecommendationPanel } from '../components/RecommendationPanel';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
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
      onNotify('error', 'Format file tidak didukung. Unggah gambar JPG atau PNG.');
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
        `Tersimpan sebagai ${result.id}: ${result.predicted_class}, ${(result.confidence * 100).toFixed(1)}%`
      );
    } catch (err) {
      setDropState('error');
      setStepIndex(-1);
      onNotify(
        'error',
        `${err.message}. Pastikan backend berjalan di http://localhost:8000.`
      );
      setTimeout(() => setDropState('idle'), 1200);
    }
  };

  const statusText =
    dropState === 'uploading'
      ? `Memproses ${fileName}`
      : dropState === 'done'
        ? `${fileName} tersimpan sebagai ${prediction?.id}`
        : 'Seret gambar ke sini, atau klik untuk memilih file';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Unggah dan analisis</h1>
          <p className="page-sub">
            Unggah foto permukaan beton, dinding, jembatan, atau jalan. ResNet-18 mengklasifikasikan retakannya dan hasilnya langsung disimpan.
          </p>
        </div>
      </div>

      <Card>
        <div className="form-grid" style={{ marginBottom: 'var(--space-5)' }}>
          <label className="field">
            <span className="field-label">Lokasi atau nama struktur</span>
            <input
              type="text"
              className="input"
              placeholder="Misalnya Jembatan Cisadane, pilar 3"
              value={structure}
              onChange={(e) => setStructure(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">Kategori struktur</span>
            <select
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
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
          {dropState === 'uploading' && (
            <div className={styles.scanOverlay} aria-hidden="true">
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
            <IconUpload size={20} />
          </div>

          <div className={styles.dropTitle}>{statusText}</div>
          <p className={styles.dropDesc}>Format JPG atau PNG. Gambar dikirim ke backend FastAPI.</p>
        </div>

        <ol className={styles.stepper} aria-label="Tahapan analisis">
          {PIPELINE_STEPS.map((label, idx) => {
            const isDone = dropState === 'done' || (stepIndex > idx && dropState === 'uploading');
            const isActive = dropState === 'uploading' && stepIndex === idx;

            return (
              <li
                key={label}
                className={`${styles.step} ${isDone ? styles.stepDone : isActive ? styles.stepActive : ''}`}
                aria-current={isActive ? 'step' : undefined}
              >
                <span className={styles.stepName}>{label}</span>
                {isActive && <span className={styles.spinner} aria-hidden="true" />}
                {isDone && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square" aria-hidden="true">
                    <path d="M4 13 9 18 20 6" className={styles.checkPath} />
                  </svg>
                )}
              </li>
            );
          })}
        </ol>

        {prediction && (
          <div className={styles.result}>
            <div className={styles.previewBox}>
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt={`Pratinjau ${prediction.filename}`}
                  className={styles.previewImg}
                />
              )}
              {prediction.overlay_url && (
                <img
                  src={getImageUrl(prediction.overlay_url)}
                  alt="Garis tepi retakan"
                  className={styles.previewOverlay}
                />
              )}
            </div>

            <div className={styles.resultMain}>
              <div className={styles.resultHeader}>
                <div>
                  <div className={styles.resultLabel}>Hasil klasifikasi untuk {prediction.id}</div>
                  <div className={styles.resultClass}>{prediction.predicted_class}</div>
                </div>
                <div className={`${styles.resultConf} mono-num`}>
                  {(prediction.confidence * 100).toFixed(2)}%
                </div>
              </div>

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
                <ul className={styles.probList}>
                  {Object.entries(prediction.probabilities || {}).map(([cls, prob]) => (
                    <li key={cls}>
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
                    </li>
                  ))}
                </ul>
              )}

              {prediction.id && (
                <div className={styles.actions}>
                  <Button variant="primary" onClick={() => onOpenInspection(prediction.id)}>
                    Buka detail inspeksi
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      {prediction && (
        <div style={{ marginTop: 'var(--space-6)' }}>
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
