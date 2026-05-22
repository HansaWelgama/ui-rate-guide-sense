import torch
import torch.nn.functional as F
import numpy as np
import cv2
from PIL import Image
import io
import os


def generate_gradcam(
    transformer_model,
    yolo_tensor: torch.Tensor,
    ui_tensor: torch.Tensor,
    original_img: Image.Image,
    predicted_class: int,
    device: torch.device,
) -> np.ndarray:
    """
    Generate Grad-CAM heatmap - robust to model variations.
    """
    transformer_model.eval()

    # Safety checks
    if not hasattr(transformer_model, 'transformer'):
        print("⚠️ Model missing .transformer - using fallback heatmap")
        return fallback_heatmap(original_img)

    layers = transformer_model.transformer.layers
    if len(layers) == 0:
        print("⚠️ No transformer layers found - using fallback")
        return fallback_heatmap(original_img)

    # Hook storage
    activations = {}
    gradients = {}

    def forward_hook(module, input, output):
        activations["fused"] = output.detach()

    def backward_hook(module, grad_input, grad_output):
        gradients["fused"] = grad_output[0].detach()

    # Register on last layer
    handle_fwd = layers[-1].register_forward_hook(forward_hook)
    handle_bwd = layers[-1].register_full_backward_hook(backward_hook)

    try:
        # Enable gradients
        yolo_tensor = yolo_tensor.clone().requires_grad_(True).to(device)
        ui_tensor = ui_tensor.clone().requires_grad_(True).to(device)

        # Forward pass
        cumulative_logits = transformer_model(yolo_tensor, ui_tensor)

        # Target logit (clamp to valid range)
        target_idx = min(predicted_class, cumulative_logits.shape[1] - 1)
        score = cumulative_logits[0, target_idx]

        # Backward
        transformer_model.zero_grad()
        score.backward()

        # Compute CAM weights
        if "fused" in activations and "fused" in gradients:
            act = activations["fused"].cpu().numpy()[0]  # (2, d_model)
            grad = gradients["fused"].cpu().numpy()[0]

            weights = np.mean(grad, axis=-1)  # (2,)
            cam = np.zeros(act.shape[0])
            
            for i, w in enumerate(weights):
                cam[i] = w * np.mean(act[i])

            cam = np.maximum(cam, 0)
        else:
            print("⚠️ No activations captured - using fallback")
            cam = np.array([0.5, 0.5])

        # Spatial mapping: top=YOLO, bottom=UI
        img_array = np.array(original_img.convert("RGB"))
        h, w = img_array.shape[:2]
        
        heatmap = np.zeros((h, w), dtype=np.float32)
        yolo_weight = cam[0] if len(cam) > 0 else 0.5
        ui_weight = cam[1] if len(cam) > 1 else 0.5

        heatmap[:h//2, :] = yolo_weight
        heatmap[h//2:, :] = ui_weight

        # Normalize and colormap
        if heatmap.max() > 0:
            heatmap = heatmap / heatmap.max()
        heatmap = np.uint8(255 * heatmap)

        heatmap_color = cv2.applyColorMap(heatmap, cv2.COLORMAP_JET)
        heatmap_color = cv2.cvtColor(heatmap_color, cv2.COLOR_BGR2RGB)
        heatmap_resized = cv2.resize(heatmap_color, (w, h))

        # Overlay
        img_bgr = cv2.cvtColor(img_array, cv2.COLOR_RGB2BGR)
        overlaid = cv2.addWeighted(img_bgr, 0.6, 
                                 cv2.cvtColor(heatmap_resized, cv2.COLOR_RGB2BGR), 0.4, 0)

        return overlaid

    except Exception as e:
        print(f"⚠️ Grad-CAM computation failed: {e}")
        return fallback_heatmap(original_img)

    finally:
        handle_fwd.remove()
        handle_bwd.remove()


def fallback_heatmap(original_img: Image.Image) -> np.ndarray:
    """Simple fallback when hooks fail."""
    img_array = np.array(original_img.convert("RGB"))
    h, w = img_array.shape[:2]
    
    # Uniform gradient heatmap
    heatmap = np.linspace(0, 1, h).reshape(-1, 1)
    heatmap = np.tile(heatmap, (1, w))
    heatmap = np.uint8(255 * heatmap)
    
    heatmap_color = cv2.applyColorMap(heatmap, cv2.COLORMAP_JET)
    heatmap_color = cv2.cvtColor(heatmap_color, cv2.COLOR_BGR2RGB)
    heatmap_resized = cv2.resize(heatmap_color, (w, h))
    
    img_bgr = cv2.cvtColor(img_array, cv2.COLOR_RGB2BGR)
    overlaid = cv2.addWeighted(img_bgr, 0.7, 
                             cv2.cvtColor(heatmap_resized, cv2.COLOR_RGB2BGR), 0.3, 0)
    return overlaid


def save_gradcam_to_s3(
    transformer_model,
    yolo_tensor: torch.Tensor,
    ui_tensor: torch.Tensor,
    original_img: Image.Image,
    predicted_class: int,
    device: torch.device,
    s3_client,
    s3_bucket: str,
    original_key: str,
    idx: int,  # Flask passes screenshot index - we ignore it
    presign_expiry: int = 3600,
) -> str | None:
    """
    Generate + upload Grad-CAM to S3.
    """
    try:
        overlaid_bgr = generate_gradcam(
            transformer_model, yolo_tensor, ui_tensor,
            original_img, predicted_class, device
        )

        # Convert to JPEG bytes
        overlaid_rgb = cv2.cvtColor(overlaid_bgr, cv2.COLOR_BGR2RGB)
        pil_out = Image.fromarray(overlaid_rgb)
        buf = io.BytesIO()
        pil_out.save(buf, format="JPEG", quality=90)
        buf.seek(0)

        # EXACT S3 key match with backend
        base_name = os.path.splitext(os.path.basename(original_key))[0]
        gradcam_key = f"xai/gradcam/{base_name}.jpg"

        print(f"🔍 UPLOADING GRADCAM → {gradcam_key}")

        s3_client.put_object(
            Bucket=s3_bucket,
            Key=gradcam_key,
            Body=buf,
            ContentType="image/jpeg",
        )

        url = s3_client.generate_presigned_url(
            "get_object",
            Params={"Bucket": s3_bucket, "Key": gradcam_key},
            ExpiresIn=presign_expiry,
        )

        print(f"✅ Grad-CAM → {gradcam_key}")
        return url

    except Exception as e:
        print(f"⚠️ Grad-CAM S3 failed: {e}")
        import traceback
        traceback.print_exc()
        return None