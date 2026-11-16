import React, { useEffect, useState } from 'react';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

export function EditInspectionModal({ inspection, open, onClose, onSave, saving = false }) {
  const [structure, setStructure] = useState('');
  const [category, setCategory] = useState('Beton');
  const [inspector, setInspector] = useState('');
  const [status, setStatus] = useState('Baru');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!inspection) return;
    setStructure(inspection.structure || '');
    setCategory(inspection.category || 'Beton');
    setInspector(inspection.inspector || '');
    setStatus(inspection.status || 'Baru');
    setNotes(inspection.notes || '');
  }, [inspection]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      structure: structure.trim(),
      category,
      inspector: inspector.trim(),
      status,
      notes,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={inspection ? `Edit inspeksi ${inspection.id}` : 'Edit inspeksi'}
    >
      <form onSubmit={handleSubmit} className="stack-sm">
        <label className="field">
          <span className="field-label">Lokasi atau nama struktur</span>
          <input
            type="text"
            required
            className="input"
            value={structure}
            onChange={(e) => setStructure(e.target.value)}
          />
        </label>

        <div className="form-grid">
          <label className="field">
            <span className="field-label">Kategori</span>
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

          <label className="field">
            <span className="field-label">Status</span>
            <select
              className="input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="Baru">Baru</option>
              <option value="Ditinjau">Ditinjau</option>
              <option value="Selesai">Selesai</option>
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field-label">Nama inspektur</span>
          <input
            type="text"
            required
            className="input"
            value={inspector}
            onChange={(e) => setInspector(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field-label">Catatan teknis</span>
          <textarea
            rows={3}
            className="input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Tambahkan catatan inspeksi"
          />
        </label>

        <div className="form-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Menyimpan' : 'Simpan perubahan'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
