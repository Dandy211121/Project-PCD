import React, { useMemo, useState } from 'react';
import {
  deleteInspection,
  getImageUrl,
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
  inspections = [],
  onOpen,
  onGoUpload,
  onGoReport,
  onUpdated,
  onDeleted,
  onNotify,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit metadata (lokasi, jenis struktur, inspektur)
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    structure: '',
    category: 'Beton',
    inspector: '',
  });

  // Koreksi hasil (feedback)
  const [fbClass, setFbClass] = useState('0_normal_smooth');
  const [fbComment, setFbComment] = useState('');
  const [savingFb, setSavingFb] = useState(false);

  // Perbandingan waktu ke waktu
  const otherInspections = useMemo(
    () => (inspection ? inspections.filter((i) => i.id !== inspection.id) : []),
    [inspections, inspection]
  );
  const sameLocationMatches = useMemo(() => {
    if (!inspection) return [];
    const base = (inspection.structure || '').trim().toLowerCase().replace(/\s*#\d+$/, '');
    return otherInspections.filter((i) => {
      const target = (i.structure || '').trim().toLowerCase().replace(/\s*#\d+$/, '');
      return base && target && (target === base || target.includes(base) || base.includes(target));
    });
  }, [inspection, otherInspections]);

  const [compareId, setCompareId] = useState('');
  const activeCompare = useMemo(() => {
    if (compareId) return otherInspections.find((i) => i.id === compareId) || null;
    return sameLocationMatches[0] || null;
  }, [compareId, otherInspections, sameLocationMatches]);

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
  const cracksList = Array.isArray(inspection.cracks) ? inspection.cracks : [];
  const scores = Object.entries(inspection.probabilities || {}).sort((a, b) => b[1] - a[1]);

  const openEditModal = () => {
    setEditForm({
      structure: inspection.structure || '',
      category: inspection.category || 'Beton',
      inspector: inspection.inspector === '-' ? '' : inspection.inspector || '',
    });
    setEditOpen(true);
  };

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

  const compareDelta = activeCompare
    ? (() => {
        const diffRatio = (inspection.crack_ratio || 0) - (activeCompare.crack_ratio || 0);
        const diffCount = (inspection.crack_count || 0) - (activeCompare.crack_count || 0);
        let trend = 'Stabil';
        if (diffRatio > 0.002) trend = 'Membesar';
        else if (diffRatio < -0.002) trend = 'Mengecil';
        return { diffRatio, diffCount, trend };
      })()
    : null;

  return (
    <div>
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
            <div>
              <dt>Keyakinan hasil</dt>
              <dd className="mono-num">{formatPercent(inspection.confidence)}</dd>
            </div>
          </dl>

          {scores.length > 0 && (
            <details className={styles.scores}>
              <summary>Rincian skor pemeriksaan</summary>
              <ul className={styles.scoreList}>
                {scores.map(([label, value]) => (
                  <li key={label}>
                    <div className={styles.scoreTop}>
                      <span>{label}</span>
                      <span className="mono-num">{formatPercent(value)}</span>
                    </div>
                    <div className={styles.scoreTrack}>
                      <div className={styles.scoreFill} style={{ width: `${Math.round(value * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      </div>

      {crack && cracksList.length > 0 && (
        <div style={{ marginTop: 'var(--space-6)' }}>
          <Card>
            <h2 className={styles.sectionTitle}>
              Rincian retakan terdeteksi ({cracksList.length} segmen)
            </h2>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Lebar maks (px)</th>
                    <th>Lebar rata-rata (px)</th>
                    <th>Panjang (px)</th>
                    <th>Luas (px)</th>
                  </tr>
                </thead>
                <tbody>
                  {cracksList.map((c) => (
                    <tr key={c.id}>
                      <td className="mono-num">#{c.id}</td>
                      <td className="mono-num">{c.max_width_px} px</td>
                      <td className="mono-num">{c.avg_width_px} px</td>
                      <td className="mono-num">{c.length_px} px</td>
                      <td className="mono-num">{c.area_px}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <div style={{ marginTop: 'var(--space-6)' }}>
        <ResultGuide inspection={inspection} />
      </div>

      {otherInspections.length > 0 && (
        <div style={{ marginTop: 'var(--space-6)' }}>
          <Card>
            <div className={styles.compareHead}>
              <div>
                <h2 className={styles.sectionTitle}>Bandingkan perkembangan dari waktu ke waktu</h2>
                <p className={styles.sectionSub}>
                  {sameLocationMatches.length > 0
                    ? `Ditemukan ${sameLocationMatches.length} pemeriksaan lain di lokasi serupa.`
                    : 'Pilih pemeriksaan sebelumnya untuk membandingkan perubahan retakan.'}
                </p>
              </div>
              <select
                className="input"
                style={{ width: 'auto', minWidth: '240px' }}
                value={activeCompare?.id || ''}
                onChange={(e) => setCompareId(e.target.value)}
                aria-label="Pilih pemeriksaan pembanding"
              >
                <option value="">-- Pilih pembanding --</option>
                {otherInspections.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.structure} ({item.date})
                  </option>
                ))}
              </select>
            </div>

            {activeCompare && compareDelta && (
              <div className={styles.compareBody}>
                <div className={styles.compareStats}>
                  <div>
                    <span>Tren perkembangan</span>
                    <strong>{compareDelta.trend}</strong>
                  </div>
                  <div>
                    <span>Selisih luas area</span>
                    <strong className="mono-num">
                      {compareDelta.diffRatio >= 0 ? '+' : ''}
                      {formatPercent(compareDelta.diffRatio)}
                    </strong>
                  </div>
                  <div>
                    <span>Selisih jumlah retakan</span>
                    <strong className="mono-num">
                      {compareDelta.diffCount >= 0 ? '+' : ''}
                      {compareDelta.diffCount}
                    </strong>
                  </div>
                </div>

                <div className={styles.compareGrid}>
                  <div className={styles.compareCol}>
                    <div className={styles.compareMeta}>
                      <strong>Pembanding: {activeCompare.structure}</strong>
                      <span className="mono-num">{activeCompare.created_at}</span>
                    </div>
                    <img
                      src={getImageUrl(activeCompare.image_url)}
                      alt={activeCompare.structure}
                      className={styles.compareImg}
                    />
                    <div className={styles.compareFoot}>
                      <span>
                        {conditionLabel(activeCompare)} · area {formatPercent(activeCompare.crack_ratio)}
                      </span>
                      <Button variant="ghost" size="sm" onClick={() => onOpen?.(activeCompare.id)}>
                        Buka
                      </Button>
                    </div>
                  </div>

                  <div className={styles.compareCol}>
                    <div className={styles.compareMeta}>
                      <strong>Saat ini: {inspection.structure}</strong>
                      <span className="mono-num">{inspection.created_at}</span>
                    </div>
                    <img
                      src={getImageUrl(inspection.image_url)}
                      alt={inspection.structure}
                      className={styles.compareImg}
                    />
                    <div className={styles.compareFoot}>
                      <span>
                        {conditionLabel(inspection)} · area {formatPercent(inspection.crack_ratio)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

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
