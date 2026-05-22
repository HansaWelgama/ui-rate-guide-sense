import io
import os

import matplotlib
matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import shap
import torch
from matplotlib.patches import Patch


# ── Metadata encoding maps ────────────────────────────────────────────────────

CATEGORY_MAP = {
    "Education": 0,
    "Productivity": 1,
    "Business": 2,
    "Social": 3,
    "Communication": 4,
    "Tools": 5,
    "Finance": 6,
    "Health & Fitness": 7,
    "Shopping": 8,
    "Entertainment": 9,
    "Travel": 10,
    "Food & Drink": 11,
    "News & Magazines": 12,
    "Lifestyle": 13,
    "Photography": 14,
    "Music & Audio": 15,
    "Sports": 16,
    "Maps & Navigation": 17,
    "Books & Reference": 18,
    "Medical": 19,
}

CONTENT_RATING_MAP = {
    "Everyone": 0,
    "Everyone 10+": 1,
    "Teen": 2,
    "Mature 17+": 3,
}


# ── Feature names for SHAP chart ──────────────────────────────────────────────
# 12D YOLO + 14D UI pixel + 10D metadata = 36D total

FEATURE_NAMES = [
    "Button Count",
    "Text Count",
    "Input Count",
    "Image Count",
    "Icon Count",
    "List Count",
    "Toolbar Count",
    "Layout Complexity",
    "Spacing Consistency",
    "Hierarchy Score",
    "Total Elements",
    "Area Ratio",
    "UI Quality Score",
    "Layout Balance",
    "Typography Score",
    "Color Harmony",
    "Whitespace",
    "Consistency Score",
    "Contrast Score",
    "Balance Score",
    "Readability Score",
    "Color Contrast",
    "Layout Score",
    "Spacing Score",
    "Density Score",
    "Button Score",
    "Category",
    "App Type",
    "Price ($)",
    "Content Rating",
    "Desc Length (chars)",
    "Desc Word Count",
    "Size (MB)",
    "Installs (encoded)",
    "Name Length",
    "Has Size Info",
]

METADATA_DIM = 10
TOTAL_DIM = 12 + 14 + METADATA_DIM


# ── Installs encoder ──────────────────────────────────────────────────────────

def encode_installs(installs_str: str) -> float:
    if not installs_str:
        return 0.0

    s = str(installs_str).strip().upper().replace(",", "").replace("+", "")

    try:
        if "M" in s:
            return float(s.replace("M", "")) * 1_000_000
        if "K" in s:
            return float(s.replace("K", "")) * 1_000
        return float(s)
    except (ValueError, TypeError):
        return 0.0


# ── Metadata encoder ──────────────────────────────────────────────────────────

def encode_metadata(metadata: dict) -> list:
    category = float(CATEGORY_MAP.get(metadata.get("category", ""), 0))
    app_type = 1.0 if metadata.get("type", "Free") == "Paid" else 0.0

    try:
        price = float(metadata.get("price", 0) or 0)
    except (ValueError, TypeError):
        price = 0.0

    content_rating = float(
        CONTENT_RATING_MAP.get(metadata.get("contentRating", "Everyone"), 0)
    )

    short_desc = str(metadata.get("shortDesc", "") or "")
    desc_length = float(len(short_desc))
    word_count = float(len(short_desc.split()) if short_desc.strip() else 0)

    try:
        size_mb = float(metadata.get("sizeMb", 0) or 0)
    except (ValueError, TypeError):
        size_mb = 0.0

    installs_encoded = encode_installs(str(metadata.get("installs", "") or ""))
    installs_log = float(np.log1p(installs_encoded))

    name = str(metadata.get("name", "") or "")
    name_length = float(len(name))

    has_size = 1.0 if size_mb > 0 else 0.0

    return [
        category,
        app_type,
        price,
        content_rating,
        desc_length,
        word_count,
        size_mb,
        installs_log,
        name_length,
        has_size,
    ]


# ── Feature vector builder ────────────────────────────────────────────────────

def build_combined_features(
    yolo_features: list,
    ui_features: list,
    metadata: dict,
) -> np.ndarray:
    meta_features = encode_metadata(metadata)
    combined = yolo_features + ui_features + meta_features
    return np.array(combined, dtype=np.float32)


# ── SHAP predict function wrapper ─────────────────────────────────────────────

def make_predict_fn(transformer_model, device: torch.device):
    def predict_fn(X: np.ndarray) -> np.ndarray:
        results = []

        for row in X:
            yolo_feat = row[:12].tolist()
            ui_feat = row[12:26].tolist()

            yolo_tensor = torch.FloatTensor(yolo_feat).unsqueeze(0).to(device)
            ui_tensor = torch.FloatTensor(ui_feat).unsqueeze(0).to(device)

            with torch.no_grad():
                _, cumulative_probs = transformer_model.predict_class(
                    yolo_tensor, ui_tensor
                )

            probs = cumulative_probs.squeeze().cpu().numpy()

            p_bad = float(max(0, 1 - probs[0]))
            p_medium = float(max(0, probs[0] - probs[1]))
            p_good = float(max(0, probs[1]))

            total = p_bad + p_medium + p_good
            if total > 0:
                p_bad /= total
                p_medium /= total
                p_good /= total

            rating = float(
                np.clip(1.5 * p_bad + 3.0 * p_medium + 4.5 * p_good, 1.0, 5.0)
            )
            results.append(rating)

        return np.array(results, dtype=np.float32)

    return predict_fn


# ── SHAP value generator ──────────────────────────────────────────────────────

def generate_shap_values(
    transformer_model,
    yolo_features: list,
    ui_features: list,
    metadata: dict,
    device: torch.device,
    n_background: int = 50,
) -> tuple[np.ndarray, np.ndarray]:
    combined = build_combined_features(yolo_features, ui_features, metadata)
    predict_fn = make_predict_fn(transformer_model, device)

    np.random.seed(42)
    noise = np.random.normal(0, 0.1, size=(n_background, len(combined)))
    background = np.clip(
        np.tile(combined, (n_background, 1)) + noise,
        0,
        None,
    ).astype(np.float32)

    explainer = shap.KernelExplainer(predict_fn, background)
    shap_values = explainer.shap_values(
        combined.reshape(1, -1),
        nsamples="auto",
        silent=True,
    )

    if isinstance(shap_values, list):
        shap_values = shap_values[0]

    return np.array(shap_values).reshape(-1), combined


# ── SHAP bar chart plotter ────────────────────────────────────────────────────

def plot_shap_bar_chart(
    shap_values: np.ndarray,
    feature_names: list,
    predicted_rating: float,
    quality_label: str,
    top_n: int = 10,
) -> io.BytesIO:
    import textwrap

    indices = np.argsort(np.abs(shap_values))[::-1][:top_n]
    top_shap = shap_values[indices][::-1]
    top_names = [feature_names[i] for i in indices][::-1]

    wrapped_names = [textwrap.fill(name, width=18) for name in top_names]
    colors = ["#d9534f" if v < 0 else "#2e8b57" for v in top_shap]

    fig_height = max(6.5, top_n * 0.72)
    fig, ax = plt.subplots(figsize=(10, fig_height), facecolor="white")

    bars = ax.barh(
        wrapped_names,
        top_shap,
        color=colors,
        edgecolor="white",
        linewidth=1.2,
        height=0.68,
    )

    max_abs = max(np.max(np.abs(top_shap)), 0.01)
    x_pad = max_abs * 0.12
    ax.set_xlim(-max_abs - x_pad * 1.8, max_abs + x_pad * 1.8)

    for bar, val in zip(bars, top_shap):
        y = bar.get_y() + bar.get_height() / 2
        if val >= 0:
            ax.text(
                val + x_pad * 0.15,
                y,
                f"{val:+.3f}",
                va="center",
                ha="left",
                fontsize=10,
                fontweight="bold",
                color="#1f2937",
            )
        else:
            ax.text(
                val - x_pad * 0.15,
                y,
                f"{val:+.3f}",
                va="center",
                ha="right",
                fontsize=10,
                fontweight="bold",
                color="#1f2937",
            )

    ax.axvline(0, color="#6b7280", linewidth=1.2, linestyle="--")
    ax.set_xlabel("SHAP value contribution", fontsize=11, fontweight="bold")
    ax.set_title(
        f"Top {top_n} Feature Contributions\n"
        f"Predicted Rating: {predicted_rating:.2f}/5.0 | {quality_label}",
        fontsize=13,
        fontweight="bold",
        pad=14,
    )

    legend_elements = [
        Patch(facecolor="#2e8b57", label="Increases rating"),
        Patch(facecolor="#d9534f", label="Decreases rating"),
    ]
    ax.legend(handles=legend_elements, loc="lower right", fontsize=9, frameon=True)

    ax.grid(axis="x", linestyle=":", alpha=0.25)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", labelsize=10)
    ax.tick_params(axis="x", labelsize=9)

    fig.subplots_adjust(left=0.33, right=0.96, top=0.86, bottom=0.12)

    buf = io.BytesIO()
    fig.savefig(
        buf,
        format="png",
        dpi=220,
        facecolor="white",
    )
    plt.close(fig)
    buf.seek(0)
    return buf


# ── SHAP S3 uploader ──────────────────────────────────────────────────────────

def save_shap_to_s3(
    transformer_model,
    yolo_features: list,
    ui_features: list,
    metadata: dict,
    predicted_rating: float,
    quality_label: str,
    device: torch.device,
    s3_client,
    s3_bucket: str,
    original_key: str,
    idx: int,
    presign_expiry: int = 3600,
) -> tuple[str | None, list]:
    try:
        shap_values, _ = generate_shap_values(
            transformer_model=transformer_model,
            yolo_features=yolo_features,
            ui_features=ui_features,
            metadata=metadata,
            device=device,
        )

        shap_buffer = plot_shap_bar_chart(
            shap_values=shap_values,
            feature_names=FEATURE_NAMES,
            predicted_rating=predicted_rating,
            quality_label=quality_label,
        )

        base_name = os.path.splitext(os.path.basename(original_key))[0]
        shap_key = f"xai/shap/{base_name}.png"

        print(f"🔍 UPLOADING SHAP → {shap_key}")

        s3_client.put_object(
            Bucket=s3_bucket,
            Key=shap_key,
            Body=shap_buffer.getvalue(),
            ContentType="image/png",
        )

        top_indices = np.argsort(np.abs(shap_values))[-6:][::-1]
        top_factors = []

        for i in top_indices:
            val = float(shap_values[i])
            top_factors.append(
                {
                    "feature": FEATURE_NAMES[i],
                    "shap_value": val,
                    "direction": "positive" if val > 0 else "negative",
                }
            )

        url = s3_client.generate_presigned_url(
            "get_object",
            Params={"Bucket": s3_bucket, "Key": shap_key},
            ExpiresIn=presign_expiry,
        )

        print(f"✅ SHAP → {shap_key}")
        return url, top_factors

    except Exception as e:
        print(f"⚠️ SHAP S3 failed: {e}")
        import traceback
        traceback.print_exc()
        return None, []