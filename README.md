Markdown
# UIRateGuideSense 🚀

> **Make your UIs better—get clear, AI-powered feedback before you launch.**

## 📖 About the Project

Mobile app developers face significant financial risks when launching applications, with development costs often ranging from $40,000 to $200,000 and 67% of apps failing to generate substantial revenue. Currently, developers rely heavily on post-launch metrics (like store ratings and reviews) to assess success. However, post-launch changes cost 5-10x more than pre-launch revisions. 

**UIRateGuideSense** solves this problem. It is a bimodal machine learning framework that analyzes UI screenshots and app metadata to forecast user ratings *before* deployment. By combining computer vision with explainable AI, it transforms black-box predictions into actionable design feedback, allowing teams to optimize their apps before hitting the market.

## ✨ Key Features

* **Pre-Launch Success Prediction:** Forecasts app success ratings (Bad / Medium / Good) and continuous star ratings (1.0 to 5.0) using only pre-deployment data.
* **Visual Design Analysis:** Utilizes YOLOv8 to detect UI elements (buttons, text, inputs, etc.) and extracts a 26-dimensional feature vector measuring layout complexity, color harmony, typography readability, and spatial distribution.
* **Explainable AI (XAI) Feedback:** 
  * **SHAP (SHapley Additive exPlanations):** Generates feature importance charts to tell you exactly *which* metadata or UI features impacted your rating.
  * **Grad-CAM Heatmaps:** Visually highlights the specific regions on your uploaded UI screenshot that influenced the model's decision.
* **Secure Cloud Processing:** Leverages AWS Lambda for image validation and Amazon S3 for secure asset storage.

## 🏗️ Architecture & Tech Stack

This project is built using a modern, 5-tier microservices architecture:

1. **Presentation Tier (Frontend):** React, TypeScript, Tailwind CSS, Vite
2. **Logic Tier (Backend):** NestJS, MySQL, TypeORM
3. **Validation & Storage Tier:** AWS Lambda, Amazon S3
4. **Inference Tier (ML Service):** Python, Flask, PyTorch, Ultralytics YOLOv8, OpenCV
5. **Explainability Tier (XAI):** SHAP, Grad-CAM

### The Machine Learning Pipeline
1. **YOLO UI Detection:** Identifies and localizes 7 types of UI components.
2. **Feature Extraction:** Computes 12 layout-level features and 14 pixel-level quality features.
3. **Ordinal Cross-Modal Transformer:** Fuses visual features and metadata using cross-attention mechanisms, trained with cumulative logit loss for accurate ordinal prediction.

## 📊 Model Performance

Tested against the RICO Android UI Screenshot Dataset and Google Play Store metadata:
* **Ordinal Accuracy:** 50.99% 
* **Medium Class Recall:** 68.17% (Crucial for identifying "improvable" apps)
* **YOLOv8m Detection:** mAP@0.5 = 0.552
* **Confidence Calibration:** Expected Calibration Error (ECE) ≤ 0.08

## 🚀 Getting Started

### Prerequisites
* Node.js (v16+)
* Python (3.9 or 3.10 recommended)
* MySQL (8.0+)
* AWS Account (for S3 and Lambda setup)
