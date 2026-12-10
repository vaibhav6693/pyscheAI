# PsycheAI

A responsive React and FastAPI prototype for preliminary mental-health support, mood check-ins, and reflection.

## Run locally

You need Node.js/npm and Python 3.10 or newer. Start the backend and frontend in separate terminals.

### 1. Start the FastAPI backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API health endpoint is `http://127.0.0.1:8000/api/health`; interactive API docs are at `http://127.0.0.1:8000/docs`.

### 2. Start the React frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). Set `VITE_API_URL` if the API runs at a different address.

## What works

- React single-page interface for Home, Talk it out, Mood check-in, Insights, and Privacy
- Browser-local mood and chat history, memory toggle, and delete-data control
- FastAPI health, static demo-resource, and chat endpoints
- Explainable, rules-based coping suggestions and a prototype crisis phrase check
- Crisis-support screen, breathing pause, and responsive layout

## Prototype limits

The chat service uses deterministic rules and a small illustrative resource catalogue. It is not a trained model, live RAG, clinically validated risk classifier, or emergency service. The API does not save chat data; the browser stores chat and check-ins in local storage. Do not enter real sensitive information. The project is not a therapist, diagnostic tool, or replacement for professional care. No emergency contact is notified automatically.

The India emergency number 112 is listed by the [Ministry of Home Affairs Emergency Response Support System](https://www.mha.gov.in/emergency-response-support-system-erss).

