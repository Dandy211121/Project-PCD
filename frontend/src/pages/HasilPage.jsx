import React, { useState } from 'react';
import { deleteInspection } from '../services/api';
import { ResultGuide } from '../components/ResultGuide';
import { ResultImage } from '../components/ResultImage';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { SEVERITY_META, conditionLabel, formatPercent, isCrack, needsCheck } from '../utils/severity';
import styles from './HasilPage.module.css';

export function HasilPage({ inspection, onGoUpload, onGoReport, onDeleted, onNotify }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
      <div className="page-head">
        <div>
          <h1 className="page-title">{inspection.structure}</h1>
          <p className="page-sub">
            {inspection.category} · {inspection.created_at}
          </p>
        </div>
        <div className={styles.actions}>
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
            {!needsCheck(inspection) && (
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
        </Card>
      </div>

      <div style={{ marginTop: 'var(--space-6)' }}>
        <ResultGuide inspection={inspection} />
      </div>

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
