# frontend

React + Vite + TypeScript. `/api` 요청은 개발 서버가 FastAPI(8000)로 넘겨준다.

```powershell
npm install
npm run dev     # http://localhost:5173
```

백엔드(`uvicorn app.main:app --reload`)가 먼저 켜져 있어야 한다.
