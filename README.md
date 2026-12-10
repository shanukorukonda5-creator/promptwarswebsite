# ResQSwarm AI — Autonomous Emergency Response & Supply Chain Logistics Swarm

> **"When disaster strikes, intelligence delivers hope."**

ResQSwarm AI is a full-stack emergency operations command center and multi-agent logistics swarm designed to solve disaster supply chain fragmentation, road closures, scarce medical/water inventory, and unoptimized vehicle routing.

---

## Problem Statement Alignment

During floods, cyclones, earthquakes, and supply chain disruptions, response teams face damaged roads, rapidly shifting weather, critical shortages, and overlapping relief operations. ResQSwarm AI directly addresses every dimension:

| Disaster Challenge | ResQSwarm AI Solution |
| --- | --- |
| Delayed severity & shortage detection | **Disaster Intelligence** + **Demand Forecasting (6h/12h/24h)** agents |
| Rapidly changing weather hazards | **Weather Intelligence Agent** (live Open-Meteo telemetry + deterministic fallback) |
| Fragmented supplier & warehouse stock | **Supply Chain Intelligence Agent** across 8 essential categories, 5 depots, 10+ suppliers |
| Damaged/blocked road infrastructure | **Route Safety Agent** with simulated hazard bypasses & explicit passability labels |
| Inefficient vehicle allocation | **Fleet Coordination Agent** matching 20 vehicles by type affinity, capacity & fuel |
| Unoptimized overlapping deliveries | **Mission Planning Agent + Deterministic Optimization Engine** (Before vs. After metrics) |
| Uncontrolled autonomous dispatch risk | **Human-in-the-Loop Dispatch Gate** requiring operator approval before execution |
| Mid-delivery route/weather disruptions | **Autonomous Execution Agent** + **Dynamic Replanning** with live ETA updates |

---

## Architecture & Tech Stack

- **Frontend**: React 18, TypeScript (`strict`, `noUnusedLocals`), Vite (`React.lazy` code splitting + vendor `manualChunks`), Tailwind CSS, Framer Motion, Recharts, React Leaflet (OpenStreetMap), Socket.IO Client, jsPDF.
- **Backend**: Node.js, Express, TypeScript, Socket.IO, Mongoose ODM (MongoDB Atlas URI or automatic embedded `MongoMemoryServer` fallback), Zod validation.
- **Google Services**:
  - **Official `@google/genai` SDK** (`server/src/services/geminiService.ts`) with structured JSON `responseSchema` and `functionDeclarations` tool calling (`inspect_zone_shortage_priority`, `inspect_corridor_hazard_status`), plus zero-key deterministic fallback (**Resilience Mode**).
  - **Google Maps Corridor Inspection Links** on Live Map & Fleet Mission Control (`https://www.google.com/maps/dir/...`).
  - **Google Cloud Run** container support ([Dockerfile](./Dockerfile)), alongside Render ([render.yaml](./render.yaml)) & Vercel ([client/vercel.json](./client/vercel.json)).
- **Security & Efficiency**: `helmet` security headers, `compression` gzip responses, `express-rate-limit`, recursive NoSQL `$`/`.` key sanitization, strict Zod validation on all mutating endpoints, Mongoose indexes, `.lean()` read queries, and debounced Socket.IO state sync.
- **Accessibility (WCAG)**: Skip-to-main-content link, semantic `<nav>` / `<main>` / `role="dialog"` / `role="status"` live regions, `aria-current="page"`, `aria-label` on all form controls, keyboard focus rings, and `prefers-reduced-motion` support.

---

## Real Open Dataset (< 10 MB)

- File: `server/data/real_disaster_dataset.json` (**40.31 KB** / 0.04 MB, well under 10 MB)
- Sources: **NASA EONET v3** (50 active global natural events), **USGS M4.5+ Earthquake GeoJSON Feed** (60 events), and **OpenStreetMap Nominatim** (20 real hospitals & emergency facilities in Vijayawada, Andhra Pradesh).
- Endpoint: `GET /api/datasets/real`

---

## Quick Start & Verification

```bash
# 1. Install dependencies
npm install
npm install --prefix server
npm install --prefix client

# 2. Run development servers (Frontend :5173, Backend :5000)
npm run dev

# 3. Run all unit & integration tests (Backend + Frontend)
npm test

# 4. Run production TypeScript & Vite builds
npm run build

# 5. Run headless Chrome Playwright E2E suite (while dev servers run)
npm run test:e2e
```

---

## Deploying to Vercel

ResQSwarm AI supports **both** full-stack Vercel deployment and split Frontend + Backend deployment:

### Option 1: Full-Stack Single Deployment on Vercel (Recommended)
The root [vercel.json](./vercel.json) and serverless API handler [api/index.ts](./api/index.ts) deploy the React frontend (`client/dist`) and Express REST API (`/api/*`) together in one Vercel project.

1. Push this repository to GitHub/GitLab/Bitbucket and import it in **Vercel** (keep Root Directory as `./`).
2. Add **Environment Variables** in Vercel Project Settings:
   - `MONGODB_URI` *(required on Vercel)*: Your free MongoDB Atlas connection string (`mongodb+srv://...`). The database auto-seeds the Vijayawada emergency dataset on first request.
   - `GEMINI_API_KEY` *(optional)*: Google Gemini API key for AI-enhanced reasoning (falls back to deterministic rule-based engine if omitted).
   - `ENABLE_LIVE_WEATHER`: `true`
3. Deploy — Vercel runs `npm run vercel-build`, serves `client/dist`, routes `/api/*` to `api/index.ts`, and automatically switches the frontend to serverless HTTP polling when WebSockets are unavailable.

### Option 2: Unified Full-Stack Deployment on Render (Includes Real-Time Socket.IO)
The root [render.yaml](./render.yaml) deploys both the React frontend (`client/dist`) and Express + Socket.IO backend in one Render Web Service:
1. In **Render Dashboard → New + → Blueprint** (or **Web Service**), connect `shanukorukonda5-creator/promptwarswebsite`.
2. Build Command: `npm install --include=dev && npm run build`
3. Start Command: `npm run start --prefix server`
4. Health Check Path: `/api/health`
5. Add Environment Variables: `MONGODB_URI`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.6-flash`, `ENABLE_LIVE_WEATHER=true`, `ENABLE_LIVE_ROUTING=false`.

### Option 3: Split Deployment (Frontend on Vercel + Backend on Render / Cloud Run)
1. Deploy `server/` on Render or Google Cloud Run ([Dockerfile](./Dockerfile)).
2. Deploy `client/` on Vercel (set Root Directory to `client/`, using [client/vercel.json](./client/vercel.json)).
3. Set `VITE_API_URL` in Vercel (e.g. `https://your-resqswarm-api.onrender.com`) and `CLIENT_ORIGIN` on the backend.

