import React from 'react';
import { SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';

export function LaporanPage({ inspections = [], onGoUpload, onNotify }) {
  const downloadJson = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', `${filename} berhasil diunduh.`);
  };

  return (
    <div>
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <h1 style={{ fontSize: '20px', fontWeight: 700, letterSpacing: '-0.02em' }}>
          Laporan Inspeksi
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
          Ekspor riwayat inspeksi asli dari database SQLite
        </p>
      </div>

      <Card>
        <CardHeader
          title="Arsip Laporan Tersedia"
          subtitle="Format JSON terstruktur dari hasil prediksi ResNet-18"
          action={
            inspections.length > 0 && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => downloadJson(inspections, 'laporan_inspeksi_semua.json')}
              >
                Unduh Semua (JSON)
              </Button>
            )
          }
        />

        {inspections.length === 0 ? (
          <EmptyState
            title="Belum ada laporan tersedia"
            description="Unggah gambar struktur di menu Upload & Analisis untuk membuat riwayat laporan."
            action={
              <Button variant="primary" size="sm" onClick={onGoUpload}>
                Unggah Gambar
              </Button>
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {inspections.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-3)',
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--surface-subtle)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '13.5px' }}>
                    <span className="mono-num">{item.id}</span> — {item.structure}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    <span className="mono-num">{item.date}</span> · {item.predicted_class} (
                    <span className="mono-num">{(item.confidence * 100).toFixed(1)}%</span>)
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <SeverityBadge severity={item.severity} predictedClass={item.predicted_class} />
                  <StatusBadge status={item.status} />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => downloadJson(item, `${item.id}.json`)}
                  >
                    Unduh
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
