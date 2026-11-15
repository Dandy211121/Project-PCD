import React, { useEffect, useState } from 'react';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

const fieldStyle = {
  height: '36px',
  padding: '0 12px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border)',
  backgroundColor: 'var(--surface-subtle)',
  color: 'var(--text-primary)',
  fontSize: '13px',
  width: '100%',
};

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
      title={inspection ? `Edit Inspeksi — ${inspection.id}` : 'Edit Inspeksi'}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Lokasi / Nama Struktur</span>
          <input
            type="text"
            required
            style={fieldStyle}
            value={structure}
            onChange={(e) => setStructure(e.target.value)}
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Kategori</span>
            <select
              style={fieldStyle}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="Beton">Beton</option>
              <option value="Jembatan">Jembatan</option>
              <option value="Dinding">Dinding</option>
              <option value="Jalan">Jalan</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Status</span>
            <select
              style={fieldStyle}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="Baru">Baru</option>
              <option value="Ditinjau">Ditinjau</option>
              <option value="Selesai">Selesai</option>
            </select>
          </label>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Nama Inspektur</span>
          <input
            type="text"
            required
            style={fieldStyle}
            value={inspector}
            onChange={(e) => setInspector(e.target.value)}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Catatan Teknis</span>
          <textarea
            rows={3}
            style={{
              ...fieldStyle,
              height: 'auto',
              padding: '10px 12px',
              resize: 'vertical',
            }}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Tambahkan catatan inspeksi..."
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
