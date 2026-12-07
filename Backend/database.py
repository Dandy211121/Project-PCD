import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

DB_PATH = Path(__file__).parent / "inspections.db"
UPLOADS_DIR = Path(__file__).parent / "uploads"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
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
                notes TEXT NOT NULL DEFAULT ''
            )
            """
        )
        # Migrasi aman jika database sudah ada sebelumnya
        cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(inspections)").fetchall()
        }
        if "overlay_filename" not in cols:
            conn.execute(
                "ALTER TABLE inspections ADD COLUMN overlay_filename TEXT NOT NULL DEFAULT ''"
            )
        if "crack_ratio" not in cols:
            conn.execute(
                "ALTER TABLE inspections ADD COLUMN crack_ratio REAL NOT NULL DEFAULT 0"
            )
        if "review_flag" not in cols:
            conn.execute(
                "ALTER TABLE inspections ADD COLUMN review_flag TEXT NOT NULL DEFAULT ''"
            )
        conn.commit()


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["probabilities"] = json.loads(data.pop("probabilities_json", "{}"))
    data["image_url"] = f"/uploads/{data['image_filename']}"
    overlay_file = data.get("overlay_filename", "")
    data["overlay_url"] = f"/uploads/{overlay_file}" if overlay_file else ""
    return data


def generate_next_id() -> str:
    year = datetime.now().year
    prefix = f"INS-{year}-"
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id FROM inspections WHERE id LIKE ?", (f"{prefix}%",)
        ).fetchall()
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
) -> dict[str, Any]:
    now = datetime.now()
    date_str = now.strftime("%Y-%m-%d")
    created_at = now.strftime("%Y-%m-%d %H:%M:%S")

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO inspections (
                id, structure, category, inspector, date, created_at,
                image_filename, overlay_filename, predicted_class, severity, confidence,
                probabilities_json, crack_ratio, review_flag, status, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Baru', '')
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
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM inspections WHERE id = ?", (inspection_id,)
        ).fetchone()
    return _row_to_dict(row)


def list_inspections() -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM inspections ORDER BY created_at DESC"
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def get_inspection(inspection_id: str) -> dict[str, Any] | None:
    with get_connection() as conn:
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
) -> None:
    """Timpa hasil analisis (dipakai skrip reanalyze.py)."""
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE inspections
            SET overlay_filename = ?, predicted_class = ?, severity = ?,
                confidence = ?, probabilities_json = ?, crack_ratio = ?, review_flag = ?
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
                inspection_id,
            ),
        )
        conn.commit()


def delete_inspection(inspection_id: str) -> bool:
    existing = get_inspection(inspection_id)
    if not existing:
        return False

    with get_connection() as conn:
        conn.execute("DELETE FROM inspections WHERE id = ?", (inspection_id,))
        conn.commit()

    image_path = UPLOADS_DIR / existing["image_filename"]
    if image_path.exists():
        image_path.unlink(missing_ok=True)
    if existing.get("overlay_filename"):
        overlay_path = UPLOADS_DIR / existing["overlay_filename"]
        if overlay_path.exists():
            overlay_path.unlink(missing_ok=True)
    return True

