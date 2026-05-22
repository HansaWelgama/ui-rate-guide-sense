from flask import Flask, request, jsonify
from flask_cors import CORS
from ultralytics import YOLO
import torch
import torch.nn as nn
import numpy as np
import cv2
from PIL import Image
import io
import os
import boto3
from dotenv import load_dotenv

#  Import XAI modules
from xai.gradcam import save_gradcam_to_s3

# SHAP optional - won't crash if missing
try:
    from xai.shap_explainer import save_shap_to_s3
except ImportError:
    print("⚠️ SHAP disabled - Grad-CAM + predictions still work")
    save_shap_to_s3 = None

load_dotenv()

app = Flask(__name__)
CORS(app)


# ============================================================================
# ORDINAL TRANSFORMER MODEL DEFINITION
# ============================================================================

class OrdinalCrossModalTransformer(nn.Module):
    def __init__(self, yolo_dim=12, ui_dim=14, d_model=128, nhead=4,
                 num_layers=2, dropout=0.3):
        super(OrdinalCrossModalTransformer, self).__init__()

        self.yolo_proj = nn.Linear(yolo_dim, d_model)
        self.ui_proj   = nn.Linear(ui_dim, d_model)
        self.yolo_pos  = nn.Parameter(torch.randn(1, 1, d_model))
        self.ui_pos    = nn.Parameter(torch.randn(1, 1, d_model))

        encoder_layer = nn.TransformerEncoderLayer(
            d_model=d_model, nhead=nhead, dim_feedforward=d_model * 4,
            dropout=dropout, batch_first=True
        )
        self.transformer = nn.TransformerEncoder(encoder_layer, num_layers=num_layers)

        self.ordinal_head = nn.Sequential(
            nn.Linear(d_model * 2, d_model),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(d_model, 2)
        )

    def forward(self, yolo_feats, ui_feats):
        batch_size = yolo_feats.size(0)
        yolo_embed = self.yolo_proj(yolo_feats).unsqueeze(1) + self.yolo_pos
        ui_embed   = self.ui_proj(ui_feats).unsqueeze(1)   + self.ui_pos
        sequence   = torch.cat([yolo_embed, ui_embed], dim=1)
        attended   = self.transformer(sequence)
        fused      = attended.view(batch_size, -1)
        return self.ordinal_head(fused)

    def predict_class(self, yolo_feats, ui_feats):
        cumulative_logits = self.forward(yolo_feats, ui_feats)
        cumulative_probs  = torch.sigmoid(cumulative_logits)
        predicted_class   = (cumulative_probs > 0.5).sum(dim=1)
        return predicted_class, cumulative_probs


# ============================================================================
# LOAD MODELS
# ============================================================================

print("🚀 Loading models...")

device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
print(f"📍 Using device: {device}")

yolo_model = YOLO("./models/best.pt")
print("✅ YOLO loaded")

transformer_model = OrdinalCrossModalTransformer(
    yolo_dim=12, ui_dim=14, d_model=128, nhead=4, num_layers=2, dropout=0.3
).to(device)
checkpoint = torch.load(
    "./models/final_production_model.pth",
    map_location=device,
    weights_only=False,
)
transformer_model.load_state_dict(checkpoint['model_state_dict'])
transformer_model.eval()
print("✅ Ordinal Transformer loaded")


# ============================================================================
# S3 CLIENT SETUP
# ============================================================================

s3_client = boto3.client(
    "s3",
    region_name=os.getenv("AWS_REGION", "eu-north-1"),
    aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
    aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
)
S3_BUCKET               = os.getenv("S3_BUCKET", "ui-rate-screenshots-himan")
ANNOTATED_PRESIGN_EXPIRY = int(os.getenv("ANNOTATED_PRESIGN_EXPIRY", 3600))


# ============================================================================
# FEATURE EXTRACTION
# ============================================================================

def extract_yolo_features(yolo_results, img_width=1080, img_height=1920):
    boxes       = yolo_results[0].boxes
    class_names = ['button', 'text', 'input', 'image', 'icon', 'list', 'toolbar']
    class_counts = {c: 0 for c in class_names}
    bboxes, areas = [], []

    for box in boxes:
        class_id = int(box.cls[0])
        x1, y1, x2, y2 = box.xyxy[0].tolist()
        if class_id < len(class_names):
            class_counts[class_names[class_id]] += 1
        bboxes.append({'x1': x1, 'y1': y1, 'x2': x2, 'y2': y2})
        areas.append((x2 - x1) * (y2 - y1))

    screen_area = img_width * img_height
    return [
        float(class_counts['button']),
        float(class_counts['text']),
        float(class_counts['input']),
        float(class_counts['image']),
        float(class_counts['icon']),
        float(class_counts['list']),
        float(class_counts['toolbar']),
        float(_calculate_layout_complexity(bboxes, img_width, img_height)),
        float(_calculate_spacing_consistency(bboxes)),
        float(_calculate_hierarchy_score(areas)),
        float(len(boxes)),
        float(sum(areas) / screen_area if screen_area > 0 else 0),
    ]


def _calculate_layout_complexity(bboxes, width, height):
    if not bboxes:
        return 0.0
    grid_size = 10
    grid = np.zeros((grid_size, grid_size))
    for bbox in bboxes:
        cx = (bbox['x1'] + bbox['x2']) / 2
        cy = (bbox['y1'] + bbox['y2']) / 2
        gx = min(int((cx / width)  * grid_size), grid_size - 1)
        gy = min(int((cy / height) * grid_size), grid_size - 1)
        grid[gy, gx] += 1
    return (grid > 0).sum() / (grid_size * grid_size)


def _calculate_spacing_consistency(bboxes):
    if len(bboxes) < 2:
        return 1.0
    sorted_boxes = sorted(bboxes, key=lambda b: b['y1'])
    gaps = [
        sorted_boxes[i + 1]['y1'] - sorted_boxes[i]['y2']
        for i in range(len(sorted_boxes) - 1)
        if sorted_boxes[i + 1]['y1'] - sorted_boxes[i]['y2'] > 0
    ]
    if not gaps:
        return 1.0
    return 1.0 / (1.0 + np.std(gaps) / (np.mean(gaps) + 1e-6))


def _calculate_hierarchy_score(areas):
    if len(areas) < 2:
        return 0.5 if areas else 0.0
    return min(np.std(areas) / (np.mean(areas) + 1e-6), 1.0)


def extract_ui_features(img_array, button_count=0):
    h, w   = img_array.shape[:2]
    gray   = cv2.cvtColor(img_array, cv2.COLOR_RGB2GRAY)
    pixels = img_array.reshape(-1, 3)

    if len(pixels) > 10000:
        pixels = pixels[np.random.choice(len(pixels), 10000, replace=False)]

    color_harmony = 1.0 - min(np.std(pixels.astype(float), axis=0).mean() / 255.0, 1.0)

    _, thresh  = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY)
    whitespace = np.sum(thresh == 255) / thresh.size
    contrast   = min(gray.std() / 128.0, 1.0)

    left  = gray[:, :w // 2]
    right = np.flip(gray[:, w // 2:], axis=1)
    min_w = min(left.shape[1], right.shape[1])
    balance = 1.0 - min(
        np.abs(left[:, :min_w].astype(float) - right[:, :min_w].astype(float)).mean() / 255.0, 1.0
    )

    edges      = cv2.Canny(gray, 50, 150)
    readability = min(np.sum(edges > 0) / edges.size * 2, 1.0)
    density     = min(np.sum(edges > 0) / edges.size * 3, 1.0)

    ui_quality_score  = 0.3 * balance + 0.3 * readability + 0.2 * color_harmony + 0.2 * whitespace
    consistency_score = (balance + readability) / 2
    button_score      = min(button_count / 10.0, 1.0)

    return [
        ui_quality_score, balance, readability, color_harmony, whitespace,
        consistency_score, contrast, balance, readability, contrast,
        balance, whitespace, density, button_score,
    ]


# ============================================================================
# ANNOTATED IMAGE → S3
# ============================================================================

def save_annotated_image_to_s3(yolo_results, original_key: str, idx: int) -> str | None:
    try:
        annotated_bgr = yolo_results[0].plot(labels=False, conf=False)  # Clean
        annotated_pil = Image.fromarray(cv2.cvtColor(annotated_bgr, cv2.COLOR_BGR2RGB))

        buf = io.BytesIO()
        annotated_pil.save(buf, format="JPEG", quality=90)
        buf.seek(0)

        base_name = os.path.splitext(os.path.basename(original_key))[0]
        
        #  FIXED - NO _{idx}
        annotated_key = f"annotated/{base_name}.jpg"  # Matches backend!

        print(f"🔍 UPLOADING ANNOTATED → {annotated_key}")

        s3_client.put_object(
            Bucket=S3_BUCKET, 
            Key=annotated_key,
            Body=buf, 
            ContentType="image/jpeg"
        )

        url = s3_client.generate_presigned_url(
            "get_object",
            Params={"Bucket": S3_BUCKET, "Key": annotated_key},
            ExpiresIn=ANNOTATED_PRESIGN_EXPIRY,
        )
        print(f"✅ Annotated → {annotated_key}")
        return url

    except Exception as e:
        print(f"⚠️ Annotated failed: {e}")
        return None

# ============================================================================
# CORE PREDICTION LOGIC
# ============================================================================

def run_prediction_on_image(img, img_array, img_width, img_height, idx=0):
    temp_path = f"./temp_pred_{idx}.jpg"
    img.save(temp_path)

    try:
        results       = yolo_model(temp_path, conf=0.25, verbose=False)
        yolo_features = extract_yolo_features(results, img_width, img_height)
        ui_features   = extract_ui_features(img_array, button_count=int(yolo_features[0]))

        yolo_tensor = torch.FloatTensor(yolo_features).unsqueeze(0).to(device)
        ui_tensor   = torch.FloatTensor(ui_features).unsqueeze(0).to(device)

        with torch.no_grad():
            predicted_class, cumulative_probs = transformer_model.predict_class(
                yolo_tensor, ui_tensor
            )

        label_map     = {0: 'Bad', 1: 'Medium', 2: 'Good'}
        quality_label = label_map[predicted_class.item()]
        probs         = cumulative_probs.squeeze().cpu().numpy()

        p_bad    = float(max(0, 1 - probs[0]))
        p_medium = float(max(0, probs[0] - probs[1]))
        p_good   = float(max(0, probs[1]))
        total    = p_bad + p_medium + p_good
        if total > 0:
            p_bad /= total; p_medium /= total; p_good /= total

        predicted_rating = float(np.clip(
            1.5 * p_bad + 3.0 * p_medium + 4.5 * p_good, 1.0, 5.0
        ))
        confidence  = max(p_bad, p_medium, p_good)
        n_elements  = int(yolo_features[10])

        element_breakdown = {
            "button":  int(yolo_features[0]), "text":    int(yolo_features[1]),
            "input":   int(yolo_features[2]), "image":   int(yolo_features[3]),
            "icon":    int(yolo_features[4]), "list":    int(yolo_features[5]),
            "toolbar": int(yolo_features[6]),
        }

        feedback = []
        if quality_label == 'Bad':
            feedback.append("UI needs significant improvement")
            if yolo_features[0] < 2:    feedback.append("Add more interactive buttons")
            if ui_features[4]   < 0.3:  feedback.append("Increase whitespace for better readability")
            if yolo_features[7] > 0.7:  feedback.append("Simplify layout structure")
        elif quality_label == 'Medium':
            feedback.append("UI is acceptable but can be improved")
            if ui_features[3]    < 0.6: feedback.append("Improve color consistency")
            if yolo_features[11] > 0.7: feedback.append("Reduce element density")
            if yolo_features[8]  < 0.5: feedback.append("Improve spacing consistency")
        else:
            feedback.append("Excellent UI design!")
            feedback.append("Well-balanced layout and spacing")
            if n_elements > 15: feedback.append("Consider slightly reducing element count")

        return {
            "score":             predicted_rating,
            "quality_label":     quality_label,
            "confidence":        confidence,
            "n_elements":        n_elements,
            "p_bad":             p_bad,
            "p_medium":          p_medium,
            "p_good":            p_good,
            "feedback":          feedback,
            "element_breakdown": element_breakdown,
            "yolo_features":     yolo_features,    #  kept for XAI
            "ui_features":       ui_features,       #  kept for XAI
            "yolo_tensor":       yolo_tensor,       #  kept for Grad-CAM
            "ui_tensor":         ui_tensor,         #  kept for Grad-CAM
            "predicted_class":   predicted_class.item(),  #  kept for Grad-CAM
            "yolo_results":      results,           #  kept for annotated image
        }

    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


# ============================================================================
#  XAI RUNNER - called once per image after prediction
# ============================================================================


def run_xai_for_image(
    result: dict,
    metadata: dict,
    s3_key: str,
    idx: int,
) -> dict:
    """
    Run Grad-CAM + SHAP for one image.
    Returns { gradcam_url, shap_url, shap_top_factors }
    """
    gradcam_url = None
    shap_url = None
    shap_top_factors = []

    # ── Grad-CAM ──────────────────────────────────────────────────────────────
    try:
        # Need original PIL image for overlay - re-download from S3
        s3_response = s3_client.get_object(Bucket=S3_BUCKET, Key=s3_key)
        original_img = Image.open(io.BytesIO(s3_response['Body'].read())).convert("RGB")

        # CORRECT - add idx parameter
        gradcam_url = save_gradcam_to_s3(
            transformer_model=transformer_model,
            yolo_tensor=result["yolo_tensor"],
            ui_tensor=result["ui_tensor"],
            original_img=original_img,
            predicted_class=result["predicted_class"],
            device=device,
            s3_client=s3_client,
            s3_bucket=S3_BUCKET,
            original_key=s3_key,
            idx=idx,  # ← ADD THIS LINE
            presign_expiry=ANNOTATED_PRESIGN_EXPIRY,
        )
    except Exception as e:
        print(f"   ⚠️ Grad-CAM skipped: {e}")

    # ── SHAP (DISABLED - needs shap module) ────────────────────────────────────
    try:
        shap_url, shap_top_factors = save_shap_to_s3(
            transformer_model=transformer_model,
            yolo_features=result["yolo_features"],
            ui_features=result["ui_features"],
            metadata=metadata,
            predicted_rating=result["score"],
            quality_label=result["quality_label"],
            device=device,
            s3_client=s3_client,
            s3_bucket=S3_BUCKET,
            original_key=s3_key,
            idx=idx,
            presign_expiry=ANNOTATED_PRESIGN_EXPIRY,
        )
    except Exception as e:
        print(f"   ⚠️ SHAP skipped: {e}")

    return {
        "gradcam_url": gradcam_url,
        "shap_url": shap_url,
        "shap_top_factors": shap_top_factors,
    }
# ============================================================================
# RESPONSE BUILDER
# ============================================================================

def build_response(
    all_results: list,
    annotated_urls: list,
    xai_results: list | None = None,     #  NEW param
):
    overall_rating     = float(np.mean([r["score"]      for r in all_results]))
    overall_confidence = float(np.mean([r["confidence"] for r in all_results]))

    seen, deduped_feedback = set(), []
    for r in all_results:
        for item in r["feedback"]:
            if item not in seen:
                seen.add(item)
                deduped_feedback.append(item)

    if overall_rating >= 4.0:   overall_label = "Good"
    elif overall_rating >= 2.5: overall_label = "Medium"
    else:                       overall_label = "Bad"

    # ── XAI arrays ────────────────────────────────────────────────────────────
    xai = xai_results or [{}] * len(all_results)
    gradcam_urls      = [x.get("gradcam_url")      for x in xai]
    shap_urls         = [x.get("shap_url")          for x in xai]
    shap_top_factors  = [x.get("shap_top_factors", []) for x in xai]

    return jsonify({
        "predictedRating":       overall_rating,
        "quality_label":         overall_label,
        "confidence":            overall_confidence,
        "quality_probabilities": {
            "Bad":    float(np.mean([r["p_bad"]    for r in all_results])),
            "Medium": float(np.mean([r["p_medium"] for r in all_results])),
            "Good":   float(np.mean([r["p_good"]   for r in all_results])),
        },
        "n_elements": int(np.mean([r["n_elements"] for r in all_results])),
        "feedback":   deduped_feedback,
        # ── per-image arrays ──────────────────────────────────────────────────
        "image_scores":             [r["score"]             for r in all_results],
        "image_labels":             [r["quality_label"]     for r in all_results],
        "image_confidences":        [r["confidence"]        for r in all_results],
        "image_n_elements":         [r["n_elements"]        for r in all_results],
        "image_element_breakdowns": [r["element_breakdown"] for r in all_results],
        "annotated_image_urls":     annotated_urls,
        # ── XAI arrays ────────────────────────────────────────────────────────
        "gradcam_urls":             gradcam_urls,        #  NEW
        "shap_urls":                shap_urls,           #  NEW
        "shap_top_factors":         shap_top_factors,    #  NEW
    })


# ── Keys to strip before storing result (not JSON serializable) ───────────────
_INTERNAL_KEYS = {"yolo_results", "yolo_tensor", "ui_tensor",
                  "yolo_features", "ui_features", "predicted_class"}


# ============================================================================
# ENDPOINT 1: /predict  (multipart file upload)
# ============================================================================

@app.route('/predict', methods=['POST'])
def predict():
    try:
        files = request.files.getlist('images')
        if not files:
            return jsonify({'error': 'No images provided'}), 400

        print(f"📥 File upload: {len(files)} image(s)")
        all_results, annotated_urls, xai_results = [], [], []

        #  metadata from form field (optional for /predict endpoint)
        metadata = {}
        if request.form.get("metadata"):
            import json
            try:
                metadata = json.loads(request.form.get("metadata"))
            except Exception:
                pass

        for idx, file in enumerate(files):
            print(f"   [Image {idx+1}/{len(files)}] {file.filename}")
            img_bytes = file.read()
            img       = Image.open(io.BytesIO(img_bytes)).convert('RGB')
            img_array = np.array(img)

            result = run_prediction_on_image(img, img_array, *img.size, idx)

            original_key = f"uploads/{file.filename or f'image_{idx}.jpg'}"
            url = save_annotated_image_to_s3(result["yolo_results"], original_key, idx)
            annotated_urls.append(url)

            # ── XAI ───────────────────────────────────────────────────────────
            xai_out = run_xai_for_image(result, metadata, original_key, idx)
            xai_results.append(xai_out)

            # Strip internal tensors/arrays before storing
            for k in _INTERNAL_KEYS:
                result.pop(k, None)
            all_results.append(result)

        print(f"✅ File predict done: {np.mean([r['score'] for r in all_results]):.2f}")
        return build_response(all_results, annotated_urls, xai_results)

    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({'error': str(e)}), 500


# ============================================================================
# ENDPOINT 2: /predict-s3  (S3 keys + metadata)
# ============================================================================

@app.route('/predict-s3', methods=['POST'])
def predict_s3():
    try:
        data     = request.get_json()
        s3_keys  = data.get('s3_keys', [])
        metadata = data.get('metadata', {})      #  receive metadata from frontend

        if not s3_keys:
            return jsonify({'error': 'No s3_keys provided'}), 400

        print(f"📥 S3 predict: {len(s3_keys)} image(s)")
        if metadata:
            print(f"   Metadata: category={metadata.get('category')} "
                  f"type={metadata.get('type')} "
                  f"rating={metadata.get('contentRating')}")

        all_results, annotated_urls, xai_results = [], [], []

        for idx, s3_key in enumerate(s3_keys):
            print(f"   [Image {idx+1}/{len(s3_keys)}] {s3_key}")

            s3_response = s3_client.get_object(Bucket=S3_BUCKET, Key=s3_key)
            img_bytes   = s3_response['Body'].read()
            img         = Image.open(io.BytesIO(img_bytes)).convert('RGB')
            img_array   = np.array(img)

            result = run_prediction_on_image(img, img_array, *img.size, idx)

            url = save_annotated_image_to_s3(result["yolo_results"], s3_key, idx)
            annotated_urls.append(url)

            # ── XAI ───────────────────────────────────────────────────────────
            xai_out = run_xai_for_image(result, metadata, s3_key, idx)
            xai_results.append(xai_out)

            result['s3_key'] = s3_key
            for k in _INTERNAL_KEYS:
                result.pop(k, None)
            all_results.append(result)

        print(f"✅ S3 predict done: {np.mean([r['score'] for r in all_results]):.2f}")
        return build_response(all_results, annotated_urls, xai_results)

    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({'error': str(e)}), 500


# ============================================================================
# HEALTH CHECK
# ============================================================================

@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        'status':  'healthy',
        'device':  str(device),
        'xai':     'gradcam + shap enabled',
        'presign_expiry_seconds': ANNOTATED_PRESIGN_EXPIRY,
    })

# ============================================================================
# RUN
# ============================================================================

if __name__ == '__main__':
    print("\n" + "=" * 80)
    print("🚀 ML SERVICE READY - XAI ENABLED")
    print("=" * 80)
    print(f"Device:    {device}")
    print(f"S3 Bucket: {S3_BUCKET}")
    print(f"XAI:       Grad-CAM + SHAP")
    print(f"Endpoints: /predict  /predict-s3  /health")
    print(f"Listening: http://localhost:5000")
    print("=" * 80 + "\n")
    app.run(host='0.0.0.0', port=5000, debug=True)
