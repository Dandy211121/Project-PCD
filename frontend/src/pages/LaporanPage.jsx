import React from 'react';
import { ResultGuide } from '../components/ResultGuide';
import { ResultImage } from '../components/ResultImage';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { SEVERITY_META, conditionLabel, formatPercent, isCrack } from '../utils/severity';
import styles from './LaporanPage.module.css';

export function LaporanPage({ inspections = [], inspection, onSelect, onGoUpload }) {
  if (!inspection) {
    return (
      <Card>
        <EmptyState
          title="Belum ada laporan"
          description="Laporan dibuat dari hasil pemeriksaan. Unggah foto struktur terlebih dahulu."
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

  return (
    <div>
      <div className={`page-head ${styles.noPrint}`}>
        <div>
          <h1 className="page-title">Laporan</h1>
          <p className="page-sub">Pilih hasil pemeriksaan, lalu cetak atau simpan sebagai PDF.</p>
        </div>
        <div className={styles.controls}>
          <select
            className="input"
            value={inspection.id}
            onChange={(e) => onSelect(e.target.value)}
            aria-label="Pilih hasil pemeriksaan"
          >
            {inspections.map((item) => (
              <option key={item.id} value={item.id}>
                {item.structure} ({item.date})
              </option>
            ))}
          </select>
          <Button variant="primary" onClick={() => window.print()}>
            Cetak / simpan PDF
          </Button>
        </div>
      </div>

      <Card className={styles.sheet}>
        <header className={styles.header}>
          <div>
            <div className={styles.kicker}>Laporan pemeriksaan retakan</div>
            <h2 className={styles.title}>{inspection.structure}</h2>
          </div>
          <div className={`${styles.ref} mono-num`}>{inspection.id}</div>
        </header>

        <dl className={styles.facts}>
          <div>
            <dt>Tanggal</dt>
            <dd className="mono-num">{inspection.created_at}</dd>
          </div>
          <div>
            <dt>Jenis struktur</dt>
            <dd>{inspection.category}</dd>
          </div>
          <div>
            <dt>Hasil</dt>
            <dd>{conditionLabel(inspection)}</dd>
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
        </dl>

        <div className={styles.image}>
          <ResultImage inspection={inspection} showToggle={false} />
        </div>

        <ResultGuide inspection={inspection} />
      </Card>
    </div>
  );
}
