import React, { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Slider } from '../components/ui/Slider';
import { ToggleSwitch } from '../components/ui/ToggleSwitch';

export function PengaturanPage({ theme, onToggleTheme, onNotify }) {
  const [confThreshold, setConfThreshold] = useState(75);
  const [autoMask, setAutoMask] = useState(true);
  const [criticalAlert, setCriticalAlert] = useState(true);

  return (
    <div>
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <h1 style={{ fontSize: '20px', fontWeight: 700, letterSpacing: '-0.02em' }}>
          Pengaturan Sistem
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
          Konfigurasi tampilan dan ambang batas deteksi model ResNet-18
        </p>
      </div>

      <div className="grid-12">
        <Card className="col-span-6">
          <CardHeader title="Tampilan & Preferensi" subtitle="Tema dan notifikasi lapangan" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <ToggleSwitch
              id="theme-switch"
              checked={theme === 'dark'}
              onChange={onToggleTheme}
              label="Mode Gelap (disarankan untuk kontras lapangan)"
            />
            <ToggleSwitch
              id="mask-switch"
              checked={autoMask}
              onChange={setAutoMask}
              label="Tampilkan layer Mask otomatis di Detail Viewer"
            />
            <ToggleSwitch
              id="alert-switch"
              checked={criticalAlert}
              onChange={setCriticalAlert}
              label="Peringatan prioritas untuk retakan Kritis"
            />
          </div>
        </Card>

        <Card className="col-span-6">
          <CardHeader title="Parameter Model ResNet-18" subtitle="Kalibrasi inferensi visual" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Slider
              label="Ambang Confidence Minimum"
              value={confThreshold}
              min={50}
              max={95}
              unit="%"
              onChange={setConfThreshold}
            />
            <div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onNotify('success', 'Konfigurasi sistem berhasil disimpan.')}
              >
                Simpan Pengaturan
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
