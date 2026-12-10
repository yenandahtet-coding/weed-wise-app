# AgriScan AI (Weed Wise)

AI-powered weed detection, herbicide recommendation, dosage calculation, and 3D spraying visualization web application built for modern agriculture (with English & Myanmar bilingual support).

## Architecture & Tech Stack

### Frontend (`src/`)
- **Framework**: React 19 + TanStack Start + TanStack Router + Vite
- **Styling & UI**: Tailwind CSS v4 + Radix UI / shadcn components
- **Auth & Data**: Firebase Authentication & Cloud Firestore (100% Spark free-tier compatible with adaptive client-side JPEG compression)
- **Maps & 3D**: Leaflet (`LiveMap`) + Three.js / React Three Fiber (`simulation.tsx`)
- **Weather Advisory**: Open-Meteo real-time forecast API

### Backend (`backend/`)
- **API**: FastAPI + Uvicorn (async non-blocking inference pipeline)
- **Weed Detection**: Roboflow REST API (primary, when configured) with dedicated local YOLOv8 (`backend/ai_model/runs/weed_detection/weights/best.pt`) fallback that filters out `crop` detections
- **Species & Herbicide Analysis**: Gemini Vision REST API (`gemini-2.5-flash` with `gemini-2.0-flash` fallback) + FAO/EPA agricultural weed knowledge base
- **Security**: Firebase Bearer ID Token verification (`google.oauth2.id_token.verify_firebase_token`), per-user/IP rate limiting, strict CORS allowlist, 10 MB upload cap, and Pillow image validation

---

## Local Setup

### 1. Frontend

```bash
# Install dependencies (Bun or npm)
bun install

# Configure environment variables
cp .env.example .env
# Fill in your VITE_FIREBASE_* values and optional VITE_API_URL

# Start dev server
npm run dev
```

### 2. Backend

```bash
cd backend
python -m venv venv
# Windows:
.\venv\Scripts\activate
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Fill in GEMINI_API_KEY, ROBOFLOW_API_KEY, FIREBASE_PROJECT_ID, ALLOWED_ORIGINS

uvicorn main:app --reload --port 8000
```

---

## Environment Variables

### Frontend (`.env`)
| Variable | Description |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase Project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase Messaging Sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase App ID |
| `VITE_API_URL` | Optional backend API base URL (defaults to Vite `/api` proxy in dev) |

### Backend (`backend/.env`)
| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Google AI Studio / Gemini API key |
| `GEMINI_MODEL` | Primary Gemini model (default: `gemini-2.5-flash`) |
| `ROBOFLOW_API_KEY` | Roboflow API key (optional; uses local YOLO `best.pt` if unset) |
| `FIREBASE_PROJECT_ID` | Firebase Project ID used to verify Bearer ID tokens on `/api/detect` |
| `REQUIRE_AUTH` | Defaults to `true` when `FIREBASE_PROJECT_ID` is set |
| `ALLOWED_ORIGINS` | Comma-separated allowed CORS origins (never use `*`) |
| `MAX_UPLOAD_MB` | Maximum upload size in MB (default: `10`) |
| `RATE_LIMIT_PER_MINUTE` | Per-user / per-IP request limit per minute (default: `20`) |

---

## Firebase Security Rules

Firestore rules are version-controlled in `firestore.rules` (`firebase.json`). Deploy them with the Firebase CLI (or paste into Firebase Console → Firestore Database → Rules):

```bash
firebase deploy --only firestore:rules
```

---

## Scripts & Testing

### Frontend
```bash
npm run dev       # Start local Vite dev server
npm run build     # Build TanStack Start + Nitro production output (.output/)
npm run lint      # Run ESLint across src/
npm run format    # Format codebase with Prettier
npm test          # Run frontend unit tests (Node built-in test runner)
```

### Backend
```bash
cd backend
python -m unittest discover -s tests -v
```

---

## API Endpoint

- `GET /health` — Health check
- `POST /api/detect?lang=en|my&skip_llm=false`
  - **Headers**: `Authorization: Bearer <Firebase ID Token>` (required when `FIREBASE_PROJECT_ID` is configured)
  - **Body**: `multipart/form-data` with `file` (JPG, PNG, WEBP up to 10 MB)
  - **Notes**: Pass `skip_llm=true` for fast live-camera preview frames without calling Gemini.
