# Deployment Guide — Yashna Ai

## 1. Unified Production Server (Local / VM)
Build the React production bundle and start FastAPI serving both `/api/v1/*` and the compiled SPA on port `8000`:

```powershell
cd frontend
npm run build
cd ../backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Open `http://127.0.0.1:8000`.

## 2. Docker Production Deployment
```bash
docker compose up --build -d
```

## 3. Cloud Deployment (Render + Vercel)
- **Backend (Render):** Connect the repository and deploy using `render.yaml` (`yashna-ai-backend`). Set `CORS_ORIGINS` to your Vercel URL.
- **Frontend (Vercel):**
  ```bash
  cd frontend
  vercel login
  vercel --prod
  ```
  Set `VITE_API_URL=https://<your-render-backend>.onrender.com/api/v1` in Vercel Environment Variables.
