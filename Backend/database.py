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
        conn.commit()


def map_class_to_severity(predicted_class: str, confidence: float) -> str:
    """Petakan label kelas atau confidence ke 4 tingkat keparahan UI."""
    lower = predicted_class.lower()
    if "normal" in lower or "tidak ada retakan" in lower:
        return "ringan"
    if "kritis" in lower or "berat" in lower or "high" in lower or "severe" in lower:
        return "kritis" if confidence >= 0.85 else "berat"
    if "sedang" in lower or "medium" in lower or "moderate" in lower or "cluster_1" in lower:
        return "sedang"
    if "cluster_2" in lower:
        return "kritis" if confidence >= 0.85 else "berat"
    if "ringan" in lower or "low" in lower or "minor" in lower or "cluster_0" in lower:
        return "ringan"
    return "sedang"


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
                probabilities_json, status, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Baru', '')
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


def update_inspection(
    inspection_id: str,
    *,
    structure: str | None = None,
    category: str | None = None,
    inspector: str | None = None,
    status: str | None = None,
    notes: str | None = None,
) -> dict[str, Any] | None:
    existing = get_inspection(inspection_id)
    if not existing:
        return None

    new_structure = structure.strip() if structure is not None and structure.strip() else existing["structure"]
    new_category = category.strip() if category is not None and category.strip() else existing["category"]
    new_inspector = inspector.strip() if inspector is not None and inspector.strip() else existing["inspector"]
    new_status = status if status is not None else existing["status"]
    new_notes = notes if notes is not None else existing["notes"]

    with get_connection() as conn:
        conn.execute(
            """
            UPDATE inspections
            SET structure = ?, category = ?, inspector = ?, status = ?, notes = ?
            WHERE id = ?
            """,
            (new_structure, new_category, new_inspector, new_status, new_notes, inspection_id),
        )
        conn.commit()
    return get_inspection(inspection_id)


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


def get_overview_stats() -> dict[str, Any]:
    rows = list_inspections()
    total = len(rows)
    critical_count = sum(1 for r in rows if r["severity"] == "kritis")
    reviewed_count = sum(1 for r in rows if r["status"] in ("Ditinjau", "Selesai"))
    avg_conf = (
        round(sum(r["confidence"] for r in rows) / total, 4) if total > 0 else 0.0
    )

    sev_counts = {"ringan": 0, "sedang": 0, "berat": 0, "kritis": 0}
    class_counts: dict[str, int] = {}
    daily_counts: dict[str, int] = {}

    for r in rows:
        sev = r["severity"]
        if sev in sev_counts:
            sev_counts[sev] += 1
        cls = r["predicted_class"]
        class_counts[cls] = class_counts.get(cls, 0) + 1
        d = r["date"]
        daily_counts[d] = daily_counts.get(d, 0) + 1

    severity_distribution = [
        {
            "key": k,
            "count": v,
            "percent": round((v / total) * 100, 1) if total > 0 else 0.0,
        }
        for k, v in sev_counts.items()
    ]

    class_distribution = [
        {"type": k, "count": v}
        for k, v in sorted(class_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    trend = [
        {"label": d, "value": c}
        for d, c in sorted(daily_counts.items())
    ]

    priority_order = {"kritis": 4, "berat": 3, "sedang": 2, "ringan": 1}
    urgent = sorted(
        rows,
        key=lambda r: (priority_order.get(r["severity"], 0), r["created_at"]),
        reverse=True,
    )[:5]

    return {
        "total_inspections": total,
        "critical_count": critical_count,
        "reviewed_count": reviewed_count,
        "avg_confidence": avg_conf,
        "severity_distribution": severity_distribution,
        "class_distribution": class_distribution,
        "trend": trend,
        "urgent": urgent,
    }
