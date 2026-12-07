import csv
import shutil
from contextlib import asynccontextmanager
from datetime import datetime
from io import BytesIO, StringIO
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel

from analysis import analyze_image
from database import (
    UPLOADS_DIR,
    delete_inspection,
    generate_next_id,
    get_inspection,
    init_db,
    insert_inspection,
    list_inspections,
    update_feedback,
    update_inspection,
)
from model_loader import (
    CHECKPOINT_META,
    CLASS_NAMES,
    DEFAULT_CLASS_KEYS,
    DISPLAY_NAMES,
    MODEL_PATH,
    NOT_A_WALL_CLASS_KEY,
    load_resnet18_model,
)
from photo_gate import PhotoGate

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
FEEDBACK_DATASET_DIR = Path(__file__).parent / "dataset_mentah" / "foto_sendiri"

model_state: dict[str, object] = {"model": None, "load_error": None, "gate": None}


class InspectionPatch(BaseModel):
    structure: str | None = None
    category: str | None = None
    inspector: str | None = None


class FeedbackPayload(BaseModel):
    correct_class: str
    comment: str = ""


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    try:
        model_state["model"] = load_resnet18_model()
        model_state["load_error"] = None
    except Exception as exc:
        model_state["model"] = None
        model_state["load_error"] = str(exc)
    model_state["gate"] = PhotoGate()
    yield


app = FastAPI(
    title="Crack Detection API (ResNet-18 + SQLite)",
    version="1.2.0",
    lifespan=lifespan,
)

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "model_loaded": model_state["model"] is not None,
        "model_path": str(MODEL_PATH),
        "class_names": CLASS_NAMES,
        "checkpoint_meta": CHECKPOINT_META,
        "photo_gate": model_state["gate"].mode if model_state["gate"] else None,
        "error": model_state["load_error"],
    }


@app.get("/inspections")
def read_inspections():
    return {"items": list_inspections()}


@app.get("/inspections/export.csv")
def export_inspections_csv():
    items = list_inspections()
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "ID",
        "Tanggal",
        "Lokasi / Struktur",
        "Jenis Struktur",
        "Inspektur",
        "Hasil Prediksi",
        "Tingkat Keparahan",
        "Keyakinan (%)",
        "Jumlah Retakan",
        "Luas Area Retakan (%)",
        "Koreksi Pengguna",
    ])
    for item in items:
        fb = item.get("feedback") or {}
        writer.writerow([
            item["id"],
            item["created_at"],
            item["structure"],
            item["category"],
            item.get("inspector", ""),
            item["predicted_class"],
            item["severity"],
            f"{(item.get('confidence') or 0) * 100:.1f}",
            item.get("crack_count", 0),
            f"{(item.get('crack_ratio') or 0) * 100:.2f}",
            fb.get("correct_class", ""),
        ])
    content = "\ufeff" + buf.getvalue()
    return Response(
        content=content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="riwayat-strukturscan.csv"'},
    )


@app.get("/inspections/{inspection_id}")
def read_inspection_detail(inspection_id: str):
    item = get_inspection(inspection_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")
    return item


@app.patch("/inspections/{inspection_id}")
def edit_inspection(inspection_id: str, payload: InspectionPatch):
    existing = get_inspection(inspection_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")

    return update_inspection(
        inspection_id,
        structure=payload.structure.strip() if payload.structure is not None else None,
        category=payload.category.strip() if payload.category is not None else None,
        inspector=payload.inspector.strip() if payload.inspector is not None else None,
    )


@app.post("/inspections/{inspection_id}/feedback")
def submit_feedback(inspection_id: str, payload: FeedbackPayload):
    existing = get_inspection(inspection_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")

    if payload.correct_class not in DEFAULT_CLASS_KEYS:
        raise HTTPException(
            status_code=400,
            detail=f"Kelas koreksi tidak valid. Pilihan: {', '.join(DEFAULT_CLASS_KEYS)}",
        )

    image_path = UPLOADS_DIR / existing["image_filename"]
    saved_rel = ""
    if image_path.exists():
        for cls_key in DEFAULT_CLASS_KEYS:
            cls_dir = FEEDBACK_DATASET_DIR / cls_key
            if cls_dir.is_dir():
                for old_copy in cls_dir.glob(f"{inspection_id}_*"):
                    old_copy.unlink(missing_ok=True)
        target_dir = FEEDBACK_DATASET_DIR / payload.correct_class
        target_dir.mkdir(parents=True, exist_ok=True)
        dst = target_dir / f"{inspection_id}_{image_path.name}"
        shutil.copy2(image_path, dst)
        saved_rel = f"dataset_mentah/foto_sendiri/{payload.correct_class}/{dst.name}"

    fb_record = {
        "correct_class": payload.correct_class,
        "correct_label": DISPLAY_NAMES.get(payload.correct_class, payload.correct_class),
        "comment": payload.comment.strip(),
        "saved_to": saved_rel,
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    return update_feedback(inspection_id, fb_record)


@app.delete("/inspections/{inspection_id}")
def remove_inspection(inspection_id: str):
    deleted = delete_inspection(inspection_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")
    return {"deleted": True, "id": inspection_id}


@app.post("/predict")
async def predict_crack(
    file: UploadFile = File(...),
    structure: str = Form("Struktur Lapangan"),
    category: str = Form("Beton"),
    inspector: str = Form(""),
    force: bool = Form(False),
):
    model = model_state["model"]
    if model is None:
        raise HTTPException(
            status_code=503,
            detail=f"Model belum siap: {model_state['load_error']}",
        )

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File harus berupa gambar.")

    contents = await file.read()
    try:
        image = Image.open(BytesIO(contents))
        image.load()
        image = ImageOps.exif_transpose(image)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Gambar tidak valid, rusak, atau terlalu besar.") from exc

    gate = model_state["gate"]
    if gate is not None and not force:
        accepted, reason = gate.check(image)
        if not accepted:
            return JSONResponse(status_code=422, content={"detail": reason, "code": "not_wall"})

    ext = Path(file.filename or "image.png").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        ext = ".png"
    inspection_id = generate_next_id()
    saved_filename = f"{inspection_id}_{uuid4().hex[:8]}{ext}"
    overlay_filename = f"{inspection_id}_{uuid4().hex[:8]}_edges.png"

    analysis = analyze_image(model, image, UPLOADS_DIR / overlay_filename)
    if not force and analysis["predicted_class"] == DISPLAY_NAMES[NOT_A_WALL_CLASS_KEY]:
        (UPLOADS_DIR / overlay_filename).unlink(missing_ok=True)
        return JSONResponse(
            status_code=422,
            content={
                "detail": "Gambar ini terdeteksi bukan foto dinding atau beton. Unggah foto permukaan struktur.",
                "code": "not_wall",
            },
        )
    (UPLOADS_DIR / saved_filename).write_bytes(contents)

    clean_structure = structure.strip() or (file.filename or "Struktur Lapangan")

    record = insert_inspection(
        inspection_id=inspection_id,
        structure=clean_structure,
        category=category.strip() or "Beton",
        inspector=inspector.strip() or "-",
        image_filename=saved_filename,
        overlay_filename=overlay_filename,
        predicted_class=analysis["predicted_class"],
        severity=analysis["severity"],
        confidence=analysis["confidence"],
        probabilities=analysis["probabilities"],
        crack_ratio=analysis["crack_ratio"],
        review_flag=analysis["review_flag"],
        crack_count=analysis["crack_count"],
        cracks=analysis["cracks"],
    )

    return {
        "filename": file.filename,
        **record,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
