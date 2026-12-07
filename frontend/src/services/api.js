export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:8000';

export function getImageUrl(imagePath) {
  if (!imagePath) return '';
  if (imagePath.startsWith('http')) return imagePath;
  return `${API_BASE_URL}${imagePath}`;
}

export async function checkBackendHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

export async function fetchInspections() {
  const response = await fetch(`${API_BASE_URL}/inspections`);
  if (!response.ok) {
    throw new Error(`Gagal memuat daftar inspeksi (HTTP ${response.status})`);
  }
  return response.json();
}

export async function deleteInspection(id) {
  const response = await fetch(`${API_BASE_URL}/inspections/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Gagal menghapus inspeksi (HTTP ${response.status})`);
  }
  return response.json();
}

export async function predictCrackImage(file, meta = {}) {
  const formData = new FormData();
  formData.append('file', file);
  if (meta.structure) formData.append('structure', meta.structure);
  if (meta.category) formData.append('category', meta.category);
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
      code = err?.code || '';
    } catch {
      // ignore non-JSON error body
    }
    const error = new Error(message);
    error.code = code;
    throw error;
  }

  return response.json();
}
