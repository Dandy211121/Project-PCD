"""Validasi foto: menolak gambar yang jelas bukan foto tembok/beton/permukaan struktur.

Dua pemeriksaan:
1. Warna: tembok, beton, dan jalan umumnya bernada netral (abu-abu, krem, putih).
   Gambar sangat berwarna (ilustrasi, pemandangan, poster) ditolak.
2. Objek (opsional, butuh weights/imagenet_resnet18.pth): ResNet-18 ImageNet asli
   dipakai untuk mengenali objek umum. Pada foto permukaan tembok model ini TIDAK
   yakin pada objek apa pun (skor tertinggi rendah). Bila ia cukup yakin melihat
   suatu objek (orang, hewan, kendaraan, layar, diagram, logo, dll.) dan objek itu
   bukan jenis permukaan, foto ditolak.

Ambang dikalibrasi dari contoh terbatas; foto tembok asli yang tertolak tetap bisa
diperiksa lewat tombol "Tetap periksa" di aplikasi (parameter force=true).
"""

from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torchvision import models, transforms
from torchvision.models import ResNet18_Weights

IMAGENET_WEIGHTS = Path(__file__).parent / "weights" / "imagenet_resnet18.pth"

MIN_SIDE = 64                 # px; lebih kecil dari ini tidak bisa dianalisis
MAX_COLORFULNESS = 45.0       # tembok contoh: 1-6, cat tembok berwarna: ~10-30, ilustrasi pantai: 65
OBJECT_CONFIDENCE = 0.30      # tembok contoh: <= 0.16, diagram/logo/stiker: 0.38-0.57

# Kelas ImageNet yang masih berupa permukaan/bagian bangunan (tidak ditolak)
SURFACE_CLASSES = {
    "stone wall", "chainlink fence", "honeycomb", "manhole cover", "maze",
    "window screen", "window shade", "sliding door", "tile roof", "doormat",
    "prayer rug", "shoji", "spider web", "picket fence", "worm fence", "dam",
    "cliff", "wall clock", "paper towel", "steel arch bridge", "suspension bridge",
    "pier", "cliff dwelling",
}

_TF = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


def colorfulness(image: Image.Image) -> float:
    """Metrik colorfulness Hasler & Süsstrunk (2003)."""
    arr = np.asarray(image.convert("RGB").resize((256, 256)), dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    rg = r - g
    yb = 0.5 * (r + g) - b
    std = np.sqrt(rg.std() ** 2 + yb.std() ** 2)
    mean = np.sqrt(rg.mean() ** 2 + yb.mean() ** 2)
    return float(std + 0.3 * mean)


class PhotoGate:
    def __init__(self, weights_path: Path = IMAGENET_WEIGHTS):
        self.categories = ResNet18_Weights.IMAGENET1K_V1.meta["categories"]
        self.model = None
        self.load_error = None
        if weights_path.exists():
            try:
                model = models.resnet18(weights=None)
                model.load_state_dict(torch.load(weights_path, map_location="cpu"))
                model.eval()
                self.model = model
            except Exception as exc:  # validasi objek dilewati, warna tetap jalan
                self.load_error = str(exc)
        else:
            self.load_error = f"{weights_path.name} tidak ditemukan; hanya cek warna"

    @property
    def mode(self) -> str:
        return "warna+objek" if self.model is not None else "warna"

    def check(self, image: Image.Image) -> tuple[bool, str]:
        """Kembalikan (diterima, alasan_penolakan)."""
        if min(image.size) < MIN_SIDE:
            return False, "Foto terlalu kecil. Gunakan foto dengan resolusi lebih besar."

        too_colorful = colorfulness(image) > MAX_COLORFULNESS
        colorful_reason = (
            "Foto ini sepertinya bukan foto tembok atau beton (warnanya terlalu beragam). "
            "Unggah foto permukaan struktur."
        )

        if self.model is None:
            return (False, colorful_reason) if too_colorful else (True, "")

        with torch.no_grad():
            probs = torch.softmax(self.model(_TF(image.convert("RGB")).unsqueeze(0)), dim=1)[0]
        conf, idx = probs.max(dim=0)
        label = self.categories[int(idx)]
        looks_like_surface = label in SURFACE_CLASSES

        # Objek lain terlihat jelas -> tolak
        if conf.item() >= OBJECT_CONFIDENCE and not looks_like_surface:
            return False, (
                "Foto ini sepertinya bukan foto tembok atau beton. "
                "Unggah foto yang memperlihatkan permukaan struktur dari dekat."
            )
        # Sangat berwarna dan tidak tampak seperti permukaan bangunan -> tolak
        # (tembok bata merah tetap lolos karena terbaca sebagai permukaan)
        if too_colorful and not looks_like_surface:
            return False, colorful_reason

        return True, ""
