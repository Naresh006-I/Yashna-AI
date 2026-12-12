# Nexus AI — Smart Logistics & Accessibility Intelligence Platform (NER)

Production full-stack platform for AI-powered logistics routing, disruption risk prediction, district accessibility intelligence, and decision support across the 8 North Eastern Region (NER) states of India.

## Quick Start

### 1. Train / Verify AI Models
```bash
python ai-engine/train_all.py
```

### 2. Run FastAPI Backend (port 8000)
```bash
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
API docs available at `http://localhost:8000/docs`.

### 3. Run React Frontend (port 3000)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 4. Run Backend Integration Tests
```bash
python backend/tests/test_api.py
```
