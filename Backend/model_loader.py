"""Modul pemuat model deep learning ResNet-18 dan fungsi inferensi satu gambar.

Menangani:
- Pemilihan otomatis file bobot (.pth) terbaru di folder `weights/`
- Pembacaan checkpoint (baik full model maupun state_dict) beserta daftar kelasnya
- Praproses gambar sesuai standar ImageNet (224x224 + normalisasi)
- Inferensi softmax untuk menghasilkan label prediksi dan probabilitas tiap kelas
"""

from pathlib import Path
from typing import Any

import torch
import torch.nn as nn
from PIL import Image
from torchvision import models, transforms

# Direktori penyimpanan bobot hasil training ResNet-18
WEIGHTS_DIR = Path(__file__).parent / "weights"
# Pakai model baru (hasil train.py) bila sudah ada; kalau belum, pakai model lama.
MODEL_PATH = next(
    (p for p in (WEIGHTS_DIR / "resnet18_v2.pth", WEIGHTS_DIR / "resnet18_3kelas_best.pth") if p.exists()),
    WEIGHTS_DIR / "resnet18_v2.pth",
)
# Ukuran dimensi input (lebar x tinggi) standar arsitektur ResNet-18
INPUT_SIZE = 224

# Urutan kelas HARUS sama dengan urutan saat training (ImageFolder = urut abjad
# nama folder). Nilai ini hanya cadangan: bila checkpoint menyimpan
# "class_names", daftar dari checkpoint yang dipakai (lihat load_resnet18_model).
DEFAULT_CLASS_KEYS = ["0_normal_smooth", "1_texture_porous", "2_crack", "3_bukan_dinding"]
CLASS_KEYS: list[str] = list(DEFAULT_CLASS_KEYS)

# Nama tampilan untuk UI. Model ini TIDAK membedakan retak ringan/sedang/berat;
# ia hanya membedakan permukaan normal, tekstur berpori, dan retak.
DISPLAY_NAMES = {
    "0_normal_smooth": "Tidak Ada Retakan (Normal)",
    "1_texture_porous": "Tidak Ada Retakan (Bertekstur/Bermotif)",
    "2_crack": "Retak",
    # Opsional, bila model dilatih ulang dengan kelas tambahan (lihat train.py)
    "3_bukan_dinding": "Tidak Ada Retakan (Bukan Foto Dinding)",
}
NOT_A_WALL_CLASS_KEY = "3_bukan_dinding"
CRACK_CLASS_KEY = "2_crack"

# Metadata checkpoint (mis. best_acc = akurasi validasi terbaik saat training)
CHECKPOINT_META: dict[str, Any] = {}


def display_name(class_key: str) -> str:
    """Mengonversi kunci kelas internal (mis. '2_crack') menjadi label ramah pengguna."""
    return DISPLAY_NAMES.get(class_key, class_key)


# Dipertahankan agar import lama tetap jalan
CLASS_NAMES = [display_name(k) for k in CLASS_KEYS]

# Gunakan GPU CUDA jika tersedia, jika tidak otomatis fallback ke CPU
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# Pipeline praproses gambar: ubah ukuran ke 224x224, konversi ke tensor, dan normalisasi ImageNet
PREPROCESS = transforms.Compose([
    transforms.Resize((INPUT_SIZE, INPUT_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225],
    ),
])


def _extract_state_dict(checkpoint: Any) -> dict[str, torch.Tensor] | None:
    """Mengekstrak dictionary bobot (state_dict) dari berbagai format file checkpoint .pth."""
    if isinstance(checkpoint, dict):
        if "state_dict" in checkpoint and isinstance(checkpoint["state_dict"], dict):
            return checkpoint["state_dict"]
        if "model_state_dict" in checkpoint and isinstance(checkpoint["model_state_dict"], dict):
            return checkpoint["model_state_dict"]
        if all(isinstance(v, torch.Tensor) for v in checkpoint.values()):
            return checkpoint
    return None


def load_resnet18_model(
    model_path: Path = MODEL_PATH,
    num_classes: int | None = None,
) -> nn.Module:
    """Load model ResNet-18 dari file .pth (mendukung state_dict maupun full model)."""
    if not model_path.exists():
        raise FileNotFoundError(
            f"File model tidak ditemukan di: {model_path}. "
            "Silakan letakkan file .pth Anda di folder weights/."
        )

    checkpoint = torch.load(model_path, map_location=DEVICE, weights_only=False)

    # Sinkronkan daftar kelas dan metadata (best_acc, epoch, dll.) dari isi checkpoint bila tersedia
    if isinstance(checkpoint, dict):
        saved_names = checkpoint.get("class_names")
        if isinstance(saved_names, (list, tuple)) and saved_names:
            CLASS_KEYS[:] = [str(n) for n in saved_names]
            CLASS_NAMES[:] = [display_name(k) for k in CLASS_KEYS]
        CHECKPOINT_META.clear()
        CHECKPOINT_META.update(
            {k: v for k, v in checkpoint.items() if isinstance(v, (int, float, str))}
        )

    if num_classes is None:
        num_classes = len(CLASS_KEYS)

    # Bangun arsitektur ResNet-18 dan muat bobot yang tersimpan
    if isinstance(checkpoint, nn.Module):
        model = checkpoint
    else:
        state_dict = _extract_state_dict(checkpoint)
        if state_dict is None:
            raise ValueError("Format file .pth tidak dikenali sebagai model atau state_dict.")

        model = models.resnet18(weights=None)
        model.fc = nn.Linear(model.fc.in_features, num_classes)
        # Hapus awalan 'module.' jika model sebelumnya dilatih dengan DataParallel multi-GPU
        cleaned_state_dict = {
            k.removeprefix("module."): v for k, v in state_dict.items()
        }
        model.load_state_dict(cleaned_state_dict)

    # Pindahkan model ke device (CPU/GPU) dan setel ke mode evaluasi (nonaktifkan dropout/batchnorm train)
    model.to(DEVICE)
    model.eval()
    return model


def predict_image(model: nn.Module, image: Image.Image) -> dict[str, Any]:
    """Jalankan inferensi pada 1 gambar PIL dan kembalikan label + probabilitas tiap kelas."""
    rgb_image = image.convert("RGB")
    # Tambah dimensi batch (1, 3, 224, 224) lalu kirim ke device
    tensor = PREPROCESS(rgb_image).unsqueeze(0).to(DEVICE)

    # Jalankan forward pass tanpa menghitung gradien untuk menghemat memori & waktu
    with torch.no_grad():
        logits = model(tensor)
        probabilities = torch.softmax(logits, dim=1)[0]

    probs_list = probabilities.cpu().tolist()
    if len(probs_list) != len(CLASS_KEYS):
        raise ValueError(
            f"Jumlah output model ({len(probs_list)}) tidak sama dengan jumlah "
            f"kelas ({len(CLASS_KEYS)}). Periksa class_names di checkpoint."
        )
    # Pilih kelas dengan probabilitas tertinggi sebagai prediksi utama
    top_idx = int(torch.argmax(probabilities).item())
    class_key = CLASS_KEYS[top_idx]

    class_probabilities = {
        display_name(CLASS_KEYS[i]): round(prob, 4)
        for i, prob in enumerate(probs_list)
    }

    return {
        "class_key": class_key,
        "is_crack": class_key == CRACK_CLASS_KEY,
        "is_not_wall": class_key == NOT_A_WALL_CLASS_KEY,
        "predicted_class": display_name(class_key),
        "confidence": round(probs_list[top_idx], 4),
        "probabilities": class_probabilities,
    }


def predict_crack_probs(model: nn.Module, images: list[Image.Image]) -> list[float]:
    """Hitung peluang kelas retak untuk beberapa gambar sekaligus (satu batch) - dipakai pemeriksaan per bagian."""
    if not images:
        return []
    batch = torch.stack([PREPROCESS(img.convert("RGB")) for img in images]).to(DEVICE)
    with torch.no_grad():
        probs = torch.softmax(model(batch), dim=1)
    crack_idx = CLASS_KEYS.index(CRACK_CLASS_KEY)
    return [round(float(p), 4) for p in probs[:, crack_idx].cpu().tolist()]
