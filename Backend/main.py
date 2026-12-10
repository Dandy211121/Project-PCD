"""Server REST API FastAPI untuk aplikasi StrukturScan (deteksi retakan dinding/beton).

Menyediakan endpoint untuk:
- Mengecek kesehatan server dan status model ResNet-18 (`/health`)
- Mengunggah foto dan menjalankan analisis AI + PCD (`/predict`)
- Melihat, mengubah metadata, menghapus, mengekspor CSV, dan memberi koreksi
  label (feedback) pada riwayat inspeksi (`/inspections/...`)
"""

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

# Ekstensi gambar yang diizinkan untuk disimpan ke disk
ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
# Folder tujuan penyalinan foto hasil koreksi pengguna untuk bahan retraining
FEEDBACK_DATASET_DIR = Path(__file__).parent / "feedback_foto"

# Menyimpan instance model ResNet-18, error pemuatan (jika ada), dan PhotoGate di memori
model_state: dict[str, object] = {"model": None, "load_error": None, "gate": None}


class InspectionPatch(BaseModel):
    """Skema payload untuk memperbarui metadata inspeksi (PATCH)."""

    structure: str | None = None
    category: str | None = None
    inspector: str | None = None


class FeedbackPayload(BaseModel):
    """Skema payload untuk mengirim koreksi label kelas dari pengguna."""

    correct_class: str
    comment: str = ""


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Siklus hidup aplikasi: inisialisasi database, muat model AI, dan siapkan PhotoGate saat startup."""
    init_db()
    try:
        model_state["model"] = load_resnet18_model()
        model_state["load_error"] = None
    except Exception as exc:
        # Jika bobot model belum ada/rusak, server tetap hidup agar /health bisa melaporkan errornya
        model_state["model"] = None
        model_state["load_error"] = str(exc)
    model_state["gate"] = PhotoGate()
    yield


# Inisialisasi aplikasi utama FastAPI
app = FastAPI(
    title="Crack Detection API (ResNet-18 + SQLite)",
    version="1.2.0",
    lifespan=lifespan,
)

# Pastikan folder unggahan tersedia lalu sajikan sebagai file statis di URL /uploads
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# Aktifkan CORS agar frontend Vite (port 5173) diizinkan memanggil API ini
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
    """Endpoint pengecekan status server, kesiapan model, dan informasi checkpoint."""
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
    """Mengambil seluruh daftar riwayat inspeksi dari SQLite (terurut dari yang terbaru)."""
    return {"items": list_inspections()}


@app.get("/inspections/export.csv")
def export_inspections_csv():
    """Mengekspor seluruh riwayat inspeksi ke format CSV (UTF-8 dengan BOM agar rapi di Excel)."""
    items = list_inspections()
    buf = StringIO()
    writer = csv.writer(buf)
    # Tulis baris header kolom CSV
    writer.writerow([
        "ID",
        "Tanggal",
        "Lokasi / Struktur",
        "Jenis Struktur",
        "Inspektur",
        "Hasil Prediksi",
        "Tingkat Keparahan",
        "Keyakinan (%)",
        "Luas Area Retakan (%)",
        "Koreksi Pengguna",
    ])
    # Tulis data setiap baris inspeksi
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
            f"{(item.get('crack_ratio') or 0) * 100:.2f}",
            fb.get("correct_class", ""),
        ])
    # Tambahkan UTF-8 BOM (\ufeff) supaya karakter dan kolom terbaca benar saat dibuka di Microsoft Excel
    content = "\ufeff" + buf.getvalue()
    return Response(
        content=content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="riwayat-strukturscan.csv"'},
    )


@app.get("/inspections/{inspection_id}")
def read_inspection_detail(inspection_id: str):
    """Mengambil detail satu inspeksi berdasarkan ID."""
    item = get_inspection(inspection_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")
    return item


@app.patch("/inspections/{inspection_id}")
def edit_inspection(inspection_id: str, payload: InspectionPatch):
    """Memperbarui informasi lokasi/struktur, kategori, atau nama inspektur pada inspeksi tertentu."""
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
    """Menyimpan koreksi label dari pengguna sekaligus menyalin foto ke folder dataset latihan."""
    existing = get_inspection(inspection_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")

    # Validasi agar kelas koreksi sesuai daftar kelas yang didukung model
    if payload.correct_class not in DEFAULT_CLASS_KEYS:
        raise HTTPException(
            status_code=400,
            detail=f"Kelas koreksi tidak valid. Pilihan: {', '.join(DEFAULT_CLASS_KEYS)}",
        )

    image_path = UPLOADS_DIR / existing["image_filename"]
    saved_rel = ""
    if image_path.exists():
        # Hapus salinan lama foto ini di folder kelas lain jika pengguna mengubah koreksinya
        for cls_key in DEFAULT_CLASS_KEYS:
            cls_dir = FEEDBACK_DATASET_DIR / cls_key
            if cls_dir.is_dir():
                for old_copy in cls_dir.glob(f"{inspection_id}_*"):
                    old_copy.unlink(missing_ok=True)
        # Salin foto ke subfolder kelas koreksi untuk dipakai saat retraining
        target_dir = FEEDBACK_DATASET_DIR / payload.correct_class
        target_dir.mkdir(parents=True, exist_ok=True)
        dst = target_dir / f"{inspection_id}_{image_path.name}"
        shutil.copy2(image_path, dst)
        saved_rel = f"feedback_foto/{payload.correct_class}/{dst.name}"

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
    """Menghapus data inspeksi dari database beserta file foto asli dan gambar overlay-nya."""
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
    batch_id: str = Form(""),
):
    """Menerima unggahan foto, memvalidasi, menganalisis retakan (AI + PCD), dan menyimpan hasilnya."""
    model = model_state["model"]
    if model is None:
        raise HTTPException(
            status_code=503,
            detail=f"Model belum siap: {model_state['load_error']}",
        )

    # Pastikan tipe MIME file yang diunggah adalah gambar
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File harus berupa gambar.")

    # Baca byte gambar dan perbaiki orientasi EXIF (misalnya foto potret dari kamera HP)
    contents = await file.read()
    try:
        image = Image.open(BytesIO(contents))
        image.load()
        image = ImageOps.exif_transpose(image)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Gambar tidak valid, rusak, atau terlalu besar.") from exc

    # Gerbang validasi awal (ukuran minimum & tingkat warna); dilewati bila force=True
    gate = model_state["gate"]
    if gate is not None and not force:
        accepted, reason = gate.check(image)
        if not accepted:
            return JSONResponse(status_code=422, content={"detail": reason, "code": "not_wall"})

    # Buat ID unik inspeksi dan nama file untuk foto asli serta gambar overlay garis retakan
    ext = Path(file.filename or "image.png").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        ext = ".png"
    inspection_id = generate_next_id()
    saved_filename = f"{inspection_id}_{uuid4().hex[:8]}{ext}"
    overlay_filename = f"{inspection_id}_{uuid4().hex[:8]}_edges.png"

    # Jalankan pipeline analisis gabungan (ResNet-18 + deteksi piksel retakan PCD)
    analysis = analyze_image(model, image, UPLOADS_DIR / overlay_filename)
    # Jika model mendeteksi foto bukan dinding dan pengguna tidak memaksa (force=False), tolak foto
    if not force and analysis["predicted_class"] == DISPLAY_NAMES[NOT_A_WALL_CLASS_KEY]:
        (UPLOADS_DIR / overlay_filename).unlink(missing_ok=True)
        return JSONResponse(
            status_code=422,
            content={
                "detail": "Gambar ini terdeteksi bukan foto dinding atau beton. Unggah foto permukaan struktur.",
                "code": "not_wall",
            },
        )
    # Simpan foto asli ke folder uploads setelah lolos semua validasi
    (UPLOADS_DIR / saved_filename).write_bytes(contents)

    clean_structure = structure.strip() or (file.filename or "Struktur Lapangan")

    # Catat seluruh hasil pemeriksaan ke database SQLite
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
        # ID kelompok unggahan folder/multi-foto agar hasilnya bisa digabung jadi satu laporan
        batch_id=batch_id.strip()[:64],
    )

    return {
        "filename": file.filename,
        **record,
    }


# Jalankan server pengembangan lokal secara langsung saat file ini dieksekusi
if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
