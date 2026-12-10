/**
 * Halaman Unggah Foto: memungkinkan pengguna mengunggah satu foto maupun banyak
 * foto sekaligus (batch) melalui klik atau drag-and-drop, lengkap dengan metadata
 * lokasi/struktur dan opsi "Tetap periksa" (force) jika foto ditolak validasi dinding.
 */
import React, { useRef, useState } from 'react';
import { predictCrackImage } from '../services/api';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { IconUpload } from '../components/ui/Icons';
import { STRUCTURE_CATEGORIES, conditionLabel, needsCheck } from '../utils/severity';
import styles from './UploadPage.module.css';

// Ekstensi gambar yang diterima saat memilih folder (sebagian browser tidak mengisi file.type)
const IMAGE_EXT = /\.(jpe?g|png|webp|bmp)$/i;

/** Mengembalikan true bila file adalah gambar (dicek dari tipe MIME atau ekstensi). */
function isImageFile(file) {
  return Boolean(file) && ((file.type || '').startsWith('image/') || IMAGE_EXT.test(file.name || ''));
}

/** Membuat ID kelompok unggahan berdasarkan waktu, mis. BATCH-20261210-181530. */
function makeBatchId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `BATCH-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Membaca seluruh file di dalam folder yang di-drag (termasuk subfolder) lewat FileSystem Entry API. */
async function readDroppedEntries(items) {
  const entries = Array.from(items || [])
    .map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null))
    .filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return null;

  const files = [];
  const walk = async (entry, prefix) => {
    if (entry.isFile) {
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      Object.defineProperty(file, 'relPath', { value: `${prefix}${file.name}` });
      files.push(file);
      return;
    }
    const reader = entry.createReader();
    // readEntries mengembalikan maksimal ~100 entri per panggilan, jadi dibaca berulang sampai habis
    for (;;) {
      const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      if (batch.length === 0) break;
      for (const child of batch) await walk(child, `${prefix}${entry.name}/`);
    }
  };
  for (const entry of entries) await walk(entry, '');
  const folderName = entries.find((e) => e.isDirectory)?.name || '';
  return { files, folderName };
}

/** Mengambil nama folder teratas dari file hasil pilih folder (webkitRelativePath) atau drag folder. */
function folderNameOf(files) {
  const path = files[0]?.webkitRelativePath || files[0]?.relPath || '';
  return path.includes('/') ? path.split('/')[0] : '';
}

export function UploadPage({ onUploaded, onBatchDone, onOpen, onOpenBatch, onNotify }) {
  const [dropState, setDropState] = useState('idle'); // idle | drag-over | uploading | error
  const [fileName, setFileName] = useState('');
  const [structure, setStructure] = useState('');
  const [category, setCategory] = useState('Beton');
  const [inspector, setInspector] = useState('');
  const [rejected, setRejected] = useState(null); // { file, reason } bila 1 foto ditolak validasi
  const [queue, setQueue] = useState([]); // daftar progres antrean saat unggah batch multi-foto
  const [lastBatch, setLastBatch] = useState(null); // { id, name, done, total } batch terakhir yang selesai
  const inputRef = useRef(null);
  const folderRef = useRef(null);

  /** Menyusun objek metadata unggahan; otomatis memberi nomor urut (#1, #2, ...) untuk unggah batch. */
  const buildMeta = (file, index, total, force = false, batchId = '') => {
    const baseStruct = structure.trim();
    // Untuk unggah folder tanpa nama lokasi, pakai path relatif (mis. "LantaiDua/foto3.jpg")
    const relPath = file.webkitRelativePath || file.relPath || file.name;
    const structName = baseStruct
      ? total > 1
        ? `${baseStruct} #${index + 1}`
        : baseStruct
      : relPath;
    return {
      structure: structName,
      category,
      inspector: inspector.trim(),
      force,
      batchId,
    };
  };

  /** Mengirim satu file foto ke API /predict lalu langsung membuka halaman hasil bila berhasil. */
  const handleSingleFile = async (file, { force = false } = {}) => {
    if (!file || dropState === 'uploading') return;
    if (!file.type.startsWith('image/')) {
      setDropState('error');
      onNotify('error', 'File harus berupa gambar (JPG atau PNG).');
      setTimeout(() => setDropState('idle'), 900);
      return;
    }

    setFileName(file.name);
    setRejected(null);
    setQueue([]);
    setDropState('uploading');
    try {
      const result = await predictCrackImage(file, buildMeta(file, 0, 1, force));
      setDropState('idle');
      setStructure('');
      if (inputRef.current) inputRef.current.value = '';
      await onUploaded(result.id);
    } catch (err) {
      if (inputRef.current) inputRef.current.value = '';
      // Jika ditolak karena bukan foto dinding, tampilkan panel konfirmasi agar user bisa memaksa analisis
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

  /** Menangani pemilihan 1 foto (langsung ke hasil) atau banyak foto (diproses berurutan dalam antrean). */
  const handleFiles = async (fileList, { folderName = '' } = {}) => {
    const files = Array.from(fileList || [])
      .filter(isImageFile)
      .sort((a, b) =>
        (a.webkitRelativePath || a.relPath || a.name).localeCompare(
          b.webkitRelativePath || b.relPath || b.name,
          undefined,
          { numeric: true }
        )
      );
    if (files.length === 0) {
      setDropState('error');
      onNotify(
        'error',
        folderName
          ? `Folder "${folderName}" tidak berisi file gambar (JPG, PNG, WEBP, atau BMP).`
          : 'Pilih minimal satu file gambar (JPG atau PNG).'
      );
      setTimeout(() => setDropState('idle'), 900);
      return;
    }
    if (files.length === 1 && !folderName) {
      await handleSingleFile(files[0]);
      return;
    }

    // Mode batch multi-foto / folder: semua foto diberi ID kelompok yang sama lalu diproses berurutan
    const batchId = makeBatchId();
    const batchName = folderName || folderNameOf(files) || structure.trim() || `${files.length} foto`;
    setRejected(null);
    setLastBatch(null);
    setDropState('uploading');
    const initialQueue = files.map((file, idx) => ({
      batchId,
      uid: `${Date.now()}-${idx}`,
      file,
      index: idx,
      total: files.length,
      status: 'pending', // pending | uploading | done | rejected | error
      result: null,
      error: '',
    }));
    setQueue(initialQueue);

    let successCount = 0;
    for (let i = 0; i < initialQueue.length; i += 1) {
      const item = initialQueue[i];
      setFileName(`${item.file.name} (${i + 1}/${files.length})`);
      setQueue((prev) =>
        prev.map((q) => (q.uid === item.uid ? { ...q, status: 'uploading' } : q))
      );
      try {
        const res = await predictCrackImage(
          item.file,
          buildMeta(item.file, item.index, item.total, false, batchId)
        );
        successCount += 1;
        setQueue((prev) =>
          prev.map((q) => (q.uid === item.uid ? { ...q, status: 'done', result: res } : q))
        );
      } catch (err) {
        const nextStatus = err.code === 'not_wall' ? 'rejected' : 'error';
        setQueue((prev) =>
          prev.map((q) =>
            q.uid === item.uid ? { ...q, status: nextStatus, error: err.message } : q
          )
        );
      }
    }

    if (inputRef.current) inputRef.current.value = '';
    if (folderRef.current) folderRef.current.value = '';
    setDropState('idle');
    if (successCount > 0) {
      await onBatchDone?.();
      setLastBatch({ id: batchId, name: batchName, done: successCount, total: files.length });
      onNotify('success', `${successCount} dari ${files.length} foto selesai diperiksa.`);
      // Bila semua foto berhasil, langsung buka laporan gabungan yang sudah diurutkan per keparahan
      if (successCount === files.length) onOpenBatch?.(batchId);
    }
  };

  /** Menangani file yang di-drop: bila berisi folder, seluruh isi folder (dan subfolder) dibaca. */
  const handleDrop = async (dataTransfer) => {
    try {
      const dropped = await readDroppedEntries(dataTransfer.items);
      if (dropped) {
        await handleFiles(dropped.files, { folderName: dropped.folderName });
        return;
      }
    } catch {
      // Browser tidak mendukung pembacaan folder; lanjut sebagai daftar file biasa
    }
    handleFiles(dataTransfer.files);
  };

  /** Mengulang analisis satu item batch yang ditolak dengan parameter force=true. */
  const retryBatchForce = async (item) => {
    setQueue((prev) =>
      prev.map((q) => (q.uid === item.uid ? { ...q, status: 'uploading', error: '' } : q))
    );
    try {
      const res = await predictCrackImage(
        item.file,
        buildMeta(item.file, item.index, item.total, true, item.batchId)
      );
      setQueue((prev) =>
        prev.map((q) => (q.uid === item.uid ? { ...q, status: 'done', result: res } : q))
      );
      setLastBatch((prev) => (prev && prev.id === item.batchId ? { ...prev, done: prev.done + 1 } : prev));
      await onBatchDone?.();
    } catch (err) {
      setQueue((prev) =>
        prev.map((q) => (q.uid === item.uid ? { ...q, status: 'error', error: err.message } : q))
      );
    }
  };

  const busy = dropState === 'uploading';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Unggah foto</h1>
          <p className="page-sub">
            Unggah satu atau banyak foto permukaan beton, dinding, jembatan, atau jalan sekaligus.
          </p>
        </div>
      </div>

      <Card>
        {/* Form metadata opsional yang ikut disimpan bersama hasil analisis */}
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
              {STRUCTURE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field-label">Nama inspektur (opsional)</span>
            <input
              type="text"
              className="input"
              placeholder="Misalnya Ir. Bagas Pratama"
              value={inspector}
              disabled={busy}
              onChange={(e) => setInspector(e.target.value)}
            />
          </label>
        </div>

        {/* Area drag-and-drop & pemilih file gambar (mendukung keyboard Enter/Space) */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Pilih satu atau beberapa foto untuk diperiksa"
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
            handleDrop(e.dataTransfer);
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
            multiple
            className="sr-only"
            onChange={(e) => handleFiles(e.target.files)}
          />

          <div className={styles.dropIcon}>
            <IconUpload size={20} />
          </div>
          <div className={styles.dropTitle}>
            {busy ? `Memeriksa ${fileName}...` : 'Seret satu atau banyak foto ke sini, atau klik untuk memilih'}
          </div>
          <p className={styles.dropDesc}>
            {busy
              ? 'Proses berjalan otomatis berurutan.'
              : 'Format JPG atau PNG. Pilih banyak foto sekaligus, atau seret satu folder ke sini.'}
          </p>
        </div>

        {/* Tombol impor folder: hasil seluruh foto digabung menjadi satu laporan berperingkat */}
        <div className={styles.folderRow}>
          {/* Pemilih folder: semua gambar di folder (termasuk subfolder) diperiksa sekaligus */}
          <input
            ref={folderRef}
            type="file"
            webkitdirectory=""
            directory=""
            multiple
            className="sr-only"
            onChange={(e) => handleFiles(e.target.files, { folderName: folderNameOf(Array.from(e.target.files || [])) })}
          />
          <Button variant="secondary" disabled={busy} onClick={() => folderRef.current?.click()}>
            Pilih folder foto
          </Button>
          <span className={styles.folderHint}>
            Semua foto di dalam folder diperiksa, lalu digabung menjadi satu laporan yang diurutkan dari
            kerusakan paling parah.
          </span>
        </div>

        {/* Peringatan jika 1 foto ditolak validasi bukan-dinding, disertai tombol paksa periksa */}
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
                onClick={() => handleSingleFile(rejected.file, { force: true })}
              >
                Ini foto tembok, tetap periksa
              </Button>
            </div>
          </div>
        )}

        {/* Daftar progres dan hasil per file ketika pengguna mengunggah banyak foto (batch) */}
        {queue.length > 0 && (
          <div className={styles.batchWrap}>
            <div className={styles.batchHeader}>
              <strong>Hasil unggah batch ({queue.filter((q) => q.status === 'done').length}/{queue.length} selesai)</strong>
              {!busy && (
                <div className={styles.batchHeaderActions}>
                  {lastBatch && lastBatch.done > 0 && (
                    <Button variant="primary" size="sm" onClick={() => onOpenBatch?.(lastBatch.id)}>
                      Lihat laporan gabungan ({lastBatch.done} foto)
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setQueue([])}>
                    Bersihkan daftar
                  </Button>
                </div>
              )}
            </div>
            <ul className={styles.batchList}>
              {queue.map((item) => (
                <li key={item.uid} className={styles.batchRow}>
                  <div className={styles.batchMain}>
                    <span className={styles.batchName}>{item.file.name}</span>
                    {item.status === 'pending' && <span className={styles.batchMeta}>Menunggu...</span>}
                    {item.status === 'uploading' && <span className={styles.batchMeta}>Memeriksa...</span>}
                    {item.status === 'done' && item.result && (
                      <span className={styles.batchMeta}>
                        {conditionLabel(item.result)}
                      </span>
                    )}
                    {(item.status === 'rejected' || item.status === 'error') && (
                      <span className={styles.batchErr}>{item.error}</span>
                    )}
                  </div>
                  <div className={styles.batchActions}>
                    {item.status === 'done' && item.result && (
                      <>
                        {!needsCheck(item.result) && (
                          <SeverityBadge
                            severity={item.result.severity}
                            predictedClass={item.result.predicted_class}
                          />
                        )}
                        <Button variant="secondary" size="sm" onClick={() => onOpen?.(item.result.id)}>
                          Lihat hasil
                        </Button>
                      </>
                    )}
                    {item.status === 'rejected' && (
                      <Button variant="secondary" size="sm" onClick={() => retryBatchForce(item)}>
                        Tetap periksa
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
