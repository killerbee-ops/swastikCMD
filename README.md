# SWASTIK CMD

Web app prototype connecting Indian ex-Agniveers (4-year and 6-year tenure across Army, Navy, and Air Force) with registered hiring companies through consent-based document verification.

## Portals
- `#/` — Portal gateway (Agniveer Portal, Employer Console, Admin Approvals)
- `#/agniveer/login` — Agniveer login & 4-step registration (`#/agniveer/register`)
- `#/company/login` — Employer login & 3-step registration (`#/company/register`)
- `#/admin/approvals` — Verification and reported-post approval queue

## Run locally
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```

All sample data and consent states are stored locally in browser `localStorage` (`swastik_cmd_agniveer_v2`). No real IDs leave the browser.
