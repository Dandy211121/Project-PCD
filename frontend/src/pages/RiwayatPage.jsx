import React, { useMemo, useState } from 'react';
import { getImageUrl } from '../services/api';
import { SeverityBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { IconSearch } from '../components/ui/Icons';
import { conditionLabel, needsCheck } from '../utils/severity';
import styles from './RiwayatPage.module.css';

export function RiwayatPage({ inspections = [], isLoading = false, onOpen, onGoUpload }) {
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return inspections;
    return inspections.filter((r) =>
      `${r.structure} ${r.category} ${r.date}`.toLowerCase().includes(q)
    );
  }, [inspections, query]);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Riwayat</h1>
          <p className="page-sub">Semua foto yang pernah diperiksa, dari yang terbaru.</p>
        </div>
        <Button variant="primary" onClick={onGoUpload}>
          Unggah foto baru
        </Button>
      </div>

      <Card className={styles.panel}>
        {inspections.length > 0 && (
          <div className={styles.searchRow}>
            <span className={styles.searchIcon}>
              <IconSearch size={15} />
            </span>
            <input
              type="search"
              className={`input ${styles.searchInput}`}
              placeholder="Cari lokasi, jenis struktur, atau tanggal"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Cari riwayat"
            />
          </div>
        )}

        {isLoading ? (
          <p className={styles.loading}>Memuat riwayat...</p>
        ) : rows.length === 0 ? (
          <EmptyState
            title={inspections.length === 0 ? 'Belum ada riwayat' : 'Tidak ditemukan'}
            description={
              inspections.length === 0
                ? 'Foto yang sudah diperiksa akan muncul di sini.'
                : 'Coba kata kunci lain.'
            }
            action={
              inspections.length === 0 ? (
                <Button variant="primary" size="sm" onClick={onGoUpload}>
                  Unggah foto
                </Button>
              ) : null
            }
          />
        ) : (
          <ul className={styles.list}>
            {rows.map((item) => (
              <li key={item.id}>
                <button type="button" className={styles.item} onClick={() => onOpen(item.id)}>
                  <img
                    src={getImageUrl(item.image_url)}
                    alt=""
                    className={styles.thumb}
                    loading="lazy"
                  />
                  <span className={styles.main}>
                    <span className={styles.name}>{item.structure}</span>
                    <span className={styles.meta}>
                      {item.category} · <span className="mono-num">{item.created_at}</span>
                    </span>
                  </span>
                  <span className={styles.side}>
                    <span className={styles.condition}>{conditionLabel(item)}</span>
                    {!needsCheck(item) && (
                      <SeverityBadge severity={item.severity} predictedClass={item.predicted_class} />
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
