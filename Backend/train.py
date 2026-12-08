"""Training (fine-tuning) ResNet-18 untuk klasifikasi permukaan dinding/beton.

Hasilnya langsung bisa dipakai aplikasi: checkpoint disimpan dengan format
{"model_state_dict", "class_names", "best_acc", ...} yang dibaca model_loader.py.

STRUKTUR DATA (pilih salah satu)
A. Sudah dibagi sendiri:
    dataset/
    ├── train/  0_normal_smooth/  1_texture_porous/  2_crack/  [3_bukan_dinding/]
    ├── val/    (subfolder sama)
    └── test/   (subfolder sama, opsional tapi sangat disarankan)

B. Belum dibagi (skrip membagi otomatis 70/15/15, per kelas, seed tetap):
    dataset/
    ├── 0_normal_smooth/
    ├── 1_texture_porous/
    └── 2_crack/
   Daftar pembagian disimpan ke <out>.split.json agar data test tetap sama.

Nama folder = nama kelas, diurutkan abjad (beri awalan angka seperti di atas).

CONTOH
    python train.py dataset --epochs 25
    python train.py dataset --epochs 25 --out weights/resnet18_v2.pth
Lalu evaluasi data test:
    python evaluate.py dataset/test        (struktur A)
Untuk dipakai aplikasi: ganti MODEL_PATH di model_loader.py ke file baru,
atau timpa weights/resnet18_3kelas_best.pth (backup dulu file lama).

Tanpa GPU training tetap jalan tapi lambat; Google Colab (Runtime > GPU) jauh lebih cepat.
"""

import argparse
import json
import random
import time
from collections import Counter
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image, ImageOps
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

# Ekstensi gambar yang dikenali serta konstanta normalisasi standar ImageNet
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
INPUT_SIZE = 224
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]

# Augmentasi: meniru variasi foto lapangan (jarak, sudut, cahaya, blur, warna cat)
TRAIN_TF = transforms.Compose([
    transforms.RandomResizedCrop(INPUT_SIZE, scale=(0.5, 1.0), ratio=(0.75, 1.33)),
    transforms.RandomHorizontalFlip(),
    transforms.RandomVerticalFlip(),
    transforms.RandomRotation(15),
    transforms.ColorJitter(brightness=0.35, contrast=0.35, saturation=0.25, hue=0.03),
    transforms.RandomGrayscale(p=0.1),
    transforms.RandomApply([transforms.GaussianBlur(5, sigma=(0.1, 1.5))], p=0.2),
    transforms.ToTensor(),
    transforms.Normalize(MEAN, STD),
])
# Transformasi evaluasi/validasi — HARUS sama dengan PREPROCESS di model_loader.py
EVAL_TF = transforms.Compose([
    transforms.Resize((INPUT_SIZE, INPUT_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(MEAN, STD),
])


class ImageListDataset(Dataset):
    """Dataset PyTorch sederhana yang memuat daftar pasangan (path_gambar, label_kelas)."""

    def __init__(self, samples: list[tuple[str, int]], tf):
        self.samples, self.tf = samples, tf

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, i):
        path, label = self.samples[i]
        # Perbaiki rotasi EXIF dan konversi ke RGB sebelum menerapkan transformasi
        img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
        return self.tf(img), label


def list_images(folder: Path) -> list[Path]:
    """Mengembalikan daftar terurut seluruh file gambar di dalam folder secara rekursif."""
    return sorted(p for p in folder.rglob("*") if p.suffix.lower() in IMAGE_EXTS)


def class_dirs(root: Path) -> list[str]:
    """Mengembalikan daftar nama subfolder kelas yang terurut secara alfabetis."""
    return sorted(p.name for p in root.iterdir() if p.is_dir())


def build_splits(data_dir: Path, split_file: Path, seed: int):
    """Membagi dataset menjadi train/val/test dan mengembalikan (class_names, splits)."""
    # Kasus A: folder sudah terbagi manual menjadi train/ dan val/ (serta opsional test/)
    if (data_dir / "train").is_dir() and (data_dir / "val").is_dir():
        classes = class_dirs(data_dir / "train")
        splits = {}
        for name in ("train", "val", "test"):
            d = data_dir / name
            splits[name] = [
                (str(p), idx)
                for idx, c in enumerate(classes)
                if (d / c).is_dir()
                for p in list_images(d / c)
            ] if d.is_dir() else []
        return classes, splits

    # Kasus B1: gunakan file split yang pernah disimpan sebelumnya agar evaluasi tetap konsisten
    if split_file.exists():
        saved = json.loads(split_file.read_text(encoding="utf-8"))
        print(f"Memakai pembagian data tersimpan: {split_file}")
        return saved["class_names"], {k: [tuple(s) for s in v] for k, v in saved["splits"].items()}

    # Kasus B2: bagi otomatis secara stratified (70% train, 15% val, 15% test) per kelas
    classes = class_dirs(data_dir)
    rng = random.Random(seed)
    splits = {"train": [], "val": [], "test": []}
    for idx, c in enumerate(classes):
        files = [str(p) for p in list_images(data_dir / c)]
        rng.shuffle(files)
        n_test, n_val = round(len(files) * 0.15), round(len(files) * 0.15)
        splits["test"] += [(f, idx) for f in files[:n_test]]
        splits["val"] += [(f, idx) for f in files[n_test:n_test + n_val]]
        splits["train"] += [(f, idx) for f in files[n_test + n_val:]]
    split_file.write_text(json.dumps({"class_names": classes, "splits": splits}, indent=1), encoding="utf-8")
    print(f"Pembagian data disimpan ke {split_file}")
    return classes, splits


def run_epoch(model, loader, device, criterion=None, optimizer=None):
    """Menjalankan 1 epoch training (jika optimizer diberikan) atau evaluasi (tanpa gradien)."""
    training = optimizer is not None
    model.train(training)
    total_loss, preds, labels = 0.0, [], []
    with torch.set_grad_enabled(training):
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            out = model(x)
            if criterion is not None:
                loss = criterion(out, y)
                total_loss += loss.item() * x.size(0)
                if training:
                    optimizer.zero_grad()
                    loss.backward()
                    optimizer.step()
            preds += out.argmax(1).tolist()
            labels += y.tolist()
    return total_loss / max(len(labels), 1), np.array(preds), np.array(labels)


def metrics(preds, labels, n):
    """Menghitung akurasi keseluruhan, macro F1-score, dan confusion matrix ukuran n x n."""
    cm = np.zeros((n, n), dtype=int)
    for t, p in zip(labels, preds):
        cm[t, p] += 1
    acc = np.trace(cm) / max(cm.sum(), 1)
    f1s = []
    for k in range(n):
        tp = cm[k, k]
        prec = tp / cm[:, k].sum() if cm[:, k].sum() else 0.0
        rec = tp / cm[k, :].sum() if cm[k, :].sum() else 0.0
        f1s.append(2 * prec * rec / (prec + rec) if prec + rec else 0.0)
    return float(acc), float(np.mean(f1s)), cm


def main():
    """Titik masuk CLI untuk menjalankan training, early stopping, dan evaluasi data test."""
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("data_dir", type=Path)
    ap.add_argument("--out", type=Path, default=Path("weights/resnet18_retrained.pth"))
    ap.add_argument("--epochs", type=int, default=25)
    ap.add_argument("--warmup-epochs", type=int, default=3, help="epoch awal: hanya layer fc yang dilatih")
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--patience", type=int, default=6, help="early stopping bila val F1 tidak naik")
    ap.add_argument("--workers", type=int, default=0)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--no-pretrained", action="store_true", help="jangan pakai bobot ImageNet (tidak disarankan)")
    args = ap.parse_args()

    # Tetapkan random seed agar proses training dapat direproduksi
    random.seed(args.seed); np.random.seed(args.seed); torch.manual_seed(args.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    classes, splits = build_splits(args.data_dir, args.out.with_suffix(".split.json"), args.seed)
    n = len(classes)
    print("Kelas:", classes)
    for name, s in splits.items():
        print(f"  {name:<5}: {len(s):>6} gambar  {dict(sorted(Counter(classes[l] for _, l in s).items()))}")
    if not splits["train"] or not splits["val"]:
        raise SystemExit("Data train/val kosong.")

    # Siapkan DataLoader untuk batch data latih dan validasi
    train_dl = DataLoader(ImageListDataset(splits["train"], TRAIN_TF), args.batch_size, shuffle=True,
                          num_workers=args.workers, pin_memory=device.type == "cuda")
    val_dl = DataLoader(ImageListDataset(splits["val"], EVAL_TF), args.batch_size, num_workers=args.workers)

    # Muat arsitektur ResNet-18 pretrained ImageNet lalu ganti head klasifikasi (Dropout + Linear)
    weights = None if args.no_pretrained else models.ResNet18_Weights.IMAGENET1K_V1
    model = models.resnet18(weights=weights)
    model.fc = nn.Sequential(nn.Dropout(0.3), nn.Linear(model.fc.in_features, n))
    model.to(device)

    # Bobot kelas: kelas yang gambarnya sedikit diberi bobot lebih besar untuk mengatasi imbalance
    counts = Counter(l for _, l in splits["train"])
    class_w = torch.tensor([len(splits["train"]) / (n * max(counts[k], 1)) for k in range(n)],
                           dtype=torch.float32, device=device)
    criterion = nn.CrossEntropyLoss(weight=class_w, label_smoothing=0.1)

    best_f1, best_acc, bad_epochs = -1.0, 0.0, 0
    for epoch in range(1, args.epochs + 1):
        # Fase 1 (warm-up): latih layer fc saja; Fase 2 (fine-tuning): buka seluruh layer jaringan
        if epoch == 1 or epoch == args.warmup_epochs + 1:
            warm = epoch <= args.warmup_epochs
            for name, p in model.named_parameters():
                p.requires_grad = (not warm) or name.startswith("fc.")
            optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad],
                                          lr=args.lr * (3 if warm else 1), weight_decay=1e-4)
            remaining = args.warmup_epochs if warm else args.epochs - args.warmup_epochs
            scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(remaining, 1))
            print("-- warm-up: hanya fc" if warm else "-- fine-tuning seluruh jaringan")

        t0 = time.time()
        tr_loss, tr_p, tr_y = run_epoch(model, train_dl, device, criterion, optimizer)
        va_loss, va_p, va_y = run_epoch(model, val_dl, device, criterion)
        scheduler.step()
        tr_acc, _, _ = metrics(tr_p, tr_y, n)
        va_acc, va_f1, _ = metrics(va_p, va_y, n)
        print(f"Epoch {epoch:>3}/{args.epochs}  train loss {tr_loss:.4f} acc {tr_acc:.3f}  |  "
              f"val loss {va_loss:.4f} acc {va_acc:.3f} F1 {va_f1:.3f}  ({time.time() - t0:.0f}s)")

        # Simpan checkpoint apabila Macro F1 validasi mencetak rekor terbaik baru
        if va_f1 > best_f1:
            best_f1, best_acc, bad_epochs = va_f1, va_acc, 0
            # Simpan Linear di kunci "fc.*" agar cocok dengan model_loader (fc = nn.Linear)
            state = {k.replace("fc.1.", "fc."): v.cpu() for k, v in model.state_dict().items()}
            torch.save({
                "model_state_dict": state,
                "class_names": classes,
                "best_acc": round(best_acc, 4),
                "best_val_f1": round(best_f1, 4),
                "epoch": epoch,
            }, args.out)
            print(f"   [OK] model terbaik disimpan ke {args.out}")
        else:
            # Hentikan training lebih awal (early stopping) bila validasi stagnan selama `patience` epoch
            bad_epochs += 1
            if bad_epochs >= args.patience:
                print(f"Early stopping: val F1 tidak naik selama {args.patience} epoch.")
                break

    print(f"\nVal terbaik: acc {best_acc:.4f}, macro F1 {best_f1:.4f}")

    # Evaluasi akhir menggunakan bobot terbaik pada data test yang belum pernah dilihat saat training
    if splits["test"]:
        ckpt = torch.load(args.out, map_location=device, weights_only=False)
        test_model = models.resnet18(weights=None)
        test_model.fc = nn.Linear(test_model.fc.in_features, n)
        test_model.load_state_dict(ckpt["model_state_dict"])
        test_model.to(device)
        test_dl = DataLoader(ImageListDataset(splits["test"], EVAL_TF), args.batch_size, num_workers=args.workers)
        _, te_p, te_y = run_epoch(test_model, test_dl, device)
        te_acc, te_f1, cm = metrics(te_p, te_y, n)
        print(f"\n=== DATA TEST ({len(te_y)} gambar) - angka ini yang dilaporkan ===")
        print(f"Akurasi {te_acc * 100:.2f}%   Macro F1 {te_f1 * 100:.2f}%")
        print("Confusion matrix (baris = asli, kolom = prediksi):")
        for k in range(n):
            print(f"  {classes[k]:<20}" + "".join(f"{v:>8}" for v in cm[k]))
    else:
        print("Tidak ada data test. Siapkan data test lalu jalankan evaluate.py.")


if __name__ == "__main__":
    main()
