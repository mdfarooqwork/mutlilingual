@echo off
echo Setting up InsightLens on Windows 11...
if not exist ".env" copy ".env.example" ".env"
call npm install
if exist "nlp-service\requirements.txt" (
  echo Creating Python virtual environment for optional FastAPI NLP service...
  cd nlp-service
  if not exist ".venv" python -m venv .venv
  call .venv\Scripts\activate.bat
  pip install -r requirements.txt
  cd ..
)
echo Setup complete. Run start.bat to launch InsightLens.
pause
