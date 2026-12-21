# HRNest — People Management, Simplified.

Full-stack, fully responsive HR Management System built with React, TypeScript, Tailwind CSS v4, Node.js, Express, Prisma ORM, and PostgreSQL.

## Technology Stack

- **Frontend (`apps/web`)**: React, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide React, Axios
- **Backend (`apps/api`)**: Node.js, Express, TypeScript, JWT Authentication, bcryptjs, Zod Validation, Helmet, CORS
- **Database**: PostgreSQL + Prisma ORM + Docker Compose

## Database Tables (`apps/api/prisma/schema.prisma`)

| Table | Purpose |
| --- | --- |
| `companies` | Organization profile, industry, work week, currency |
| `users` | Login credentials, RBAC roles (`ADMIN`, `HR_MANAGER`, `EMPLOYEE`) |
| `departments` | Departments and department head mapping |
| `employees` | Employee profiles, codes, status, compensation |
| `attendance` | Daily shift check-in/out, hours worked, attendance status |
| `leave_requests` | Time-off applications, approval workflow & reviewer tracking |
| `payroll` | Monthly salary cycles (Basic, Allowances, Deductions, Net Pay, Status) |
| `job_postings` | Open/closed recruitment roles |
| `candidates` | Applicant pipeline (`APPLIED`, `SCREENING`, `INTERVIEW`, `OFFER`, `HIRED`, `REJECTED`) |
| `audit_logs` | Security and operational activity trail |

## Local Development Setup

### Quick Start (No Docker Required)

Run a single command from the project root:

```bash
npm run dev
```

This automatically:
1. Detects PostgreSQL on `localhost:5432` (or starts the built-in local PostgreSQL server via `embedded-postgres` if Docker/PostgreSQL isn't running)
2. Pushes all 10 Prisma tables to PostgreSQL and seeds the `Acme Ltd.` demo workspace
3. Starts the Express API at `http://localhost:4000` and the React app at `http://localhost:5173`

Open **`http://localhost:5173`** in your browser.

### Using Docker PostgreSQL (Optional)

If you have Docker Desktop installed, you can start PostgreSQL via Docker Compose first:

```bash
npm run db:up
npm run db:push
npm run db:seed
npm run dev
```

### Demo Credentials (after `npm run db:seed`)

- **Admin**: `sara@acme.com` / `password123`
- **HR Manager**: `mim@acme.com` / `password123`
- **Employee**: `anika@acme.com` / `password123`

## Production Build Verification

```bash
npm run build
```

## Deployment Notes (Self-Deployed)

- **Frontend (Vercel)**: Root directory `apps/web`, set `VITE_API_URL=https://<your-render-api>/api`. SPA routing is preconfigured in `apps/web/vercel.json`.
- **Backend (Render)**: Root directory `apps/api`, build command `npm install && npm run prisma:generate && npm run build`, start command `npm start`. Configure `DATABASE_URL`, `JWT_SECRET`, and `CLIENT_URL`.
