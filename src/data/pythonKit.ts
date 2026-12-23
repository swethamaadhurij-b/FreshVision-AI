export interface ProjectFileItem {
  path: string;
  language: string;
  description: string;
  content: string;
}

export const PYTHON_PROJECT_FILES: ProjectFileItem[] = [
  {
    path: 'requirements.txt',
    language: 'text',
    description: 'Python dependencies for Flask, TensorFlow/Keras, OpenCV, SQLite reports, and Pandas.',
    content: `flask==3.1.0
tensorflow==2.18.0
opencv-python==4.10.0.84
numpy==2.0.2
pillow==11.0.0
scikit-learn==1.5.2
matplotlib==3.9.2
pandas==2.2.3
reportlab==4.2.5
werkzeug==3.1.3
`,
  },
  {
    path: 'utils/db.py',
    language: 'python',
    description: 'SQLite database initialization, user management, and parameterized inspection queries.',
    content: `import os
import sqlite3
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "database.db")


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    conn = get_connection()
    with conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS inspections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                image_name TEXT NOT NULL,
                image_path TEXT NOT NULL,
                heatmap_path TEXT,
                produce_type TEXT NOT NULL,
                freshness_status TEXT NOT NULL,
                confidence REAL NOT NULL,
                low_confidence INTEGER DEFAULT 0,
                recommendation TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
    conn.close()


def create_user(name: str, email: str, password: str):
    conn = get_connection()
    try:
        with conn:
            conn.execute(
                "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (name.strip(), email.strip().lower(), generate_password_hash(password), datetime.utcnow().isoformat())
            )
        return True, None
    except sqlite3.IntegrityError:
        return False, "An account with this email already exists."
    finally:
        conn.close()


def verify_user(email: str, password: str):
    conn = get_connection()
    user = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
    conn.close()
    if user and check_password_hash(user["password_hash"], password):
        return dict(user)
    return None


def save_inspection(user_id, image_name, image_path, heatmap_path, produce_type, freshness_status, confidence, low_confidence, recommendation):
    conn = get_connection()
    with conn:
        conn.execute("""
            INSERT INTO inspections (
                user_id, image_name, image_path, heatmap_path,
                produce_type, freshness_status, confidence,
                low_confidence, recommendation, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            user_id, image_name, image_path, heatmap_path,
            produce_type, freshness_status, float(confidence),
            int(bool(low_confidence)), recommendation, datetime.utcnow().isoformat()
        ))
    conn.close()


def fetch_inspections(user_id: int, search: str = "", status: str = ""):
    conn = get_connection()
    query = "SELECT * FROM inspections WHERE user_id = ?"
    params = [user_id]
    if status in ("Fresh", "Rotten", "Unknown"):
        query += " AND freshness_status = ?"
        params.append(status)
    if search.strip():
        like = f"%{search.strip().lower()}%"
        query += " AND (LOWER(produce_type) LIKE ? OR LOWER(image_name) LIKE ?)"
        params.extend([like, like])
    query += " ORDER BY created_at DESC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [dict(r) for r in rows]
`,
  },
  {
    path: 'train_model.py',
    language: 'python',
    description: 'EfficientNet-B0 transfer learning training, fine-tuning, evaluation metrics, and confusion matrix pipeline.',
    content: `"""
FreshVision AI - EfficientNet-B0 Transfer Learning Pipeline

Expected dataset folder structure:
dataset/
  train/
    freshapples/
    freshbanana/
    freshoranges/
    rottenapples/
    rottenbanana/
    rottenoranges/
  val/    (optional; created via validation_split if absent)
  test/
    freshapples/
    ...

Recommended public dataset:
Kaggle - "Fruits fresh and rotten for classification" (sriramr/fruits-fresh-and-rotten-for-classification)
"""

import json
import os
import numpy as np
import matplotlib.pyplot as plt
import tensorflow as tf
from tensorflow.keras import layers, models
from tensorflow.keras.applications import EfficientNetB0
from tensorflow.keras.applications.efficientnet import preprocess_input
from tensorflow.keras.callbacks import EarlyStopping, ModelCheckpoint, ReduceLROnPlateau
from sklearn.metrics import classification_report, confusion_matrix, ConfusionMatrixDisplay

IMG_SIZE = (224, 224)
BATCH_SIZE = 32
INITIAL_EPOCHS = 10
FINE_TUNE_EPOCHS = 8
DATA_DIR = "dataset"
MODEL_DIR = "models"
os.makedirs(MODEL_DIR, exist_ok=True)


def load_datasets():
    train_path = os.path.join(DATA_DIR, "train")
    test_path = os.path.join(DATA_DIR, "test")
    val_path = os.path.join(DATA_DIR, "val")

    if not os.path.isdir(train_path):
        raise FileNotFoundError(
            f"Training folder '{train_path}' not found. Download the dataset and organize class folders first."
        )

    if os.path.isdir(val_path):
        train_ds = tf.keras.utils.image_dataset_from_directory(
            train_path, image_size=IMG_SIZE, batch_size=BATCH_SIZE, label_mode="categorical", shuffle=True
        )
        val_ds = tf.keras.utils.image_dataset_from_directory(
            val_path, image_size=IMG_SIZE, batch_size=BATCH_SIZE, label_mode="categorical", shuffle=False
        )
    else:
        train_ds = tf.keras.utils.image_dataset_from_directory(
            train_path, image_size=IMG_SIZE, batch_size=BATCH_SIZE,
            label_mode="categorical", validation_split=0.2, subset="training", seed=42
        )
        val_ds = tf.keras.utils.image_dataset_from_directory(
            train_path, image_size=IMG_SIZE, batch_size=BATCH_SIZE,
            label_mode="categorical", validation_split=0.2, subset="validation", seed=42
        )

    class_names = train_ds.class_names
    with open(os.path.join(MODEL_DIR, "class_indices.json"), "w") as f:
        json.dump(class_names, f, indent=2)

    test_ds = None
    if os.path.isdir(test_path):
        test_ds = tf.keras.utils.image_dataset_from_directory(
            test_path, image_size=IMG_SIZE, batch_size=BATCH_SIZE,
            label_mode="categorical", shuffle=False
        )

    autotune = tf.data.AUTOTUNE
    return (
        train_ds.prefetch(autotune),
        val_ds.prefetch(autotune),
        test_ds.prefetch(autotune) if test_ds else None,
        class_names,
    )


def build_model(num_classes: int):
    data_augmentation = models.Sequential([
        layers.RandomFlip("horizontal"),
        layers.RandomRotation(0.12),
        layers.RandomZoom(0.12),
        layers.RandomContrast(0.15),
    ], name="augmentation")

    base_model = EfficientNetB0(include_top=False, weights="imagenet", input_shape=(*IMG_SIZE, 3))
    base_model.trainable = False

    inputs = layers.Input(shape=(*IMG_SIZE, 3))
    x = data_augmentation(inputs)
    x = preprocess_input(x)
    x = base_model(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.3)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)

    model = models.Model(inputs, outputs, name="FreshVision_EfficientNetB0")
    return model, base_model


def evaluate_model(model, test_ds, class_names):
    y_true, y_pred = [], []
    for images, labels in test_ds:
        preds = model.predict(images, verbose=0)
        y_true.extend(np.argmax(labels.numpy(), axis=1))
        y_pred.extend(np.argmax(preds, axis=1))

    report = classification_report(y_true, y_pred, target_names=class_names, digits=4)
    print("\\nClassification Report:\\n", report)

    with open(os.path.join(MODEL_DIR, "evaluation_report.txt"), "w") as f:
        f.write(report)

    cm = confusion_matrix(y_true, y_pred)
    fig, ax = plt.subplots(figsize=(8, 6))
    disp = ConfusionMatrixDisplay(confusion_matrix=cm, display_labels=class_names)
    disp.plot(ax=ax, cmap="Greens", xticks_rotation=45)
    plt.title("FreshVision AI — Confusion Matrix")
    plt.tight_layout()
    plt.savefig(os.path.join(MODEL_DIR, "confusion_matrix.png"), dpi=150)
    plt.close()


def main():
    train_ds, val_ds, test_ds, class_names = load_datasets()
    print("Detected classes:", class_names)

    model, base_model = build_model(len(class_names))
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="categorical_crossentropy",
        metrics=["accuracy"],
    )

    callbacks = [
        ModelCheckpoint(os.path.join(MODEL_DIR, "freshvision_efficientnetb0.keras"), save_best_only=True, monitor="val_accuracy"),
        EarlyStopping(patience=4, restore_best_weights=True, monitor="val_loss"),
        ReduceLROnPlateau(factor=0.3, patience=2, monitor="val_loss"),
    ]

    print("Phase 1: Training classification head...")
    model.fit(train_ds, validation_data=val_ds, epochs=INITIAL_EPOCHS, callbacks=callbacks)

    print("Phase 2: Fine-tuning top EfficientNet-B0 layers...")
    base_model.trainable = True
    for layer in base_model.layers[:-30]:
        layer.trainable = False

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-4),
        loss="categorical_crossentropy",
        metrics=["accuracy"],
    )
    model.fit(train_ds, validation_data=val_ds, epochs=FINE_TUNE_EPOCHS, callbacks=callbacks)

    if test_ds is not None:
        evaluate_model(model, test_ds, class_names)
    else:
        print("No dataset/test directory found. Skipping held-out evaluation.")


if __name__ == "__main__":
    main()
`,
  },
  {
    path: 'gradcam.py',
    language: 'python',
    description: 'OpenCV + TensorFlow Grad-CAM heatmap generation and overlay utility.',
    content: `import cv2
import numpy as np
import tensorflow as tf


def make_gradcam_heatmap(img_array, model, last_conv_layer_name="top_conv", pred_index=None):
    # Locate the EfficientNet-B0 backbone inside the functional wrapper model
    backbone = None
    for layer in model.layers:
        if isinstance(layer, tf.keras.Model) and "efficientnet" in layer.name.lower():
            backbone = layer
            break

    if backbone is None:
        raise ValueError("Could not locate EfficientNet backbone inside model.")

    last_conv_layer = backbone.get_layer(last_conv_layer_name)
    grad_model = tf.keras.models.Model(
        inputs=model.inputs,
        outputs=[last_conv_layer.output, model.output],
    )

    with tf.GradientTape() as tape:
        conv_outputs, predictions = grad_model(img_array)
        if pred_index is None:
            pred_index = tf.argmax(predictions[0])
        class_channel = predictions[:, pred_index]

    grads = tape.gradient(class_channel, conv_outputs)
    pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
    conv_outputs = conv_outputs[0]
    heatmap = conv_outputs @ pooled_grads[..., tf.newaxis]
    heatmap = tf.squeeze(heatmap)
    heatmap = tf.maximum(heatmap, 0) / (tf.math.reduce_max(heatmap) + 1e-8)
    return heatmap.numpy()


def save_gradcam_overlay(image_path: str, output_path: str, heatmap: np.ndarray, alpha: float = 0.45):
    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"Could not read image: {image_path}")

    resized_map = cv2.resize(heatmap, (img.shape[1], img.shape[0]))
    uint8_map = np.uint8(255 * resized_map)
    colored_map = cv2.applyColorMap(uint8_map, cv2.COLORMAP_JET)

    superimposed = cv2.addWeighted(img, 1 - alpha, colored_map, alpha, 0)
    cv2.imwrite(output_path, superimposed)
    return output_path
`,
  },
  {
    path: 'predict.py',
    language: 'python',
    description: 'Model loader, freshness class parser, low-confidence warning logic, and storage advisor.',
    content: `import json
import os
import numpy as np
from PIL import Image
import tensorflow as tf
from tensorflow.keras.applications.efficientnet import preprocess_input

MODEL_PATH = os.path.join("models", "freshvision_efficientnetb0.keras")
CLASSES_PATH = os.path.join("models", "class_indices.json")
IMG_SIZE = (224, 224)
CONFIDENCE_THRESHOLD = 0.65

STORAGE_GUIDES = {
    "apple": "Refrigerate at 0–4°C in the crisper drawer with high humidity.",
    "banana": "Keep at room temperature away from direct sunlight; separate stems to slow ripening.",
    "orange": "Store in a cool, dry mesh bag or refrigerate at 4–8°C for longer shelf life.",
    "tomato": "Store fresh tomatoes stem-side down at room temperature; avoid chilling until fully ripe.",
    "potato": "Keep in a cool, dark, ventilated pantry away from onions.",
}

_model = None
_classes = None


def load_resources():
    global _model, _classes
    if not os.path.exists(MODEL_PATH) or not os.path.exists(CLASSES_PATH):
        raise FileNotFoundError(
            "Trained model or class_indices.json not found. Run 'python train_model.py' first."
        )
    if _model is None:
        _model = tf.keras.models.load_model(MODEL_PATH)
    if _classes is None:
        with open(CLASSES_PATH, "r") as f:
            _classes = json.load(f)
    return _model, _classes


def parse_label(raw_label: str):
    lower = raw_label.lower()
    if lower.startswith("fresh"):
        return "Fresh", lower.replace("fresh", "", 1).strip("_- ").title()
    if lower.startswith("rotten"):
        return "Rotten", lower.replace("rotten", "", 1).strip("_- ").title()
    return "Unknown", raw_label.title()


def predict_image(image_path: str):
    model, classes = load_resources()
    img = Image.open(image_path).convert("RGB").resize(IMG_SIZE)
    arr = np.expand_dims(preprocess_input(np.array(img, dtype=np.float32)), axis=0)

    probs = model.predict(arr, verbose=0)[0]
    top_idx = int(np.argmax(probs))
    confidence = float(probs[top_idx])
    raw_label = classes[top_idx]

    status, produce = parse_label(raw_label)
    low_conf = confidence < CONFIDENCE_THRESHOLD

    if low_conf:
        status = "Unknown"

    if status == "Rotten":
        recommendation = "Discard spoiled produce immediately and clean nearby storage surfaces."
    elif status == "Unknown":
        recommendation = "Confidence is low. Retake the photo with clear lighting and a single produce item centered."
    else:
        key = produce.lower().rstrip("s")
        recommendation = STORAGE_GUIDES.get(key, "Store in a clean, cool, dry container according to produce type.")

    return {
        "produce_type": produce,
        "freshness_status": status,
        "confidence": round(confidence * 100, 2),
        "low_confidence": low_conf,
        "recommendation": recommendation,
        "top_index": top_idx,
        "img_array": arr,
    }
`,
  },
  {
    path: 'utils/reports.py',
    language: 'python',
    description: 'Pandas CSV export and ReportLab PDF report generation utilities.',
    content: `import io
import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle


def generate_csv_bytes(records):
    df = pd.DataFrame(records)
    if df.empty:
        df = pd.DataFrame(columns=["created_at", "image_name", "produce_type", "freshness_status", "confidence"])
    else:
        cols = ["created_at", "image_name", "produce_type", "freshness_status", "confidence", "recommendation"]
        df = df[[c for c in cols if c in df.columns]]
    return df.to_csv(index=False).encode("utf-8")


def generate_pdf_bytes(records, user_name="User"):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4)
    styles = getSampleStyleSheet()
    elements = [
        Paragraph("FreshVision AI — Inspection Report", styles["Title"]),
        Paragraph(f"Account: {user_name} | Total Records: {len(records)}", styles["Normal"]),
        Spacer(1, 16),
    ]

    data = [["Date", "Produce", "Image", "Status", "Confidence"]]
    for r in records:
        data.append([
            str(r.get("created_at", ""))[:16].replace("T", " "),
            r.get("produce_type", ""),
            r.get("image_name", ""),
            r.get("freshness_status", ""),
            f"{float(r.get('confidence', 0)):.1f}%",
        ])

    table = Table(data, repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#15803D")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#DDE4DE")),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F6F8F6")]),
    ]))
    elements.append(table)
    doc.build(elements)
    buffer.seek(0)
    return buffer.read()
`,
  },
  {
    path: 'app.py',
    language: 'python',
    description: 'Complete Flask web application connecting auth, uploads, EfficientNet-B0 inference, Grad-CAM, SQLite, and PDF/CSV exports.',
    content: `import os
import secrets
from functools import wraps
from flask import Flask, render_template, request, redirect, url_for, session, flash, send_file, jsonify
from werkzeug.utils import secure_filename
import io

from utils.db import init_db, create_user, verify_user, save_inspection, fetch_inspections
from utils.reports import generate_csv_bytes, generate_pdf_bytes
from predict import predict_image, load_resources
from gradcam import make_gradcam_heatmap, save_gradcam_overlay

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg"}
UPLOAD_DIR = os.path.join("static", "uploads")
RESULT_DIR = os.path.join("static", "results")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(RESULT_DIR, exist_ok=True)

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY", secrets.token_hex(32))
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024  # 8 MB limit

init_db()


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return redirect(url_for("login"))
        return fn(*args, **kwargs)
    return wrapper


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        ok, err = create_user(
            request.form.get("name", ""),
            request.form.get("email", ""),
            request.form.get("password", ""),
        )
        if ok:
            flash("Account created! Please sign in.", "success")
            return redirect(url_for("login"))
        flash(err or "Registration failed.", "danger")
    return render_template("register.html")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        user = verify_user(request.form.get("email", ""), request.form.get("password", ""))
        if user:
            session["user_id"] = user["id"]
            session["user_name"] = user["name"]
            return redirect(url_for("dashboard"))
        flash("Invalid email or password.", "danger")
    return render_template("login.html")


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("index"))


@app.route("/dashboard")
@login_required
def dashboard():
    records = fetch_inspections(session["user_id"])
    total = len(records)
    fresh = sum(1 for r in records if r["freshness_status"] == "Fresh")
    rotten = sum(1 for r in records if r["freshness_status"] == "Rotten")
    rate = round((fresh / (fresh + rotten)) * 100, 1) if (fresh + rotten) else 0
    return render_template("dashboard.html", records=records[:10], total=total, fresh=fresh, rotten=rotten, rate=rate)


@app.route("/detect", methods=["GET", "POST"])
@login_required
def detection():
    results = []
    if request.method == "POST":
        files = request.files.getlist("images")
        for f in files:
            if not f or not f.filename or not allowed_file(f.filename):
                continue
            safe_name = f"{secrets.token_hex(4)}_{secure_filename(f.filename)}"
            save_path = os.path.join(UPLOAD_DIR, safe_name)
            f.save(save_path)
            try:
                pred = predict_image(save_path)
                model, _ = load_resources()
                heatmap = make_gradcam_heatmap(pred["img_array"], model, pred_index=pred["top_index"])
                heatmap_name = f"cam_{safe_name}"
                heatmap_path = os.path.join(RESULT_DIR, heatmap_name)
                save_gradcam_overlay(save_path, heatmap_path, heatmap)

                save_inspection(
                    session["user_id"], f.filename, f"/{save_path}", f"/{heatmap_path}",
                    pred["produce_type"], pred["freshness_status"], pred["confidence"],
                    pred["low_confidence"], pred["recommendation"]
                )
                results.append({
                    **{k: v for k, v in pred.items() if k != "img_array"},
                    "image_url": f"/{save_path}",
                    "heatmap_url": f"/{heatmap_path}",
                    "file_name": f.filename,
                })
            except Exception as exc:
                flash(str(exc), "danger")
    return render_template("detection.html", results=results)


@app.route("/history")
@login_required
def history():
    q = request.args.get("search", "")
    status = request.args.get("status", "")
    records = fetch_inspections(session["user_id"], q, status)
    return render_template("history.html", records=records, search=q, status=status)


@app.route("/analytics")
@login_required
def analytics():
    records = fetch_inspections(session["user_id"])
    return render_template("analytics.html", records=records)


@app.route("/reports")
@login_required
def reports():
    records = fetch_inspections(session["user_id"])
    return render_template("reports.html", records=records)


@app.route("/reports/export/csv")
@login_required
def export_csv():
    records = fetch_inspections(session["user_id"])
    data = generate_csv_bytes(records)
    return send_file(io.BytesIO(data), mimetype="text/csv", as_attachment=True, download_name="freshvision_report.csv")


@app.route("/reports/export/pdf")
@login_required
def export_pdf():
    records = fetch_inspections(session["user_id"])
    data = generate_pdf_bytes(records, session.get("user_name", "User"))
    return send_file(io.BytesIO(data), mimetype="application/pdf", as_attachment=True, download_name="freshvision_report.pdf")


if __name__ == "__main__":
    app.run(debug=True, port=5000)
`,
  },
  {
    path: 'README.md',
    language: 'markdown',
    description: 'Step-by-step installation, dataset preparation, model training, and VS Code execution guide.',
    content: `# FreshVision AI — Python / Flask + EfficientNet-B0 Setup Guide

## 1. Folder Structure
\`\`\`text
FreshVision-AI/
├── app.py
├── train_model.py
├── predict.py
├── gradcam.py
├── requirements.txt
├── database.db
├── models/
├── dataset/
│   ├── train/
│   └── test/
├── static/
│   ├── css/
│   ├── js/
│   ├── uploads/
│   └── results/
├── templates/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── dashboard.html
│   ├── detection.html
│   ├── history.html
│   ├── analytics.html
│   └── reports.html
└── utils/
    ├── db.py
    └── reports.py
\`\`\`

## 2. Install Dependencies (VS Code Terminal)
\`\`\`bash
python -m venv venv
# Windows:
venv\\Scripts\\activate
# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
\`\`\`

## 3. Download & Organize Dataset
Download a public labeled produce freshness dataset (e.g. Kaggle: *Fruits fresh and rotten for classification*) and extract into \`dataset/train/\` and \`dataset/test/\` with class folders such as \`freshapples\`, \`rottenapples\`, \`freshbanana\`, \`rottenbanana\`, \`freshoranges\`, \`rottenoranges\`.

## 4. Train EfficientNet-B0 (Honest Evaluation)
\`\`\`bash
python train_model.py
\`\`\`
This outputs:
- \`models/freshvision_efficientnetb0.keras\`
- \`models/class_indices.json\`
- \`models/evaluation_report.txt\` (Precision, Recall, F1-score)
- \`models/confusion_matrix.png\`

## 5. Run the Flask Web Application
\`\`\`bash
python app.py
\`\`\`
Open \`http://127.0.0.1:5000\` in your browser.
`,
  },
];
