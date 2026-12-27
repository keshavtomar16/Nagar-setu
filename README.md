# NagarSetu
 
**One City, One Platform, Every Problem.**
 
NagarSetu is a multi-agent civic operations platform that connects citizens with nine city departments. Citizens report a problem once; the platform routes it, scores how urgent and how hard it is, and tracks it until closure with proof.
 
**Live demo:** https://nagarsetu-5862.ai.studio
 
## Features
 
- Complaint and emergency reporting with NLP-based intake
- Priority and effort scoring for every incident
- Department dashboards, command dashboard and city map
- 3D view of fleet and resource shortages
- Proof-based closure with citizen confirmation and reopen
- AI chat assistant (Gemini, optional IBM Granite)
- Email OTP and Google sign-in, role-based access
- Audit log and "Guardian" security event monitoring
 
## Tech stack
 
| Layer | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Three.js, Recharts |
| Backend | Node.js, Express, JSON file store |
| Auth | Signed tokens, scrypt password hashing, Firebase (Google sign-in) |
| AI | Google Gemini, IBM Granite (optional), Langflow (optional) |
| Extra | FastAPI + PostgreSQL backend and analytics scripts in `python_backend/` |
 
## Getting started
 
Requires Node.js 22.12 or newer.
 
```bash
git clone <your-repo-url>
cd <repo-folder>
npm install
cp .env.example .env
npm run dev
```
 
Open http://localhost:3000.
 
## Environment variables
 
| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini AI features |
| `JWT_SECRET` | Token signing (16+ characters); if unset, logins reset on restart |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | OTP and password reset emails |
| `DEV_EMAIL`, `DEV_PASSWORD` | Creates a private developer account |
| `IBM_GRANITE_*`, `LANGFLOW_*` | Optional AI integrations |
 
## Project structure
 
```
server.ts          Express API and dev server
server/            Database, auth, AI, mailer
src/               React app (pages, components, shared types)
python_backend/    FastAPI + PostgreSQL version and analytics
langflow/          Multi-agent flow definition
```
 
The optional Python backend has its own [setup guide](python_backend/README.md).
 
## Author
 
Keshav Singh Tomar
 
