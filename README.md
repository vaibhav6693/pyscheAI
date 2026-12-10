# PsycheAI Phase-I Prototype

A React and FastAPI prototype for preliminary conversational support, user login, long-term memory, retrieval-grounded replies, mood check-ins, and a personal dashboard.

## Run locally

Requirements: Python 3.10+ and Node.js/npm.

### Start the FastAPI backend

In PowerShell, from the project root:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is at `http://127.0.0.1:8000`; interactive API documentation is at `http://127.0.0.1:8000/docs`.

### Start the React frontend

In a second PowerShell terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. Set `VITE_API_URL` if the backend runs at a different address.

## Phase-I prototype areas

- **User login:** Create an account and sign in to the local API. Passwords are stored as PBKDF2 hashes.
- **Chatbot:** Multi-turn conversations are saved per account. Replies are deterministic template responses.
- **RAG-style retrieval:** The API ranks a small demo knowledge catalogue by keyword overlap and includes retrieved passages in the response. It does not use embeddings, FAISS, or an LLM.
- **Long-term memory:** Users can save, review, and delete memory notes. With the consent toggle enabled, the service checks saved notes and recent user messages for keyword overlap with a new message.
- **Dashboard:** Mood check-ins, recent history, trend chart, and conversation counts are shown for the signed-in account.

## Planned work, not implemented

Independent emotion detection, crisis-risk classification and escalation, explainable rules-plus-ML technique selection, vector retrieval, model integration, held-out evaluation, and a user study are not implemented in this Phase-I prototype. The chat page states that crisis detection is unavailable. PsycheAI is not a therapist, diagnostic tool, or emergency service. Do not use it with real sensitive information.

## Local data and security limits

The backend creates `backend/psycheai.db` and stores account, check-in, memory, and conversation data on the machine running the API. The database is not encrypted, and this local prototype is not production-hardened. Use a demo password. No data is sent to a hosted AI service, and no emergency contact is notified.

The India emergency number 112 is listed by the [Ministry of Home Affairs Emergency Response Support System](https://www.mha.gov.in/emergency-response-support-system-erss).

