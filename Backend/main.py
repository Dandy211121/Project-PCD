from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError

from database import (
    UPLOADS_DIR,
    delete_inspection,
    generate_next_id,
    get_inspection,
    init_db,
    insert_inspection,
    list_inspections,
)
from analysis import analyze_image
from model_loader import CHECKPOINT_META, CLASS_NAMES, MODEL_PATH, load_resnet18_model
from photo_gate import PhotoGate

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}

model_state: dict[str, object] = {"model": None, "load_error": None, "gate": None}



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
    version="1.1.0",
    lifespan=lifespan,
)

# Pastikan folder uploads tersedia sebelum mount StaticFiles
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# Izinkan request dari React + Vite dev server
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
        # best_acc = akurasi VALIDASI terbaik saat training (bukan akurasi data test)
        "checkpoint_meta": CHECKPOINT_META,
        "photo_gate": model_state["gate"].mode if model_state["gate"] else None,
        "error": model_state["load_error"],
    }


@app.get("/inspections")
def read_inspections():
    return {"items": list_inspections()}


@app.get("/inspections/{inspection_id}")
def read_inspection_detail(inspection_id: str):
    item = get_inspection(inspection_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")
    return item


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
        # Foto HP sering disimpan miring + tag EXIF; luruskan sebelum dianalisis
        image = ImageOps.exif_transpose(image)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Gambar tidak valid, rusak, atau terlalu besar.") from exc

    # Tolak foto yang jelas bukan tembok/beton (bisa dilewati dengan force=true)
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
    )

    return {
        "filename": file.filename,
        **record,
    }
