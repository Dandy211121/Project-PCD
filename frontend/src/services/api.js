/**
 * Layanan klien HTTP untuk berkomunikasi dengan REST API FastAPI di Backend,
 * serta utilitas ekspor data inspeksi ke file CSV langsung di browser.
 */

// Alamat dasar server backend (dapat diubah lewat environment variable VITE_API_URL)
const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:8000';

/** Membentuk URL lengkap untuk memuat file gambar/overlay yang disajikan oleh backend. */
export function getImageUrl(imagePath) {
  if (!imagePath) return '';
  if (imagePath.startsWith('http')) return imagePath;
  return `${API_BASE_URL}${imagePath}`;
}

/** Mengecek status server backend dan apakah model ResNet-18 sudah termuat (/health). */
export async function checkBackendHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

/** Mengambil seluruh daftar riwayat inspeksi dari backend (/inspections). */
export async function fetchInspections() {
  const response = await fetch(`${API_BASE_URL}/inspections`);
  if (!response.ok) {
    throw new Error(`Gagal memuat daftar inspeksi (HTTP ${response.status})`);
  }
  return response.json();
}

/** Menghapus satu inspeksi beserta file fotonya di backend (DELETE /inspections/:id). */
export async function deleteInspection(id) {
  const response = await fetch(`${API_BASE_URL}/inspections/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Gagal menghapus inspeksi (HTTP ${response.status})`);
  }
  return response.json();
}

/** Memperbarui metadata inspeksi (lokasi, jenis struktur, inspektur) lewat PATCH. */
export async function updateInspection(id, payload) {
  const response = await fetch(`${API_BASE_URL}/inspections/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = `Gagal menyimpan perubahan (HTTP ${response.status})`;
    try {
      const err = await response.json();
      if (typeof err?.detail === 'string') message = err.detail;
    } catch {
      // Abaikan bila body error bukan JSON
    }
    throw new Error(message);
  }
  return response.json();
}

/** Mengirim koreksi label (feedback) ke backend agar foto disimpan ke dataset latihan. */
export async function submitInspectionFeedback(id, payload) {
  const response = await fetch(`${API_BASE_URL}/inspections/${encodeURIComponent(id)}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = `Gagal menyimpan koreksi (HTTP ${response.status})`;
    try {
      const err = await response.json();
      if (typeof err?.detail === 'string') message = err.detail;
    } catch {
      // Abaikan bila body error bukan JSON
    }
    throw new Error(message);
  }
  return response.json();
}

/** Mengunggah satu file foto beserta metadata ke endpoint /predict untuk analisis AI + PCD. */
export async function predictCrackImage(file, meta = {}) {
  const formData = new FormData();
  formData.append('file', file);
  if (meta.structure) formData.append('structure', meta.structure);
  if (meta.category) formData.append('category', meta.category);
  if (meta.inspector) formData.append('inspector', meta.inspector);
  // ID kelompok unggahan (folder/multi-foto) agar hasilnya bisa digabung menjadi satu laporan
  if (meta.batchId) formData.append('batch_id', meta.batchId);
  // Jika force=true, backend melewati penolakan PhotoGate & kelas bukan_dinding
  if (meta.force) formData.append('force', 'true');

  const response = await fetch(`${API_BASE_URL}/predict`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let message = `Gagal memproses gambar (HTTP ${response.status})`;
    let code = '';
    try {
      const err = await response.json();
      if (typeof err?.detail === 'string') message = err.detail;
      // Kode 'not_wall' dipakai UI untuk menampilkan tombol "Tetap periksa"
      code = err?.code || '';
    } catch {
      // Abaikan bila body error bukan JSON
    }
    const error = new Error(message);
    error.code = code;
    throw error;
  }

  return response.json();
}

/** Mengamankan isi sel CSV (membungkus tanda kutip bila mengandung koma, kutip, atau baris baru). */
function csvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

/** Unduh daftar inspeksi (sesuai filter aktif) sebagai file CSV ramah Excel (UTF-8 BOM). */
export function downloadInspectionsCsv(rows, filename = 'riwayat-strukturscan.csv') {
  const headers = [
    'ID',
    'Tanggal',
    'Lokasi / Struktur',
    'Jenis Struktur',
    'Inspektur',
    'Hasil Prediksi',
    'Tingkat Keparahan',
    'Keyakinan (%)',
    'Luas Area Retakan (%)',
    'Koreksi Pengguna',
  ];

  // Susun baris header diikuti setiap record inspeksi dalam format CSV
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((item) =>
      [
        item.id,
        item.created_at,
        item.structure,
        item.category,
        item.inspector || '',
        item.predicted_class,
        item.severity,
        ((item.confidence || 0) * 100).toFixed(1),
        ((item.crack_ratio || 0) * 100).toFixed(2),
        item.feedback?.correct_class || '',
      ]
        .map(csvCell)
        .join(',')
    ),
  ];

  // Buat Blob ber-BOM (\ufeff) dan picu unduhan otomatis lewat elemen anchor sementara
  const blob = new Blob([`\ufeff${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
