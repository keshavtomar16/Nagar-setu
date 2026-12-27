# NagarSetu — Python Backend, IBM Granite, Langflow & Analytics Suite

Run NagarSetu's Python FastAPI backend, PostgreSQL SQLAlchemy schema, IBM Granite (`SetuGuide`), Langflow workflow, and Pandas/Plotly visualizations locally on Windows, Mac, or Linux.

## 1. Setup Environment
```bash
cd python_backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

## 2. Configure `.env`
- `DATABASE_URL`: Your PostgreSQL connection URI.
- `IBM_GRANITE_API_KEY` + `IBM_GRANITE_URL`: Your IBM watsonx / OpenAI-compatible Granite endpoint (powers `SetuGuide`).
- `LANGFLOW_API_URL` + `LANGFLOW_FLOW_ID`: Import `../langflow/nagarsetu_multi_agent_flow.json` into Langflow and paste its flow ID.

## 3. Run FastAPI Server
```bash
uvicorn main:app --reload --port 8000
```
Open interactive docs at `http://localhost:8000/docs`.

## 4. Generate Python Visualizations (Matplotlib + Plotly + CSV)
```bash
python analytics_viz.py
```
Outputs:
- `python_backend/charts/priority_vs_effort.html` (interactive Plotly chart)
- `python_backend/charts/department_priority.png` (Matplotlib PNG)
- `python_backend/charts/nagarsetu_incidents_export.csv`
