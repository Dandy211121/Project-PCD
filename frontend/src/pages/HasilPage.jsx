/**
 * Halaman Detail Hasil Pemeriksaan: menampilkan foto beserta overlay garis retakan,
 * ringkasan status & metrik keparahan, panduan rekomendasi perbaikan, form koreksi
 * label untuk retraining, serta modal edit metadata dan konfirmasi hapus.
 */
import React, { useState } from 'react';
import {
  deleteInspection,
  submitInspectionFeedback,
  updateInspection,
} from '../services/api';
import { ResultGuide } from '../components/ResultGuide';
import { ResultImage } from '../components/ResultImage';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import {
  FEEDBACK_CLASSES,
  SEVERITY_META,
  STRUCTURE_CATEGORIES,
  conditionLabel,
  formatPercent,
  isCrack,
  needsCheck,
} from '../utils/severity';
import styles from './HasilPage.module.css';

export function HasilPage({
  inspection,
  onGoUpload,
  onGoReport,
  onUpdated,
  onDeleted,
  onNotify,
}) {
  // State modal konfirmasi penghapusan inspeksi
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // State modal edit metadata (lokasi, jenis struktur, inspektur)
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    structure: '',
    category: 'Beton',
    inspector: '',
  });

  // State form koreksi hasil (feedback) untuk disimpan ke dataset latihan
  const [fbClass, setFbClass] = useState('0_normal_smooth');
  const [fbComment, setFbComment] = useState('');
  const [savingFb, setSavingFb] = useState(false);

  // Tampilan kosong apabila belum ada hasil inspeksi yang dipilih
  if (!inspection) {
    return (
      <Card>
        <EmptyState
          title="Belum ada hasil"
          description="Unggah foto struktur untuk melihat hasil pemeriksaannya di sini."
          action={
            <Button variant="primary" size="sm" onClick={onGoUpload}>
              Unggah foto
            </Button>
          }
        />
      </Card>
    );
  }

  const crack = isCrack(inspection);

  /** Mengisi nilai awal form edit dari data inspeksi aktif lalu membuka modal. */
  const openEditModal = () => {
    setEditForm({
      structure: inspection.structure || '',
      category: inspection.category || 'Beton',
      inspector: inspection.inspector === '-' ? '' : inspection.inspector || '',
    });
    setEditOpen(true);
  };

  /** Mengirim perubahan metadata inspeksi ke API PATCH /inspections/:id. */
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      await updateInspection(inspection.id, editForm);
      setEditOpen(false);
      await onUpdated?.();
      onNotify('success', 'Data pemeriksaan diperbarui.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  /** Mengirim koreksi label kelas ke backend agar foto disalin ke dataset latihan. */
  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setSavingFb(true);
    try {
      await submitInspectionFeedback(inspection.id, {
        correct_class: fbClass,
        comment: fbComment,
      });
      setFbComment('');
      await onUpdated?.();
      onNotify('success', 'Koreksi disimpan dan foto disalin ke dataset latihan.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSavingFb(false);
    }
  };

  /** Menghapus inspeksi secara permanen dari backend lalu mengarahkan ke halaman Riwayat. */
  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteInspection(inspection.id);
      setConfirmOpen(false);
      onNotify('success', `${inspection.structure} dihapus.`);
      await onDeleted();
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      {/* Header halaman: judul struktur, info waktu/inspektur, dan tombol aksi */}
      <div className="page-head">
        <div>
          <h1 className="page-title">{inspection.structure}</h1>
          <p className="page-sub">
            {inspection.category} · {inspection.created_at}
            {inspection.inspector && inspection.inspector !== '-' ? ` · Inspektur: ${inspection.inspector}` : ''}
          </p>
        </div>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={openEditModal}>
            Edit info
          </Button>
          <Button variant="primary" onClick={onGoReport}>
            Lihat laporan
          </Button>
          <Button variant="linkDanger" onClick={() => setConfirmOpen(true)}>
            Hapus
          </Button>
        </div>
      </div>

      {/* Grid utama: pratinjau foto + overlay di kiri, ringkasan fakta keparahan di kanan */}
      <div className={styles.layout}>
        <Card>
          <ResultImage inspection={inspection} />
        </Card>

        <Card>
          <div className={styles.status}>
            {needsCheck(inspection) ? (
              <span className={styles.checkBadge}>Perlu dicek</span>
            ) : (
              <SeverityBadge severity={inspection.severity} predictedClass={inspection.predicted_class} />
            )}
            <div className={styles.statusText}>{conditionLabel(inspection)}</div>
          </div>
          <dl className={styles.facts}>
            <div>
              <dt>Kondisi</dt>
              <dd>
                {crack ? 'Ada retakan' : needsCheck(inspection) ? 'Belum pasti' : 'Tidak ada retakan'}
              </dd>
            </div>
            {crack && (
              <>
                <div>
                  <dt>Tingkat keparahan</dt>
                  <dd>{SEVERITY_META[inspection.severity]?.label || '-'}</dd>
                </div>
                <div>
                  <dt>Jumlah retakan</dt>
                  <dd className="mono-num">{inspection.crack_count || 1} garis</dd>
                </div>
                <div>
                  <dt>Luas area retakan</dt>
                  <dd className="mono-num">{formatPercent(inspection.crack_ratio)} dari foto</dd>
                </div>
              </>
            )}
          </dl>
        </Card>
      </div>

      {/* Panel penjelasan kondisi dan saran tindakan perbaikan */}
      <div style={{ marginTop: 'var(--space-6)' }}>
        <ResultGuide inspection={inspection} />
      </div>

      {/* Panel lipat (accordion) untuk mengirim koreksi label bila prediksi kurang tepat */}
      <div style={{ marginTop: 'var(--space-6)' }}>
        <Card>
          <details className={styles.feedbackBox} open={Boolean(inspection.feedback)}>
            <summary>
              {inspection.feedback
                ? `Koreksi tercatat: ${inspection.feedback.correct_label || inspection.feedback.correct_class}`
                : 'Hasil tidak sesuai? Kirim koreksi untuk latihan model berikutnya'}
            </summary>
            {inspection.feedback && (
              <p className={styles.fbSaved}>
                Disimpan pada <span className="mono-num">{inspection.feedback.updated_at}</span> ke{' '}
                <code>{inspection.feedback.saved_to || 'dataset_mentah/foto_sendiri'}</code>.
                {inspection.feedback.comment ? ` Catatan: "${inspection.feedback.comment}"` : ''}
              </p>
            )}
            <form onSubmit={handleFeedbackSubmit} className={styles.fbForm}>
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Label yang seharusnya benar</span>
                  <select
                    className="input"
                    value={fbClass}
                    onChange={(e) => setFbClass(e.target.value)}
                  >
                    {FEEDBACK_CLASSES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Alasan (opsional)</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="Mis. ini bayangan kabel, bukan retakan"
                    value={fbComment}
                    onChange={(e) => setFbComment(e.target.value)}
                  />
                </label>
              </div>
              <div style={{ marginTop: 'var(--space-3)' }}>
                <Button type="submit" variant="secondary" size="sm" disabled={savingFb}>
                  {savingFb ? 'Menyimpan...' : 'Simpan koreksi ke dataset latihan'}
                </Button>
              </div>
            </form>
          </details>
        </Card>
      </div>

      {/* Modal untuk mengubah metadata lokasi, jenis struktur, dan nama inspektur */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit info pemeriksaan">
        <form onSubmit={handleSaveEdit} className="stack-sm">
          <label className="field">
            <span className="field-label">Lokasi / nama struktur</span>
            <input
              type="text"
              className="input"
              required
              value={editForm.structure}
              onChange={(e) => setEditForm((f) => ({ ...f, structure: e.target.value }))}
            />
          </label>
          <div className="form-grid">
            <label className="field">
              <span className="field-label">Jenis struktur</span>
              <select
                className="input"
                value={editForm.category}
                onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
              >
                {STRUCTURE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Nama inspektur</span>
              <input
                type="text"
                className="input"
                value={editForm.inspector}
                onChange={(e) => setEditForm((f) => ({ ...f, inspector: e.target.value }))}
              />
            </label>
          </div>
          <div className="form-actions">
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={savingEdit}>
              {savingEdit ? 'Menyimpan...' : 'Simpan perubahan'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal konfirmasi sebelum menghapus data inspeksi secara permanen */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Hapus hasil ini?"
      >
        <p className={styles.confirmText}>
          Hasil pemeriksaan <strong>{inspection.structure}</strong> beserta fotonya akan dihapus
          permanen dan tidak bisa dikembalikan.
        </p>
        <div className="form-actions">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
            Batal
          </Button>
          <Button variant="danger" disabled={deleting} onClick={handleDelete}>
            {deleting ? 'Menghapus...' : 'Hapus'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
