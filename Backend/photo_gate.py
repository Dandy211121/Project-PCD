"""Validasi foto cepat: menolak gambar terlalu kecil atau terlalu berwarna-warni.

Validasi objek bukan dinding kini ditangani oleh kelas `3_bukan_dinding` pada
model ResNet-18 v2, sehingga gerbang awal ini cukup memeriksa ukuran minimum
dan tingkat warna (colorfulness) sebelum inferensi.

Foto tembok asli yang tertolak tetap bisa diperiksa lewat tombol
"Tetap periksa" di aplikasi (parameter force=true).
"""

import numpy as np
from PIL import Image

MIN_SIDE = 64             # px; lebih kecil dari ini tidak bisa dianalisis
# Hanya menolak gambar yang sangat mencolok (logo, ilustrasi: >100). Tembok bata merah
# bernilai ~60, cat berwarna ~10-30; sisanya diputuskan kelas 3_bukan_dinding pada model.
MAX_COLORFULNESS = 90.0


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
    @property
    def mode(self) -> str:
        return "warna"

    def check(self, image: Image.Image) -> tuple[bool, str]:
        """Kembalikan (diterima, alasan_penolakan)."""
        if min(image.size) < MIN_SIDE:
            return False, "Foto terlalu kecil. Gunakan foto dengan resolusi lebih besar."

        if colorfulness(image) > MAX_COLORFULNESS:
            return False, (
                "Foto ini sepertinya bukan foto tembok atau beton (warnanya terlalu beragam). "
                "Unggah foto permukaan struktur."
            )

        return True, ""
