@echo off
echo Starting InsightLens...
if exist "nlp-service\.venv\Scripts\uvicorn.exe" (
  start "InsightLens FastAPI NLP" cmd /k "cd nlp-service && .venv\Scripts\activate.bat && uvicorn main:app --host 0.0.0.0 --port 8000"
)
start "InsightLens Web + API" cmd /k "npm run dev"
timeout /t 3 > nul
start http://localhost:3000
