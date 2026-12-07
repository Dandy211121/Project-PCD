import React, { useRef, useState } from 'react';
import { predictCrackImage } from '../services/api';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { IconUpload } from '../components/ui/Icons';
import styles from './UploadPage.module.css';

export function UploadPage({ onUploaded, onNotify }) {
  const [dropState, setDropState] = useState('idle'); // idle | drag-over | uploading | error
  const [fileName, setFileName] = useState('');
  const [structure, setStructure] = useState('');
  const [category, setCategory] = useState('Beton');
  const [rejected, setRejected] = useState(null); // { file, reason }
  const inputRef = useRef(null);

  const handleFile = async (file, { force = false } = {}) => {
    if (!file || dropState === 'uploading') return;
    if (!file.type.startsWith('image/')) {
      setDropState('error');
      onNotify('error', 'File harus berupa gambar (JPG atau PNG).');
      setTimeout(() => setDropState('idle'), 900);
      return;
    }

    setFileName(file.name);
    setRejected(null);
    setDropState('uploading');
    try {
      const result = await predictCrackImage(file, {
        structure: structure.trim() || file.name,
        category,
        force,
      });
      setDropState('idle');
      setStructure('');
      if (inputRef.current) inputRef.current.value = '';
      await onUploaded(result.id);
    } catch (err) {
      if (inputRef.current) inputRef.current.value = '';
      if (err.code === 'not_wall') {
        setDropState('idle');
        setRejected({ file, reason: err.message });
        return;
      }
      setDropState('error');
      onNotify('error', `${err.message}. Pastikan server berjalan.`);
      setTimeout(() => setDropState('idle'), 1200);
    }
  };

  const busy = dropState === 'uploading';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Unggah foto</h1>
          <p className="page-sub">
            Unggah foto permukaan beton, dinding, jembatan, atau jalan untuk diperiksa retakannya.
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
              disabled={busy}
              onChange={(e) => setStructure(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">Jenis struktur</span>
            <select
              className="input"
              value={category}
              disabled={busy}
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
          aria-label="Pilih foto untuk diperiksa"
          aria-busy={busy}
          className={`${styles.dropzone} ${
            dropState === 'drag-over'
              ? styles.dragOver
              : dropState === 'error'
                ? styles.errorState
                : ''
          }`}
          onClick={() => !busy && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (!busy && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDropState('drag-over');
          }}
          onDragLeave={() => {
            if (dropState === 'drag-over') setDropState('idle');
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dropState === 'drag-over') setDropState('idle');
            handleFile(e.dataTransfer.files?.[0]);
          }}
        >
          {busy && (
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
          <div className={styles.dropTitle}>
            {busy ? `Memeriksa ${fileName}...` : 'Seret foto ke sini, atau klik untuk memilih'}
          </div>
          <p className={styles.dropDesc}>
            {busy
              ? 'Hasil akan langsung ditampilkan setelah selesai.'
              : 'Format JPG atau PNG. Foto yang terang, fokus, dan tegak lurus memberi hasil terbaik.'}
          </p>
        </div>

        {rejected && (
          <div className={styles.rejected} role="alert">
            <div>
              <strong>Foto ditolak: {rejected.file.name}</strong>
              <p>{rejected.reason}</p>
            </div>
            <div className={styles.rejectedActions}>
              <Button variant="secondary" size="sm" onClick={() => setRejected(null)}>
                Pilih foto lain
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleFile(rejected.file, { force: true })}
              >
                Ini foto tembok, tetap periksa
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
