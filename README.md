# SKSoftware — Company Management, Attendance, Work Monitoring & Examination System

## Architecture Overview

```
f:\sksoftware\
├── database/
│   ├── schema.mysql.sql          # Full MySQL / TiDB Cloud DDL (26 normalized tables)
│   └── README.md                 # Database setup & migration guide
├── backend/
│   ├── src/
│   │   ├── config/               # Environment, DB (Knex: SQLite local / MySQL & TiDB prod), uploads
│   │   ├── db/
│   │   │   ├── migrations/       # Knex migrations creating all 26 tables
│   │   │   └── seeds/            # Initial Admin, Departments, Office Location, Settings, Sample Data
│   │   ├── middleware/           # JWT auth, RBAC, individual employee permission checks, rate limit, audit
│   │   ├── routes/               # REST API routes (auth, admin, employees, attendance, monitoring, questions, tests, notifications, reports, settings)
│   │   ├── services/             # Server-time attendance engine, Haversine GPS geofencing & spoofing checks, exam timer & grading, Excel/PDF exports
│   │   └── server.ts             # Express app + static uploads + error handler
│   ├── .env.example
│   └── package.json
└── frontend/
    ├── src/
    │   ├── api/                  # Axios client with JWT interceptor
    │   ├── context/              # AuthContext (Admin & Employee separate flows)
    │   ├── components/           # Reusable UI components (Sidebar, Topbar, StatCard, Modal, Badge, DataTable)
    │   ├── pages/
    │   │   ├── auth/             # AdminLogin, EmployeeLogin
    │   │   ├── admin/            # Overview, Employees, Attendance, WorkMonitoring, QuestionBank, Tests, TestGrading, Reports, Settings
    │   │   └── employee/         # Overview, Attendance, Tasks, WorkMonitoring, Tests, TakeExam, Profile
    │   ├── App.tsx
    │   └── main.tsx
    ├── .env.example
    └── package.json
```

## Quick Start

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm run migrate
npm run seed
npm run dev
```
By default, `DB_CLIENT=sqlite` uses a local SQLite database (`backend/data/sksoftware.db`) with all 26 tables, foreign keys, and indexes.
To use **MySQL** or **TiDB Cloud**, set `DB_CLIENT=mysql` and configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `DB_SSL=true` in `backend/.env`.

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### Default Credentials (after `npm run seed`)
- **Admin Login** (`/admin/login`): `admin@sksoftware.com` / `Admin@123`
- **Employee Login** (`/employee/login`): `emp001@sksoftware.com` / `Employee@123` (through `emp010@sksoftware.com`)
