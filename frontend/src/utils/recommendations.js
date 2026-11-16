export function getConfidenceAdvice(confidence) {
  const pct = confidence * 100;

  if (pct >= 85) {
    return {
      range: '85% – 100%',
      level: 'Keyakinan Tinggi',
      tone: 'ringan',
      advice:
        'Prediksi ResNet-18 sangat konsisten. Anda dapat langsung menindaklanjuti sesuai rekomendasi keparahan di bawah.',
    };
  }

  if (pct >= 65) {
    return {
      range: '65% – 84.9%',
      level: 'Keyakinan Menengah',
      tone: 'sedang',
      advice:
        'Indikasi cukup kuat, namun disarankan konfirmasi visual langsung oleh inspektur lapangan sebelum eksekusi perbaikan.',
    };
  }

  return {
    range: '0% – 64.9%',
    level: 'Keyakinan Rendah',
    tone: 'kritis',
    advice:
      'Model kurang yakin (kemungkinan foto blur, bayangan gelap, atau sudut miring). Ambil ulang foto lebih tegak lurus dan terang.',
  };
}

export function getSeverityActionPlan(severity, predictedClass = '') {
  if (predictedClass.toLowerCase().includes('tidak ada retakan')) {
    return {
      range: '0% Indeks Risiko',
      title: 'Kondisi Permukaan Utuh / Normal',
      timeframe: 'Tidak perlu perbaikan',
      summaryDesc:
        'tidak menunjukkan adanya celah atau garis retakan signifikan pada pemrosesan citra',
      steps: [
        'Tidak diperlukan tindakan perbaikan struktural maupun penutupan celah.',
        'Simpan sebagai dokumentasi kondisi awal (baseline) struktur.',
      ],
    };
  }

  switch (severity) {
    case 'kritis':
      return {
        range: '81% – 100% Indeks Risiko',
        title: 'Tindakan Darurat Struktural',
        timeframe: 'Segera (< 24–48 jam)',
        summaryDesc:
          'termasuk kondisi kritis yang berpotensi mengganggu integritas struktur dan membutuhkan penanganan darurat segera',
        steps: [
          'Batasi beban akses / lalu lintas di sekitar area retakan.',
          'Lakukan pemeriksaan langsung oleh insinyur struktur bersertifikat.',
          'Pasang penyangga sementara (shoring) bila diperlukan dan rencanakan injeksi epoxy / perkuatan FRP.',
        ],
      };
    case 'berat':
      return {
        range: '56% – 80% Indeks Risiko',
        title: 'Perbaikan Struktural Terjadwal',
        timeframe: 'Maksimal 14 – 30 hari',
        summaryDesc:
          'menunjukkan retakan cukup dalam/lebar yang dapat menurunkan durabilitas struktur jika tidak segera diperbaiki',
        steps: [
          'Lakukan uji lanjutan (Hammer Test / Ultrasonic Pulse Velocity) untuk cek kedalaman retak.',
          'Bersihkan celah dari debu dan lakukan injeksi epoxy bertekanan.',
          'Jadwalkan inspeksi ulang dalam 1 bulan setelah perbaikan.',
        ],
      };
    case 'sedang':
      return {
        range: '26% – 55% Indeks Risiko',
        title: 'Penutupan Celah & Pencegahan',
        timeframe: 'Maksimal 1 – 3 bulan',
        summaryDesc:
          'menunjukkan celah permukaan mulai terbuka sehingga berisiko kemasukan air dan memicu korosi tulangan',
        steps: [
          'Lakukan crack sealing menggunakan sealant poliuretan atau mortar epoxy.',
          'Pastikan tidak ada rembesan air yang dapat memicu korosi tulangan.',
          'Pantau perkembangan lebar retakan pada inspeksi berkala berikutnya.',
        ],
      };
    case 'ringan':
    default:
      return {
        range: '0% – 25% Indeks Risiko',
        title: 'Pemeliharaan Preventif',
        timeframe: 'Monitoring rutin 6 bulan',
        summaryDesc:
          'merupakan retak rambut permukaan (non-struktural) yang belum memengaruhi kekuatan struktur utama',
        steps: [
          'Bersihkan permukaan dan aplikasikan lapisan pelindung (elastomeric coating).',
          'Catat sebagai baseline pemantauan rutin tanpa perlu perbaikan struktural berat.',
        ],
      };
  }
}

export function buildAnalysisExplanation({
  predictedClass,
  confidence,
  severity,
  category = 'Struktur',
}) {
  const pctText = `${(confidence * 100).toFixed(1)}%`;
  const confAdvice = getConfidenceAdvice(confidence);
  const sevPlan = getSeverityActionPlan(severity, predictedClass);
  const label = predictedClass || 'Retakan';

  if (label.toLowerCase().includes('tidak ada retakan')) {
    return `Berdasarkan analisis citra ${category.toLowerCase()}, permukaan struktur terdeteksi mulus/utuh (${label}) dengan skor ${pctText}. Pemrosesan citra tidak menemukan celah retakan signifikan sehingga tidak diperlukan tindakan perbaikan.`;
  }

  return `Berdasarkan analisis citra ${category.toLowerCase()}, model ResNet-18 mengklasifikasikan kondisi sebagai ${label} dengan tingkat keyakinan ${pctText} (${confAdvice.level}). Kondisi ini ${sevPlan.summaryDesc}. Rekomendasi target penanganan: ${sevPlan.timeframe}.`;
}
