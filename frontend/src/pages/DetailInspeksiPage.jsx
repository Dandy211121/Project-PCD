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
          description="Unggah gambar struktur terlebih dahulu atau pilih baris dari daftar Inspeksi."
          action={
            <Button variant="primary" size="sm" onClick={onGoUpload}>
              Unggah Gambar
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
      onNotify('success', `Inspeksi ${inspection.id} ditandai sebagai ${newStatus}.`);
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
      onNotify('success', 'Catatan inspeksi berhasil disimpan ke SQLite.');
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
      onNotify('success', `Inspeksi ${inspection.id} berhasil diperbarui.`);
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
      onNotify('success', `Inspeksi ${inspection.id} berhasil dihapus.`);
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
    onNotify('success', `Data ${inspection.id}.json berhasil diekspor.`);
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

  return (
    <div>
      <div className={styles.topHeader}>
        <div>
          <div className={styles.titleGroup}>
            <Button size="sm" variant="ghost" onClick={onBack}>
              ← Kembali
            </Button>
            <h1 className={styles.title}>
              <span className="mono-num">{inspection.id}</span> — {inspection.structure}
            </h1>
            <StatusBadge status={inspection.status} />
          </div>
          <p className={styles.subtitle}>
            Inspektur: {inspection.inspector} · Tanggal:{' '}
            <span className="mono-num">{inspection.created_at}</span> · Gunakan +/-/0 untuk zoom
          </p>
        </div>

        <div className={styles.actionsRow}>
          <Button size="sm" variant="secondary" onClick={() => setEditModalOpen(true)}>
            Edit Data
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={saving}
            onClick={() => handleMarkStatus('Ditinjau')}
          >
            Tandai Ditinjau
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={saving}
            onClick={() => handleMarkStatus('Selesai')}
          >
            Tandai Selesai
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setNoteModalOpen(true)}>
            Tambah Catatan
          </Button>
          <Button size="sm" variant="primary" onClick={handleExportJson}>
            Ekspor JSON
          </Button>
          <Button
            size="sm"
            variant="ghost"
            style={{ color: 'var(--sev-kritis-text)' }}
            onClick={() => setDeleteModalOpen(true)}
          >
            Hapus
          </Button>
        </div>
      </div>

      <div className="grid-12">
        {/* Left: Real Uploaded Image Viewer + Rekomendasi */}
        <div className="col-span-8" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <Card className={styles.viewerCard}>
            <div className={styles.toolbar}>
              <div className={styles.toolGroup}>
                <SeverityBadge
                  severity={inspection.severity}
                  predictedClass={inspection.predicted_class}
                />
                <span className="mono-num" style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  {inspection.predicted_class} ({(inspection.confidence * 100).toFixed(2)}%)
                </span>
                {!isNormalWall && inspection.overlay_url && (
                  <Chip
                    active={showEdges}
                    onClick={() => {
                      setShowEdges((v) => !v);
                      setSplitPct((v) => (v < 90 ? 100 : 60));
                    }}
                  >
                    Garis Tepi Retakan
                  </Chip>
                )}
              </div>

              <div className={styles.toolGroup}>
                {!isNormalWall && inspection.overlay_url && showEdges && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSplitPct((p) => (p === 100 ? 50 : 100))}
                  >
                    {splitPct === 100 ? 'Bandingkan Asli' : 'Full Overlay'}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={triggerScanDemo}>
                  Simulasi Scan
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                  aria-label="Perkecil zoom"
                >
                  -
                </Button>
                <span className="mono-num" style={{ fontSize: '12px', minWidth: '44px', textAlign: 'center' }}>
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  aria-label="Perbesar zoom"
                >
                  +
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setZoom(1)}>
                  Reset
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setIsFullscreen((f) => !f)}>
                  {isFullscreen ? 'Keluar Fullscreen' : 'Fullscreen'}
                </Button>
              </div>
            </div>

            <div
              ref={viewportRef}
              tabIndex={0}
              onKeyDown={handleViewerKeyDown}
              className={`${styles.viewport} ${isFullscreen ? styles.viewportFullscreen : ''}`}
              aria-label="Viewer foto struktur hasil inspeksi"
            >
              <div
                className={styles.canvasStage}
                style={{
                  transform: `scale(${zoom})`,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <div style={{ position: 'relative', display: 'inline-grid', placeItems: 'center', maxWidth: '100%', maxHeight: '100%' }}>
                  <img
                    src={getImageUrl(inspection.image_url)}
                    alt={inspection.structure}
                    style={{
                      maxWidth: '100%',
                      maxHeight: '460px',
                      objectFit: 'contain',
                      border: `2px solid ${sevMeta.colorVar}`,
                      borderRadius: '4px',
                      display: 'block',
                    }}
                  />
                  {showEdges && inspection.overlay_url && (
                    <img
                      src={getImageUrl(inspection.overlay_url)}
                      alt="Garis tepi retakan hasil deteksi PCD"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        pointerEvents: 'none',
                        clipPath: `inset(0 ${100 - splitPct}% 0 0)`,
                      }}
                    />
                  )}
                </div>
              </div>

              {showEdges && inspection.overlay_url && splitPct < 100 && (
                <>
                  <span className={styles.splitTag} style={{ left: 10 }}>
                    Garis Tepi PCD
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
                      ⇄
                    </div>
                  </div>
                </>
              )}

              {isScanning && (
                <div className={`${styles.scanLine} motion-disable-reduced`} aria-hidden="true">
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

        {/* Right Panel: Real ResNet-18 Metrics & Notes */}
        <div className="col-span-4" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <Card compact>
            <CardHeader
              title={isNormalWall ? 'Hasil Pemeriksaan Permukaan' : 'Hasil Klasifikasi ResNet-18'}
              subtitle={
                isNormalWall
                  ? 'Verifikasi pra-proses citra (PCD)'
                  : 'Skor probabilitas tiap kelas'
              }
            />
            <div className={styles.specGrid} style={{ marginBottom: 'var(--space-3)' }}>
              <div className={styles.specCell}>
                <div className={styles.specLabel}>Status Deteksi</div>
                <div className={styles.specVal}>{inspection.predicted_class}</div>
              </div>
              <div className={styles.specCell}>
                <div className={styles.specLabel}>Confidence</div>
                <div className={`${styles.specVal} mono-num`}>
                  {(inspection.confidence * 100).toFixed(2)}%
                </div>
              </div>
              <div className={styles.specCell}>
                <div className={styles.specLabel}>Kategori</div>
                <div className={styles.specVal}>{inspection.category}</div>
              </div>
              <div className={styles.specCell}>
                <div className={styles.specLabel}>Kondisi</div>
                <div className={styles.specVal}>
                  {isNormalWall ? 'Normal / Utuh' : sevMeta.label}
                </div>
              </div>
            </div>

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
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {Object.entries(inspection.probabilities || {}).map(([cls, prob]) => (
                  <div key={cls} style={{ fontSize: '12.5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>{cls}</span>
                      <span className="mono-num">{(prob * 100).toFixed(2)}%</span>
                    </div>
                    <div
                      style={{
                        height: '7px',
                        borderRadius: '999px',
                        backgroundColor: 'var(--surface-subtle)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.round(prob * 100)}%`,
                          backgroundColor: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card compact>
            <CardHeader
              title="Catatan Inspektur"
              subtitle="Tersimpan di database SQLite"
              action={
                <Button size="sm" variant="ghost" onClick={() => setNoteModalOpen(true)}>
                  Edit
                </Button>
              }
            />
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
              {inspection.notes ? inspection.notes : 'Belum ada catatan teknis untuk inspeksi ini.'}
            </p>
          </Card>
        </div>
      </div>

      <Modal
        open={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title={`Catatan — ${inspection.id}`}
      >
        <textarea
          className={styles.notesTextarea}
          placeholder="Tulis catatan teknis inspeksi lapangan..."
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="ghost" onClick={() => setNoteModalOpen(false)}>
            Batal
          </Button>
          <Button variant="primary" disabled={saving} onClick={handleSaveNote}>
            Simpan Catatan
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
        title={`Hapus Inspeksi ${inspection.id}?`}
      >
        <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginBottom: 'var(--space-5)' }}>
          Data inspeksi <strong>{inspection.structure}</strong> beserta foto yang tersimpan akan dihapus permanen dari database SQLite.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button variant="ghost" onClick={() => setDeleteModalOpen(false)}>
            Batal
          </Button>
          <Button
            variant="primary"
            disabled={saving}
            style={{ backgroundColor: 'var(--sev-kritis)', borderColor: 'var(--sev-kritis)' }}
            onClick={handleDelete}
          >
            {saving ? 'Menghapus...' : 'Ya, Hapus'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
