# EX-SERVICEMEN RESETTLEMENT HUB

Full-stack web application connecting Indian Ex-Servicemen (Indian Army, Navy, and Air Force) with registered hiring companies through consent-based document verification.

## Stack
- **Frontend:** React, Vite, Tailwind CSS (`src/`)
- **Backend:** Node.js, Express (`server/`), SQLite (`node:sqlite` -> `server/data/swastik.db`), Multer file uploads (`server/uploads/`)
- **Auth:** `scrypt` password hashing, signed `HttpOnly` cookie sessions (`swastik_session`), and 6-digit OTP verification

## Portals & Routes
- `#/` — Portal gateway
- `#/agniveer/login` & `#/agniveer/register` — Ex-Servicemen authentication & 4-step onboarding
- `#/agniveer/profile`, `#/agniveer/documents`, `#/agniveer/jobs`, `#/agniveer/companies` — Ex-Servicemen workspace
- `#/company/login` & `#/company/register` — Employer authentication & 3-step compliance onboarding
- `#/company/roster`, `#/company/requests`, `#/company/company` — Employer hiring console
- `#/admin/login` & `#/admin/approvals` — Verification desk for confirming/rejecting Ex-Serviceman docs, employer PSARA/compliance filings, and reported job posts

## Run locally
```bash
npm install
npm run dev
```
Runs the Express API (`http://localhost:3001`) and Vite dev server (`http://localhost:5173`, proxying `/api` to `:3001`).

## Production
```bash
npm run build
npm start
```
