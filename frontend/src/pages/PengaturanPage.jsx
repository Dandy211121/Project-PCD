import React, { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Slider } from '../components/ui/Slider';
import { ToggleSwitch } from '../components/ui/ToggleSwitch';

export function PengaturanPage({ onNotify }) {
  const [confThreshold, setConfThreshold] = useState(75);
  const [autoMask, setAutoMask] = useState(true);
  const [criticalAlert, setCriticalAlert] = useState(true);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Pengaturan</h1>
          <p className="page-sub">
            Atur tampilan penampil foto dan ambang batas deteksi model.
          </p>
        </div>
      </div>

      <div className="grid-12">
        <Card className="col-span-6">
          <CardHeader title="Tampilan dan peringatan" />
          <div className="stack-md">
            <ToggleSwitch
              id="mask-switch"
              checked={autoMask}
              onChange={setAutoMask}
              label="Tampilkan garis tepi retakan otomatis di penampil detail"
            />
            <ToggleSwitch
              id="alert-switch"
              checked={criticalAlert}
              onChange={setCriticalAlert}
              label="Beri peringatan untuk retakan kritis"
            />
          </div>
        </Card>

        <Card className="col-span-6">
          <CardHeader
            title="Parameter model"
            subtitle="Hasil di bawah ambang ini ditandai perlu verifikasi"
          />
          <div className="stack-md">
            <Slider
              label="Ambang confidence minimum"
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
                onClick={() => onNotify('success', 'Pengaturan disimpan.')}
              >
                Simpan pengaturan
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
