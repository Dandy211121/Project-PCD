"""Modul akses database SQLite untuk menyimpan riwayat inspeksi retakan.

Menangani pembuatan tabel, migrasi kolom otomatis untuk database lama,
pembuatan ID inspeksi berurutan (`INS-TAHUN-NNN`), serta operasi CRUD
(tambah, baca, ubah metadata/analisis/feedback, dan hapus beserta file fotonya).
"""

import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

# Lokasi file database SQLite dan folder penyimpanan foto unggahan
DB_PATH = Path(__file__).parent / "inspections.db"
UPLOADS_DIR = Path(__file__).parent / "uploads"

# Daftar kolom tambahan untuk migrasi otomatis bila file inspections.db berasal dari versi lama
_MIGRATIONS = [
    ("overlay_filename", "TEXT NOT NULL DEFAULT ''"),
    ("crack_ratio", "REAL NOT NULL DEFAULT 0"),
    ("review_flag", "TEXT NOT NULL DEFAULT ''"),
    ("crack_count", "INTEGER NOT NULL DEFAULT 0"),
    ("cracks_json", "TEXT NOT NULL DEFAULT '[]'"),
    ("user_feedback", "TEXT NOT NULL DEFAULT ''"),
    ("batch_id", "TEXT NOT NULL DEFAULT ''"),
]


def get_connection() -> sqlite3.Connection:
    """Membuka koneksi SQLite dengan row_factory agar baris dapat diakses seperti dict."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Membuat folder uploads, tabel inspections (jika belum ada), dan menjalankan migrasi kolom."""
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS inspections (
                id TEXT PRIMARY KEY,
                structure TEXT NOT NULL,
                category TEXT NOT NULL,
                inspector TEXT NOT NULL,
                date TEXT NOT NULL,
                created_at TEXT NOT NULL,
                image_filename TEXT NOT NULL,
                overlay_filename TEXT NOT NULL DEFAULT '',
                predicted_class TEXT NOT NULL,
                severity TEXT NOT NULL,
                confidence REAL NOT NULL,
                probabilities_json TEXT NOT NULL,
                crack_ratio REAL NOT NULL DEFAULT 0,
                review_flag TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Baru',
                crack_count INTEGER NOT NULL DEFAULT 0,
                cracks_json TEXT NOT NULL DEFAULT '[]',
                user_feedback TEXT NOT NULL DEFAULT '',
                batch_id TEXT NOT NULL DEFAULT ''
            )
            """
        )
        # Periksa kolom yang sudah ada di tabel dan tambahkan kolom migrasi yang belum tersedia
        cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(inspections)").fetchall()
        }
        for col_name, col_def in _MIGRATIONS:
            if col_name not in cols:
                conn.execute(f"ALTER TABLE inspections ADD COLUMN {col_name} {col_def}")
        conn.commit()


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    """Mengonversi baris SQLite menjadi dict siap kirim ke API (termasuk parse JSON & URL gambar)."""
    data = dict(row)
    # Ubah kolom teks JSON kembali menjadi struktur dict/list Python
    data["probabilities"] = json.loads(data.pop("probabilities_json", "{}") or "{}")
    data["cracks"] = json.loads(data.pop("cracks_json", "[]") or "[]")
    # Bangun URL relatif untuk foto asli dan gambar overlay garis retakan
    data["image_url"] = f"/uploads/{data['image_filename']}"
    overlay_file = data.get("overlay_filename", "")
    data["overlay_url"] = f"/uploads/{overlay_file}" if overlay_file else ""
    # Parse kolom feedback pengguna jika ada
    fb_raw = data.get("user_feedback", "")
    if fb_raw:
        try:
            data["feedback"] = json.loads(fb_raw)
        except json.JSONDecodeError:
            data["feedback"] = {"correct_class": fb_raw}
    else:
        data["feedback"] = None
    return data


def generate_next_id() -> str:
    """Menghasilkan ID inspeksi berikutnya dengan format INS-YYYY-NNN (mis. INS-2026-001)."""
    year = datetime.now().year
    prefix = f"INS-{year}-"
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id FROM inspections WHERE id LIKE ?", (f"{prefix}%",)
        ).fetchall()
    # Cari nomor urut tertinggi pada tahun berjalan agar tidak terjadi bentrok ID
    max_num = 0
    for row in rows:
        suffix = row["id"].removeprefix(prefix)
        if suffix.isdigit():
            max_num = max(max_num, int(suffix))
    return f"{prefix}{max_num + 1:03d}"


def insert_inspection(
    *,
    inspection_id: str,
    structure: str,
    category: str,
    inspector: str,
    image_filename: str,
    overlay_filename: str = "",
    predicted_class: str,
    severity: str,
    confidence: float,
    probabilities: dict[str, float],
    crack_ratio: float = 0.0,
    review_flag: str = "",
    crack_count: int = 0,
    cracks: list[dict[str, Any]] | None = None,
    batch_id: str = "",
) -> dict[str, Any]:
    """Menyimpan satu hasil inspeksi baru ke database dan mengembalikan record lengkapnya."""
    now = datetime.now()
    date_str = now.strftime("%Y-%m-%d")
    created_at = now.strftime("%Y-%m-%d %H:%M:%S")

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO inspections (
                id, structure, category, inspector, date, created_at,
                image_filename, overlay_filename, predicted_class, severity, confidence,
                probabilities_json, crack_ratio, review_flag, status,
                crack_count, cracks_json, user_feedback, batch_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Baru', ?, ?, '', ?)
            """,
            (
                inspection_id,
                structure,
                category,
                inspector,
                date_str,
                created_at,
                image_filename,
                overlay_filename,
                predicted_class,
                severity,
                confidence,
                json.dumps(probabilities),
                crack_ratio,
                review_flag,
                crack_count,
                json.dumps(cracks or []),
                batch_id,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM inspections WHERE id = ?", (inspection_id,)
        ).fetchone()
    return _row_to_dict(row)


def list_inspections() -> list[dict[str, Any]]:
    """Mengambil seluruh daftar inspeksi diurutkan dari waktu pembuatan terbaru."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM inspections ORDER BY created_at DESC"
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def get_inspection(inspection_id: str) -> dict[str, Any] | None:
    """Mengambil satu data inspeksi berdasarkan ID, atau None jika tidak ditemukan."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM inspections WHERE id = ?", (inspection_id,)
        ).fetchone()
    return _row_to_dict(row) if row else None


def update_inspection(
    inspection_id: str,
    *,
    structure: str | None = None,
    category: str | None = None,
    inspector: str | None = None,
) -> dict[str, Any] | None:
    """Perbarui metadata inspeksi (nama struktur, kategori, inspektur) secara parsial."""
    fields: list[str] = []
    values: list[Any] = []
    if structure is not None:
        fields.append("structure = ?")
        values.append(structure)
    if category is not None:
        fields.append("category = ?")
        values.append(category)
    if inspector is not None:
        fields.append("inspector = ?")
        values.append(inspector)

    # Jika tidak ada field yang diubah, langsung kembalikan data saat ini
    if not fields:
        return get_inspection(inspection_id)

    values.append(inspection_id)
    with get_connection() as conn:
        conn.execute(
            f"UPDATE inspections SET {', '.join(fields)} WHERE id = ?",
            values,
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM inspections WHERE id = ?", (inspection_id,)
        ).fetchone()
    return _row_to_dict(row) if row else None


def update_analysis(
    inspection_id: str,
    *,
    overlay_filename: str,
    predicted_class: str,
    severity: str,
    confidence: float,
    probabilities: dict[str, float],
    crack_ratio: float,
    review_flag: str,
    crack_count: int = 0,
    cracks: list[dict[str, Any]] | None = None,
) -> None:
    """Timpa hasil analisis (dipakai skrip reanalyze.py saat pipeline diperbarui)."""
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE inspections
            SET overlay_filename = ?, predicted_class = ?, severity = ?,
                confidence = ?, probabilities_json = ?, crack_ratio = ?, review_flag = ?,
                crack_count = ?, cracks_json = ?
            WHERE id = ?
            """,
            (
                overlay_filename,
                predicted_class,
                severity,
                confidence,
                json.dumps(probabilities),
                crack_ratio,
                review_flag,
                crack_count,
                json.dumps(cracks or []),
                inspection_id,
            ),
        )
        conn.commit()


def update_feedback(inspection_id: str, feedback: dict[str, Any]) -> dict[str, Any] | None:
    """Simpan koreksi label dari pengguna (format JSON) untuk bahan retraining."""
    with get_connection() as conn:
        conn.execute(
            "UPDATE inspections SET user_feedback = ? WHERE id = ?",
            (json.dumps(feedback), inspection_id),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM inspections WHERE id = ?", (inspection_id,)
        ).fetchone()
    return _row_to_dict(row) if row else None


def delete_inspection(inspection_id: str) -> bool:
    """Menghapus baris inspeksi dari database serta menghapus file foto dan overlay di disk."""
    existing = get_inspection(inspection_id)
    if not existing:
        return False

    with get_connection() as conn:
        conn.execute("DELETE FROM inspections WHERE id = ?", (inspection_id,))
        conn.commit()

    # Bersihkan file foto asli dan gambar overlay dari folder uploads agar disk tidak penuh
    image_path = UPLOADS_DIR / existing["image_filename"]
    if image_path.exists():
        image_path.unlink(missing_ok=True)
    if existing.get("overlay_filename"):
        overlay_path = UPLOADS_DIR / existing["overlay_filename"]
        if overlay_path.exists():
            overlay_path.unlink(missing_ok=True)
    return True
