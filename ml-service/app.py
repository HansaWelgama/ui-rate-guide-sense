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
import tempfile
from pathlib import Path
from dotenv import load_dotenv 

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
        self.ui_proj = nn.Linear(ui_dim, d_model)
        self.yolo_pos = nn.Parameter(torch.randn(1, 1, d_model))
        self.ui_pos = nn.Parameter(torch.randn(1, 1, d_model))

        encoder_layer = nn.TransformerEncoderLayer(
            d_model=d_model, nhead=nhead, dim_feedforward=d_model*4,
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
        ui_embed = self.ui_proj(ui_feats).unsqueeze(1) + self.ui_pos
        sequence = torch.cat([yolo_embed, ui_embed], dim=1)
        attended = self.transformer(sequence)
        fused = attended.view(batch_size, -1)
        cumulative_logits = self.ordinal_head(fused)
        return cumulative_logits

    def predict_class(self, yolo_feats, ui_feats):
        cumulative_logits = self.forward(yolo_feats, ui_feats)
        cumulative_probs = torch.sigmoid(cumulative_logits)
        predicted_class = (cumulative_probs > 0.5).sum(dim=1)
        return predicted_class, cumulative_probs


# ============================================================================
# LOAD MODELS
# ============================================================================


print("🚀 Loading models...")

device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
print(f"📍 Using device: {device}")

yolo_model_path = "./models/best.pt"
yolo_model = YOLO(yolo_model_path)
print("✅ YOLO loaded")

transformer_path = "./models/final_production_model.pth"
transformer_model = OrdinalCrossModalTransformer(
    yolo_dim=12, ui_dim=14, d_model=128, nhead=4, num_layers=2, dropout=0.3
).to(device)

checkpoint = torch.load(transformer_path, map_location=device, weights_only=False)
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
S3_BUCKET = os.getenv("S3_BUCKET", "ui-rate-screenshots-himan")


# ============================================================================
# FEATURE EXTRACTION FUNCTIONS
# ============================================================================


def extract_yolo_features(yolo_results, img_width=1080, img_height=1920):
    boxes = yolo_results[0].boxes

    class_counts = {
        'button': 0, 'text': 0, 'input': 0, 'image': 0,
        'icon': 0, 'list': 0, 'toolbar': 0
    }
    class_names = ['button', 'text', 'input', 'image', 'icon', 'list', 'toolbar']

    bboxes = []
    areas = []

    for box in boxes:
        class_id = int(box.cls[0])
        x1, y1, x2, y2 = box.xyxy[0].tolist()

        if class_id < len(class_names):
            class_counts[class_names[class_id]] += 1

        bbox_dict = {'x1': x1, 'y1': y1, 'x2': x2, 'y2': y2}
        bboxes.append(bbox_dict)

        box_area = (x2 - x1) * (y2 - y1)
        areas.append(box_area)

    total_elements = len(boxes)
    screen_area = img_width * img_height

    layout_complexity = _calculate_layout_complexity(bboxes, img_width, img_height)
    spacing_consistency = _calculate_spacing_consistency(bboxes)
    hierarchy_score = _calculate_hierarchy_score(areas)

    return [
        float(class_counts['button']),
        float(class_counts['text']),
        float(class_counts['input']),
        float(class_counts['image']),
        float(class_counts['icon']),
        float(class_counts['list']),
        float(class_counts['toolbar']),
        float(layout_complexity),
        float(spacing_consistency),
        float(hierarchy_score),
        float(total_elements),
        float(sum(areas) / screen_area if screen_area > 0 else 0)
    ]


def _calculate_layout_complexity(bboxes, width, height):
    if len(bboxes) == 0:
        return 0.0
    grid_size = 10
    grid = np.zeros((grid_size, grid_size))

    for bbox in bboxes:
        cx = (bbox['x1'] + bbox['x2']) / 2
        cy = (bbox['y1'] + bbox['y2']) / 2
        gx = int((cx / width) * grid_size)
        gy = int((cy / height) * grid_size)
        gx = min(gx, grid_size - 1)
        gy = min(gy, grid_size - 1)
        grid[gy, gx] += 1

    occupied = (grid > 0).sum()
    complexity = occupied / (grid_size * grid_size)
    return complexity


def _calculate_spacing_consistency(bboxes):
    if len(bboxes) < 2:
        return 1.0
    sorted_boxes = sorted(bboxes, key=lambda b: b['y1'])
    gaps = []

    for i in range(len(sorted_boxes) - 1):
        gap = sorted_boxes[i+1]['y1'] - sorted_boxes[i]['y2']
        if gap > 0:
            gaps.append(gap)

    if len(gaps) == 0:
        return 1.0

    std = np.std(gaps)
    mean = np.mean(gaps)
    consistency = 1.0 / (1.0 + std / (mean + 1e-6))
    return consistency


def _calculate_hierarchy_score(areas):
    if len(areas) == 0:
        return 0.0
    if len(areas) < 2:
        return 0.5

    std = np.std(areas)
    mean = np.mean(areas)
    hierarchy = min(std / (mean + 1e-6), 1.0)
    return hierarchy


def extract_ui_features(img_array, button_count=0):
    h, w = img_array.shape[:2]
    gray = cv2.cvtColor(img_array, cv2.COLOR_RGB2GRAY)

    pixels = img_array.reshape(-1, 3)
    if len(pixels) > 10000:
        indices = np.random.choice(len(pixels), 10000, replace=False)
        pixels = pixels[indices]
    std_color = np.std(pixels.astype(float), axis=0).mean() / 255.0
    color_harmony = 1.0 - min(std_color, 1.0)

    _, thresh = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY)
    whitespace = np.sum(thresh == 255) / thresh.size

    contrast = min(gray.std() / 128.0, 1.0)

    left = gray[:, :w//2]
    right = np.flip(gray[:, w//2:], axis=1)
    min_w = min(left.shape[1], right.shape[1])
    left = left[:, :min_w]
    right = right[:, :min_w]
    diff = np.abs(left.astype(float) - right.astype(float)).mean()
    balance = 1.0 - min(diff / 255.0, 1.0)

    edges = cv2.Canny(gray, 50, 150)
    readability = min(np.sum(edges > 0) / edges.size * 2, 1.0)
    density = min(np.sum(edges > 0) / edges.size * 3, 1.0)

    ui_quality_score = 0.3*balance + 0.3*readability + 0.2*color_harmony + 0.2*whitespace
    consistency_score = (balance + readability) / 2
    button_score = min(button_count / 10.0, 1.0)

    return [
        ui_quality_score, balance, readability, color_harmony, whitespace,
        consistency_score, contrast, balance, readability, contrast,
        balance, whitespace, density, button_score
    ]


# ============================================================================
# SHARED PREDICTION LOGIC
# ============================================================================


def run_prediction_on_image(img, img_array, img_width, img_height, idx=0):
    """Run full prediction pipeline on a single PIL image. Returns result dict."""

    temp_path = f"./temp_pred_{idx}.jpg"
    img.save(temp_path)

    try:
        # YOLO
        results = yolo_model(temp_path, conf=0.25, verbose=False)
        yolo_features = extract_yolo_features(results, img_width, img_height)
        button_count = int(yolo_features[0])
        ui_features = extract_ui_features(img_array, button_count=button_count)

        # Transformer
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

        total = p_bad + p_medium + p_good
        if total > 0:
            p_bad /= total
            p_medium /= total
            p_good /= total

        predicted_rating = float(np.clip(
            1.5 * p_bad + 3.0 * p_medium + 4.5 * p_good, 1.0, 5.0
        ))

        n_elements = int(yolo_features[10])
        confidence = max(p_bad, p_medium, p_good)

        feedback = []
        if quality_label == 'Bad':
            feedback.append("UI needs significant improvement")
            if yolo_features[0] < 2:
                feedback.append("Add more interactive buttons")
            if ui_features[4] < 0.3:
                feedback.append("Increase whitespace for better readability")
        elif quality_label == 'Medium':
            feedback.append("UI is acceptable but can be improved")
            if ui_features[3] < 0.6:
                feedback.append("Improve color consistency")
        else:
            feedback.append("Excellent UI design!")

        return {
            "score":         predicted_rating,
            "quality_label": quality_label,
            "confidence":    confidence,
            "n_elements":    n_elements,
            "p_bad":         p_bad,
            "p_medium":      p_medium,
            "p_good":        p_good,
            "feedback":      feedback,
        }

    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


def build_response(all_results):
    """Build standard JSON response from list of result dicts."""
    overall_rating     = float(np.mean([r["score"] for r in all_results]))
    overall_confidence = float(np.mean([r["confidence"] for r in all_results]))

    combined_feedback = []
    for r in all_results:
        combined_feedback.extend(r["feedback"])

    return jsonify({
        'predictedRating':       overall_rating,
        'quality_label':         all_results[0]["quality_label"],
        'confidence':            overall_confidence,
        'quality_probabilities': {
            'Bad':    float(np.mean([r["p_bad"]    for r in all_results])),
            'Medium': float(np.mean([r["p_medium"] for r in all_results])),
            'Good':   float(np.mean([r["p_good"]   for r in all_results])),
        },
        'n_elements':        int(np.mean([r["n_elements"] for r in all_results])),
        'feedback':          combined_feedback,
        'image_scores':      [r["score"]         for r in all_results],
        'image_labels':      [r["quality_label"] for r in all_results],
        'image_confidences': [r["confidence"]    for r in all_results],
        'image_n_elements':  [r["n_elements"]    for r in all_results],
    })


# ============================================================================
# ENDPOINT 1: /predict  (original — accepts multipart file uploads)
# ============================================================================


@app.route('/predict', methods=['POST'])
def predict():
    try:
        print("📥 Received file upload prediction request")
        files = request.files.getlist('images')
        if not files:
            return jsonify({'error': 'No images provided'}), 400

        print(f"   Processing {len(files)} images...")
        all_results = []

        for idx, file in enumerate(files):
            print(f"   [Image {idx+1}/{len(files)}] Processing...")
            img_bytes  = file.read()
            img        = Image.open(io.BytesIO(img_bytes)).convert('RGB')
            img_array  = np.array(img)
            img_width, img_height = img.size

            result = run_prediction_on_image(img, img_array, img_width, img_height, idx)
            all_results.append(result)

        print(f"✅ File prediction complete: {np.mean([r['score'] for r in all_results]):.2f}")
        return build_response(all_results)

    except Exception as e:
        print(f"❌ Error: {str(e)}")
        import traceback; traceback.print_exc()
        return jsonify({'error': str(e)}), 500


# ============================================================================
# ENDPOINT 2: /predict-s3  (NEW — accepts S3 keys, downloads then predicts)
# ============================================================================


@app.route('/predict-s3', methods=['POST'])
def predict_s3():
    try:
        data     = request.get_json()
        s3_keys  = data.get('s3_keys', [])

        if not s3_keys:
            return jsonify({'error': 'No s3_keys provided'}), 400

        print(f"📥 S3 prediction request for {len(s3_keys)} image(s)")
        all_results = []

        for idx, s3_key in enumerate(s3_keys):
            print(f"   [Image {idx+1}/{len(s3_keys)}] Downloading: {s3_key}")

            # Download from S3
            response   = s3_client.get_object(Bucket=S3_BUCKET, Key=s3_key)
            img_bytes  = response['Body'].read()
            img        = Image.open(io.BytesIO(img_bytes)).convert('RGB')
            img_array  = np.array(img)
            img_width, img_height = img.size

            print(f"      Downloaded {img_width}×{img_height}")

            result = run_prediction_on_image(img, img_array, img_width, img_height, idx)
            result['s3_key'] = s3_key
            all_results.append(result)

        print(f"✅ S3 prediction complete: {np.mean([r['score'] for r in all_results]):.2f}")
        return build_response(all_results)

    except Exception as e:
        print(f"❌ S3 predict error: {str(e)}")
        import traceback; traceback.print_exc()
        return jsonify({'error': str(e)}), 500


# ============================================================================
# HEALTH CHECK
# ============================================================================


@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'healthy', 'device': str(device)})


# ============================================================================
# RUN
# ============================================================================


if __name__ == '__main__':
    print("\n" + "="*80)
    print("🚀 ML SERVICE READY")
    print("="*80)
    print(f"Device:   {device}")
    print(f"S3 Bucket: {S3_BUCKET}")
    print(f"Endpoints: /predict  /predict-s3  /health")
    print(f"Listening: http://localhost:5000")
    print("="*80 + "\n")
    app.run(host='0.0.0.0', port=5000, debug=True)
