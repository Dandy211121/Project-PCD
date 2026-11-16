from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

from database import (
    UPLOADS_DIR,
    delete_inspection,
    generate_next_id,
    get_inspection,
    get_overview_stats,
    init_db,
    insert_inspection,
    list_inspections,
    map_class_to_severity,
    update_inspection,
)
from model_loader import MODEL_PATH, load_resnet18_model, predict_image
from pcd_edges import generate_crack_edge_overlay

model_state: dict[str, object] = {"model": None, "load_error": None}


class InspectionUpdate(BaseModel):
    structure: str | None = None
    category: str | None = None
    inspector: str | None = None
    status: str | None = None
    notes: str | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    try:
        model_state["model"] = load_resnet18_model()
        model_state["load_error"] = None
    except Exception as exc:
        model_state["model"] = None
        model_state["load_error"] = str(exc)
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
        "error": model_state["load_error"],
    }


@app.get("/overview")
def read_overview():
    return get_overview_stats()


@app.get("/inspections")
def read_inspections():
    return {"items": list_inspections()}


@app.get("/inspections/{inspection_id}")
def read_inspection_detail(inspection_id: str):
    item = get_inspection(inspection_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")
    return item


@app.patch("/inspections/{inspection_id}")
def patch_inspection(inspection_id: str, payload: InspectionUpdate):
    updated = update_inspection(
        inspection_id,
        structure=payload.structure,
        category=payload.category,
        inspector=payload.inspector,
        status=payload.status,
        notes=payload.notes,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Inspeksi tidak ditemukan.")
    return updated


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
    inspector: str = Form("Ir. Bagas Pratama"),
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
    except UnidentifiedImageError as exc:
        raise HTTPException(status_code=400, detail="Gambar tidak valid atau rusak.") from exc

    result = predict_image(model, image)

    ext = Path(file.filename or "image.png").suffix.lower() or ".png"
    inspection_id = generate_next_id()
    saved_filename = f"{inspection_id}_{uuid4().hex[:8]}{ext}"
    (UPLOADS_DIR / saved_filename).write_bytes(contents)

    severity = map_class_to_severity(result["predicted_class"], result["confidence"])
    overlay_filename = f"{inspection_id}_{uuid4().hex[:8]}_edges.png"
    pcd_info = generate_crack_edge_overlay(
        image, UPLOADS_DIR / overlay_filename, severity=severity
    )

    predicted_class = result["predicted_class"]
    confidence = result["confidence"]

    # Jika secara PCD tidak ditemukan celah/garis retakan (misal tembok mulus),
    # cegah model 3-kelas memaksa klasifikasi ke salah satu kelas retakan.
    if not pcd_info["has_crack_features"]:
        predicted_class = "Tidak Ada Retakan (Normal)"
        severity = "ringan"
        confidence = round(max(0.88, 1.0 - pcd_info["crack_ratio"] * 50), 4)

    clean_structure = structure.strip() or (file.filename or "Struktur Lapangan")

    record = insert_inspection(
        inspection_id=inspection_id,
        structure=clean_structure,
        category=category.strip() or "Beton",
        inspector=inspector.strip() or "Ir. Bagas Pratama",
        image_filename=saved_filename,
        overlay_filename=overlay_filename,
        predicted_class=predicted_class,
        severity=severity,
        confidence=confidence,
        probabilities=result["probabilities"],
    )

    return {
        "filename": file.filename,
        **record,
    }
