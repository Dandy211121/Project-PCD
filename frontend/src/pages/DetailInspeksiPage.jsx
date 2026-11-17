import React, { useEffect, useRef, useState } from 'react';
import { SEVERITY_META } from '../data/mockData';
import { deleteInspection, getImageUrl, updateInspection } from '../services/api';
import { EditInspectionModal } from '../components/EditInspectionModal';
import { RecommendationPanel } from '../components/RecommendationPanel';
import { SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/EmptyState';
import { IconChevronLeft } from '../components/ui/Icons';
import { Modal } from '../components/ui/Modal';
import styles from './DetailInspeksiPage.module.css';

export function DetailInspeksiPage({
  inspection,
  onBack,
  onGoUpload,
  onDataChanged,
  onNotify,
}) {
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [showEdges, setShowEdges] = useState(true);
  const [splitPct, setSplitPct] = useState(100);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const viewportRef = useRef(null);

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNoteText(inspection?.notes || '');
  }, [inspection]);

  useEffect(() => {
    if (!isDraggingSplit) return undefined;

    const onMove = (e) => {
      if (!viewportRef.current) return;
      const rect = viewportRef.current.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(5, Math.min(95, pct)));
    };

    const onUp = () => setIsDraggingSplit(false);

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [isDraggingSplit]);

  if (!inspection) {
    return (
      <Card>
        <EmptyState
          title="Belum ada inspeksi dipilih"
          description="Unggah gambar struktur terlebih dahulu, atau pilih satu baris dari daftar Inspeksi."
          action={
            <Button variant="primary" size="sm" onClick={onGoUpload}>
              Unggah gambar
            </Button>
          }
        />
      </Card>
    );
  }

  const triggerScanDemo = () => {
    setIsScanning(true);
    setTimeout(() => setIsScanning(false), 1600);
  };

  const handleMarkStatus = async (newStatus) => {
    setSaving(true);
    try {
      await updateInspection(inspection.id, { status: newStatus });
      await onDataChanged();
      onNotify('success', `Inspeksi ${inspection.id} ditandai ${newStatus.toLowerCase()}.`);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNote = async () => {
    if (!noteText.trim()) {
      onNotify('error', 'Catatan tidak boleh kosong.');
      return;
    }
    setSaving(true);
    try {
      await updateInspection(inspection.id, { notes: noteText.trim() });
      await onDataChanged();
      setNoteModalOpen(false);
      onNotify('success', 'Catatan disimpan.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (payload) => {
    setSaving(true);
    try {
      await updateInspection(inspection.id, payload);
      await onDataChanged();
      setEditModalOpen(false);
      onNotify('success', `Inspeksi ${inspection.id} diperbarui.`);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await deleteInspection(inspection.id);
      await onDataChanged();
      setDeleteModalOpen(false);
      onNotify('success', `Inspeksi ${inspection.id} dihapus.`);
      onBack();
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(inspection, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inspection.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', `${inspection.id}.json diunduh.`);
  };

  const handleViewerKeyDown = (e) => {
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
    } else if (e.key === '-') {
      e.preventDefault();
      setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))));
    } else if (e.key === '0') {
      e.preventDefault();
      setZoom(1);
    }
  };

  const sevMeta = SEVERITY_META[inspection.severity] || SEVERITY_META.sedang;
  const isNormalWall = (inspection.predicted_class || '')
    .toLowerCase()
    .includes('tidak ada retakan');
  const hasOverlay = Boolean(inspection.overlay_url);

  return (
    <div>
      <button type="button" className={styles.back} onClick={onBack}>
        <IconChevronLeft size={14} />
        Kembali ke daftar
      </button>

      <div className={styles.topHeader}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <h1 className="page-title">{inspection.structure}</h1>
            <StatusBadge status={inspection.status} />
          </div>
          <dl className={styles.meta}>
            <div>
              <dt>ID</dt>
              <dd className="mono-num">{inspection.id}</dd>
            </div>
            <div>
              <dt>Inspektur</dt>
              <dd>{inspection.inspector}</dd>
            </div>
            <div>
              <dt>Dibuat</dt>
              <dd className="mono-num">{inspection.created_at}</dd>
            </div>
          </dl>
        </div>

        <div className={styles.actionsRow}>
          <Button size="sm" variant="secondary" onClick={() => setEditModalOpen(true)}>
            Edit data
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={saving || inspection.status === 'Ditinjau'}
            onClick={() => handleMarkStatus('Ditinjau')}
          >
            Tandai ditinjau
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={saving || inspection.status === 'Selesai'}
            onClick={() => handleMarkStatus('Selesai')}
          >
            Tandai selesai
          </Button>
          <Button size="sm" variant="primary" onClick={handleExportJson}>
            Ekspor JSON
          </Button>
          <Button size="sm" variant="linkDanger" onClick={() => setDeleteModalOpen(true)}>
            Hapus
          </Button>
        </div>
      </div>

      <div className="grid-12">
        <div className={`col-span-8 ${styles.column}`}>
          <Card className={styles.viewerCard}>
            <div className={styles.toolbar}>
              <div className={styles.toolGroup}>
                <SeverityBadge
                  severity={inspection.severity}
                  predictedClass={inspection.predicted_class}
                />
                <span className={`${styles.predicted} mono-num`}>
                  {inspection.predicted_class}, {(inspection.confidence * 100).toFixed(2)}%
                </span>
                {!isNormalWall && hasOverlay && (
                  <Chip
                    active={showEdges}
                    onClick={() => {
                      setShowEdges((v) => !v);
                      setSplitPct((v) => (v < 90 ? 100 : 60));
                    }}
                  >
                    Garis tepi retakan
                  </Chip>
                )}
              </div>

              <div className={styles.toolGroup}>
                {!isNormalWall && hasOverlay && showEdges && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSplitPct((p) => (p === 100 ? 50 : 100))}
                  >
                    {splitPct === 100 ? 'Bandingkan dengan asli' : 'Tampilkan overlay penuh'}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={triggerScanDemo}>
                  Simulasi pindai
                </Button>
                <div className={styles.zoomGroup} role="group" aria-label="Zoom">
                  <button
                    type="button"
                    className={styles.zoomBtn}
                    onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                    aria-label="Perkecil zoom"
                  >
                    −
                  </button>
                  <span className={`${styles.zoomValue} mono-num`}>{Math.round(zoom * 100)}%</span>
                  <button
                    type="button"
                    className={styles.zoomBtn}
                    onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                    aria-label="Perbesar zoom"
                  >
                    +
                  </button>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setZoom(1)}>
                  Reset
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setIsFullscreen((f) => !f)}>
                  {isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                </Button>
              </div>
            </div>

            <div
              ref={viewportRef}
              tabIndex={0}
              onKeyDown={handleViewerKeyDown}
              className={`${styles.viewport} ${isFullscreen ? styles.viewportFullscreen : ''}`}
              aria-label="Penampil foto struktur. Tombol plus, minus, dan nol untuk zoom."
            >
              <div className={styles.canvasStage} style={{ transform: `scale(${zoom})` }}>
                <div className={styles.imageBox}>
                  <img
                    src={getImageUrl(inspection.image_url)}
                    alt={inspection.structure}
                    className={styles.photo}
                    style={{ borderColor: sevMeta.colorVar }}
                  />
                  {showEdges && hasOverlay && (
                    <img
                      src={getImageUrl(inspection.overlay_url)}
                      alt="Garis tepi retakan hasil deteksi"
                      className={styles.overlay}
                      style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                    />
                  )}
                </div>
              </div>

              {showEdges && hasOverlay && splitPct < 100 && (
                <>
                  <span className={styles.splitTag} style={{ left: 10 }}>
                    Garis tepi
                  </span>
                  <span className={styles.splitTag} style={{ right: 10 }}>
                    Asli
                  </span>
                  <div
                    role="slider"
                    aria-label="Pembanding gambar asli dan garis tepi retakan"
                    aria-valuemin={5}
                    aria-valuemax={95}
                    aria-valuenow={Math.round(splitPct)}
                    tabIndex={0}
                    className={`${styles.splitHandle} ${
                      !isDraggingSplit ? styles.splitHandleSettling : ''
                    }`}
                    style={{ left: `${splitPct}%` }}
                    onMouseDown={() => setIsDraggingSplit(true)}
                    onTouchStart={() => setIsDraggingSplit(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(5, p - 4));
                      if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(95, p + 4));
                    }}
                  >
                    <div className={styles.splitKnob} aria-hidden="true">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
                        <path d="M8 6 2 12l6 6M16 6l6 6-6 6" />
                      </svg>
                    </div>
                  </div>
                </>
              )}

              {isScanning && (
                <div className={styles.scanLine} aria-hidden="true">
                  <div className={styles.scanBeam} />
                </div>
              )}
            </div>
          </Card>

          <RecommendationPanel
            confidence={inspection.confidence}
            severity={inspection.severity}
            predictedClass={inspection.predicted_class}
            category={inspection.category}
          />
        </div>

        <div className={`col-span-4 ${styles.column}`}>
          <Card compact>
            <CardHeader
              title={isNormalWall ? 'Hasil pemeriksaan permukaan' : 'Hasil klasifikasi'}
              subtitle={
                isNormalWall
                  ? 'Verifikasi pra-proses citra (PCD)'
                  : 'Probabilitas tiap kelas dari ResNet-18'
              }
            />
            <dl className={styles.specList}>
              <div>
                <dt>{isNormalWall ? 'Status deteksi' : 'Jenis retakan'}</dt>
                <dd>{inspection.predicted_class}</dd>
              </div>
              <div>
                <dt>Confidence</dt>
                <dd className="mono-num">{(inspection.confidence * 100).toFixed(2)}%</dd>
              </div>
              <div>
                <dt>Kategori</dt>
                <dd>{inspection.category}</dd>
              </div>
              <div>
                <dt>{isNormalWall ? 'Kondisi' : 'Keparahan'}</dt>
                <dd>{isNormalWall ? 'Normal / Utuh' : sevMeta.label}</dd>
              </div>
            </dl>

            {isNormalWall ? (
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
                Permukaan terdeteksi <strong>mulus / utuh</strong> (tidak ditemukan celah retakan pada citra), sehingga klasifikasi 3 kelas keparahan retakan tidak diterapkan.
              </div>
            ) : (
              <ul className={styles.probList}>
                {Object.entries(inspection.probabilities || {}).map(([cls, prob]) => (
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
          </Card>

          <Card compact>
            <CardHeader
              title="Catatan inspektur"
              action={
                <Button size="sm" variant="secondary" onClick={() => setNoteModalOpen(true)}>
                  {inspection.notes ? 'Edit' : 'Tambah'}
                </Button>
              }
            />
            <p className={styles.notes}>
              {inspection.notes ? inspection.notes : 'Belum ada catatan untuk inspeksi ini.'}
            </p>
          </Card>
        </div>
      </div>

      <Modal
        open={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title={`Catatan untuk ${inspection.id}`}
      >
        <textarea
          className={`input ${styles.notesTextarea}`}
          placeholder="Tulis catatan teknis dari inspeksi lapangan"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
        />
        <div className="form-actions">
          <Button variant="secondary" onClick={() => setNoteModalOpen(false)}>
            Batal
          </Button>
          <Button variant="primary" disabled={saving} onClick={handleSaveNote}>
            Simpan catatan
          </Button>
        </div>
      </Modal>

      <EditInspectionModal
        inspection={inspection}
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        onSave={handleSaveEdit}
        saving={saving}
      />

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title={`Hapus inspeksi ${inspection.id}?`}
      >
        <p className={styles.confirmText}>
          Data inspeksi <strong>{inspection.structure}</strong> beserta fotonya akan dihapus permanen dari database. Tindakan ini tidak bisa dibatalkan.
        </p>
        <div className="form-actions">
          <Button variant="secondary" onClick={() => setDeleteModalOpen(false)}>
            Batal
          </Button>
          <Button variant="danger" disabled={saving} onClick={handleDelete}>
            {saving ? 'Menghapus' : 'Hapus inspeksi'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
