import React from 'react';
import { SeverityBadge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import styles from './LaporanPage.module.css';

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
    onNotify('success', `${filename} diunduh.`);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Laporan</h1>
          <p className="page-sub">
            Unduh riwayat inspeksi dalam format JSON, per inspeksi atau sekaligus semuanya.
          </p>
        </div>
        {inspections.length > 0 && (
          <Button
            variant="primary"
            onClick={() => downloadJson(inspections, 'laporan_inspeksi_semua.json')}
          >
            Unduh semua (JSON)
          </Button>
        )}
      </div>

      <Card className={styles.panel}>
        {inspections.length === 0 ? (
          <EmptyState
            title="Belum ada laporan"
            description="Laporan terbentuk dari inspeksi yang sudah dianalisis. Unggah gambar struktur untuk memulai."
            action={
              <Button variant="primary" size="sm" onClick={onGoUpload}>
                Unggah gambar
              </Button>
            }
          />
        ) : (
          <ul className={styles.list}>
            {inspections.map((item) => (
              <li key={item.id} className={styles.item}>
                <div className={styles.main}>
                  <div className={styles.name}>
                    <span className="mono-num">{item.id}</span>
                    <span>{item.structure}</span>
                  </div>
                  <div className={styles.meta}>
                    <span className="mono-num">{item.date}</span>
                    <span>{item.predicted_class}</span>
                    <span className="mono-num">{(item.confidence * 100).toFixed(1)}%</span>
                  </div>
                </div>
                <div className={styles.side}>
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
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
