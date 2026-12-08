/**
 * Utilitas pembuat panduan penjelasan dan rekomendasi perbaikan
 * berdasarkan hasil klasifikasi serta tingkat keparahan retakan.
 */
import { formatPercent, isCrack, isPatternWall, needsCheck } from './severity';

/** Menyusun ringkasan angka metrik PCD (jumlah segmen & persentase luas area retakan). */
function metricText(inspection) {
  const count = inspection?.crack_count || 0;
  const countStr = count > 1 ? `${count} garis retakan terpisah, ` : '';
  return `${countStr}sekitar ${formatPercent(inspection?.crack_ratio)} dari luas foto`;
}

// Kumpulan template penjelasan, tenggat waktu, dan daftar saran tindakan untuk setiap kondisi
const PLANS = {
  normal: {
    title: 'Kondisi baik',
    timeframe: 'Tidak perlu perbaikan',
    explanation: () =>
      'Permukaan dalam kondisi baik dan tidak terlihat retakan.',
    advice: [
      'Tidak perlu perbaikan.',
      'Simpan foto ini sebagai pembanding untuk pemeriksaan berikutnya.',
      'Periksa ulang secara rutin, misalnya setiap 6–12 bulan.',
    ],
  },
  pola: {
    title: 'Tembok berpola',
    timeframe: 'Tidak perlu perbaikan',
    explanation: () =>
      'Garis yang terlihat adalah pola tembok (nat bata, keramik, atau motif), bukan retakan.',
    advice: [
      'Tidak perlu perbaikan bila tidak ada retakan di sela pola.',
      'Bila ada bagian yang mencurigakan, foto lebih dekat pada bagian itu lalu unggah lagi.',
    ],
  },
  periksa: {
    title: 'Perlu dicek langsung',
    timeframe: 'Cek dalam 1–2 minggu',
    explanation: () =>
      'Belum bisa dipastikan apakah permukaan ini retak. Ada pola garis gelap yang mirip retakan, tetapi bisa juga noda, bayangan, atau tekstur permukaan.',
    advice: [
      'Lihat langsung permukaannya di lokasi.',
      'Foto ulang lebih dekat, dengan cahaya terang dan posisi kamera tegak lurus.',
      'Bila memang retak, unggah foto baru untuk mendapatkan saran perbaikan.',
    ],
  },
  ringan: {
    title: 'Retak ringan',
    timeframe: 'Pantau setiap 6 bulan',
    explanation: (metric) =>
      `Terlihat retak halus di permukaan (${metric}). Retak seperti ini biasanya hanya di lapisan luar dan belum mengganggu kekuatan struktur.`,
    advice: [
      'Bersihkan permukaan, lalu tutup retakan dengan cat elastomer atau plamir.',
      'Tandai ujung retakan dan foto ulang dalam 6 bulan untuk melihat apakah memanjang.',
    ],
  },
  sedang: {
    title: 'Retak sedang',
    timeframe: 'Perbaiki dalam 1–3 bulan',
    explanation: (metric) =>
      `Retakan mulai terbuka (${metric}). Air bisa masuk lewat celah ini dan lama-lama merusak besi tulangan di dalamnya.`,
    advice: [
      'Tutup celah dengan sealant poliuretan atau mortar epoxy.',
      'Pastikan tidak ada air yang merembes ke retakan.',
      'Periksa lagi setelah perbaikan untuk memastikan retakan tidak bertambah.',
    ],
  },
  berat: {
    title: 'Retak berat',
    timeframe: 'Perbaiki dalam 2–4 minggu',
    explanation: (metric) =>
      `Retakan cukup lebar dan panjang (${metric}). Jika dibiarkan, kekuatan dan umur struktur bisa berkurang.`,
    advice: [
      'Minta tenaga ahli memeriksa kedalaman retakan.',
      'Isi retakan dengan injeksi epoxy bertekanan.',
      'Jadwalkan pemeriksaan ulang 1 bulan setelah perbaikan.',
    ],
  },
  kritis: {
    title: 'Retak kritis',
    timeframe: 'Tangani segera (1–2 hari)',
    explanation: (metric) =>
      `Retakan sangat luas (${metric}) dan bisa membahayakan struktur.`,
    advice: [
      'Batasi orang dan beban di sekitar area retakan.',
      'Segera hubungi insinyur struktur untuk pemeriksaan langsung.',
      'Pasang penyangga sementara bila perlu, lalu rencanakan perkuatan.',
    ],
  },
};

/** Memilih paket panduan (judul, penjelasan, saran, peringatan) yang sesuai dengan satu hasil inspeksi. */
export function getResultGuide(inspection) {
  let key = 'normal';
  if (isCrack(inspection)) key = inspection?.severity || 'sedang';
  else if (isPatternWall(inspection)) key = 'pola';
  else if (needsCheck(inspection)) key = 'periksa';
  const plan = PLANS[key] || PLANS.sedang;
  return {
    key,
    title: plan.title,
    timeframe: plan.timeframe,
    explanation: plan.explanation(metricText(inspection)),
    advice: plan.advice,
    warning: inspection?.review_flag || '',
  };
}
