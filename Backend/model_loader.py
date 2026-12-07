from pathlib import Path
from typing import Any

import torch
import torch.nn as nn
from PIL import Image
from torchvision import models, transforms

# Sesuaikan konfigurasi ini dengan setup training ResNet-18 Anda
MODEL_PATH = Path(__file__).parent / "weights" / "resnet18_4kelas_best.pth"
INPUT_SIZE = 224
CLASS_NAMES = [
    "Tidak Ada Retakan (Normal)",
    "Retak Ringan",
    "Retak Sedang",
    "Retak Berat",
]

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

PREPROCESS = transforms.Compose([
    transforms.Resize((INPUT_SIZE, INPUT_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225],
    ),
])


def _extract_state_dict(checkpoint: Any) -> dict[str, torch.Tensor] | None:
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
    num_classes: int = len(CLASS_NAMES),
) -> nn.Module:
    """Load model ResNet-18 dari file .pth (mendukung state_dict maupun full model)."""
    if not model_path.exists():
        raise FileNotFoundError(
            f"File model tidak ditemukan di: {model_path}. "
            "Silakan letakkan file .pth Anda di folder weights/."
        )

    checkpoint = torch.load(model_path, map_location=DEVICE, weights_only=False)

    if isinstance(checkpoint, nn.Module):
        model = checkpoint
    else:
        state_dict = _extract_state_dict(checkpoint)
        if state_dict is None:
            raise ValueError("Format file .pth tidak dikenali sebagai model atau state_dict.")

        model = models.resnet18(weights=None)
        model.fc = nn.Linear(model.fc.in_features, num_classes)
        cleaned_state_dict = {
            k.removeprefix("module."): v for k, v in state_dict.items()
        }
        model.load_state_dict(cleaned_state_dict)

    model.to(DEVICE)
    model.eval()
    return model


def predict_image(model: nn.Module, image: Image.Image) -> dict[str, Any]:
    """Jalankan inferensi pada 1 gambar PIL dan kembalikan label + probabilitas."""
    rgb_image = image.convert("RGB")
    tensor = PREPROCESS(rgb_image).unsqueeze(0).to(DEVICE)

    with torch.no_grad():
        logits = model(tensor)
        probabilities = torch.softmax(logits, dim=1)[0]

    probs_list = probabilities.cpu().tolist()
    top_idx = int(torch.argmax(probabilities).item())
    predicted_label = (
        CLASS_NAMES[top_idx] if top_idx < len(CLASS_NAMES) else f"Class_{top_idx}"
    )

    class_probabilities = {
        (CLASS_NAMES[i] if i < len(CLASS_NAMES) else f"Class_{i}"): round(prob, 4)
        for i, prob in enumerate(probs_list)
    }

    return {
        "predicted_class": predicted_label,
        "confidence": round(probs_list[top_idx], 4),
        "probabilities": class_probabilities,
    }
