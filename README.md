# 🏛️ Bishop Heber College (Autonomous) — Club Attendance Management System

Official, production-ready web application developed exclusively for **Bishop Heber College (Autonomous), Tiruchirappalli**, designed as a seamless, natural extension of the existing **BHC Student ERP Ecosystem**.

---

## 📑 Executive Summary & System Overview

The **BHC Club Attendance Management System** standardizes and digitizes extension activity attendance tracking across **32 College Clubs**. It introduces an institutional single login workflow, strict backend authorization boundaries, manual attendance marking with locking mechanisms, a controlled attendance correction review workflow, and automated generation of the official **BHC Attendance Recommendation / OD Request Document** with all **4 Approval Signature Blocks** (Coordinator I, Coordinator II, Dean, Vice Principal).

---

## 🖥️ Comprehensive Pages & Views Analysis

### 1. 🔑 Single Common Login Portal (`/login`)
- **Visual Identity**: Dark BHC ERP styling (`bg-[#090D16]`, `#111C35` panel, `#7C3AED` purple primary accent, `#D4AF37` gold title accent).
- **Core Elements**:
  - High-Definition BHC Crest Emblem (`bhc_official_logo.png`).
  - Institutional Title: **BISHOP HEBER COLLEGE (Autonomous) &bull; Tiruchirappalli**.
  - Form Fields: Institutional Email (`@bhc.edu.in`), Password, **[Sign In to BHC ERP]** button.
  - **Forgot Password Modal**: Institutional email verification logging password reset requests for Super Admin review.
  - **Development Quick Demo Access Grid**: 1-click access buttons for instant testing during development (Super Admin, Coordinator 01/02, Club 01/02 Admins).
- **Security Logic**: Authenticates credentials, extracts JWT identity, and performs **automatic role-based routing** to the appropriate dashboard without requiring separate login pages for each club.

---

### 2. ⚡ Club Admin Dashboard (`/club/dashboard`)
*Dynamic single-component dashboard that renders data according to the authenticated user's `club_id` (Club 01 through Club 32).*

- **Header Banner**: Displays assigned club code (e.g. `CLUB-01`), club name, category, and Staff In-Charge identity.
- **Sub-Tab Navigation**:
  - 📊 **Overview**: Quick metric cards showing Total Enrolled Members, Total Event Drives, Overall Attendance Rate (%), and Upcoming Drives.
  - 📅 **Events Drive**: List of all events for this club (Title, Description, Banner, Date, Venue, Time, Status).
  - 👥 **Member Roster**: Filterable and searchable student list (S.No, Roll Number, Student Name, Department, Shift, Year, Email).
  - 📥 **Import Excel**: Batch upload student roster via `.xlsx` or `.csv`.
- **Manual Attendance Engine**:
  - Admin selects an event &rarr; Loads active member roster.
  - Controls: **[Select All Present]**, individual status toggles (**Present** / **Absent**).
  - Real-time statistics bar: Total Students, Present Count, Absent Count, Attendance Percentage.
  - Session States: **`DRAFT`** &rarr; **`SUBMITTED`** &rarr; **`LOCKED`**.
  - Actions: **[Save Draft]**, **[Submit & Lock]**, **[Print OD Form]**, **[Download PDF]**, **[Download Excel]**, **[Send Attendance PDF to Coordinators]**.

---

### 3. 🛡️ Coordinator Oversight Portal (`/coordinator/dashboard`)
*Institutional governance portal for 4 Coordinators (`coordinator01@bhc.edu.in` to `04`) providing read-only oversight across all 32 clubs.*

- **Institutional Header Card**: Displays Coordinator designation and read-only monitoring scope.
- **Comparative Bar Chart**: Visual Recharts bar graph displaying attendance rates (%) across all 32 clubs against the institutional 85% benchmark.
- **Student Cross-Search Engine**: Search any student by Roll Number across all 32 clubs to view enrollment history, attended events, and verified status.
- **32 Clubs Master Directory Table**: Real-time breakdown of all 32 clubs showing Club Code, Name, Category, Staff In-Charge, Member Count, Event Count, and Attendance Rate (%).
- **Attendance Corrections Review Panel**: Review pending correction requests submitted by Club Admins, inspect requested status changes and reasons, and issue **[Approve]** or **[Reject]** decisions.

---

### 4. 👑 Super Admin System Governance Portal (`/admin/dashboard`)
*System administration portal for top-level institutional management (`superadmin@bhc.edu.in`).*

- **System Metrics Overview**: Total Clubs (32), Total Registered Admins (32), Active Coordinators (4), Total Demo Students (480+ across 24 departments).
- **32 Clubs Master Directory**: Manage club registrations, assigned Staff In-Charge emails, member counts, and event counts.
- **User Account Creator Modal**: Create new Staff In-Charge or Coordinator accounts with full name, institutional email, default password, and role.
- **College Club Creator Modal**: Register new clubs with custom club code, category, and description.
- **Password Reset Engine**: Instantly reset passwords for any user account in the system with audit logging.

---

### 5. 📄 Official BHC Attendance Recommendation / OD Request View
*Printable & downloadable digital document matching the official BHC Deanery format.*

- **Header Section**:
  - DEANERY OF EXTENSION ACTIVITIES
  - BISHOP HEBER COLLEGE (AUTONOMOUS)
  - Nationally Reaccredited at the A++ Grade by NAAC with the CGPA of 3.69 out of 4
  - Tiruchirappalli – 620 017, Tamil Nadu, India
  - Document Title: **ATTENDANCE RECOMMENDATION / OD REQUEST**
- **Metadata Grid**: Name of the Club, Date of Event, Programme Title, Day & No. of Days, Venue, Timing.
- **Student Roster Table**:
  - Columns: **S.No**, **Roll Number**, **Name of the Student**, **Department**, **Shift**, **Attendance Status**, **Signature**.
  - *(Note: Register No column was intentionally removed per institutional directives).*
- **4 Official Approval Signature Blocks**:
  1. **COORDINATOR I** (Staff In-Charge)
  2. **COORDINATOR II** (Overall Club Coordinator)
  3. **DEAN** (Extension Activities)
  4. **VICE PRINCIPAL** (Bishop Heber College)

---

### 6. 💫 Animated BHC Splash Screen (`BHCSplashScreen.jsx`)
- Fullscreen Dark Navy background (`#0A192F`).
- Outer spinning glowing gold ring encircling the centered high-definition BHC Crest Emblem.
- College Typography: **Bishop Heber College** in white serif font with **AUTONOMOUS** in gold uppercase tracked lettering (`tracking-[0.3em]`).
- Animated expanding gold progress loading bar at the bottom.
- Triggers on initial portal access and view changes.

---

## 🚀 Detailed Features Analysis

| Feature | Technical Implementation | Purpose & Benefit |
| :--- | :--- | :--- |
| **Single Common Login** | `/login` + Flask JWT Auth | Eliminates 32 separate login portals; automatically routes user to their role scope. |
| **32 Club Architecture** | Reusable `ClubAdminDashboard.jsx` | Single component dynamically driven by `club_id` without hardcoding 32 pages. |
| **Backend Authorization Boundary** | Flask Middleware `enforce_club_access()` | Rejects cross-club data access attempts (`403 Forbidden`) even if URL parameters are manually altered. |
| **Present & Absent Rules** | Enum validation in DB & UI | Enforces strict attendance status rules (`PRESENT` / `ABSENT`), removing `On Duty` from status marking. |
| **Session States & Locking** | `DRAFT` &rarr; `SUBMITTED` &rarr; `LOCKED` | Prevents unauthorized post-submission attendance tampering. |
| **Controlled Correction Workflow** | `AttendanceCorrection` ORM Model | Allows Club Admins to request locked status changes with a required reason for Coordinator review. |
| **Dynamic OD PDF Generation** | Python ReportLab PDF Engine | Generates A4 printable/downloadable BHC OD recommendation forms with 4 signature blocks. |
| **Batch Excel Import & Preview** | OpenPyXL + Frontend Validation | Allows bulk student roster imports with duplicate roll number checks, error highlighting, and template download. |
| **Audit Activity Logging** | `ActivityLog` ORM Model | Records logins, attendance submissions, password resets, and report dispatches for security auditing. |

---

## 🛠️ Technologies & Technical Architecture

```
                                  ┌────────────────────────┐
                                  │   React 18 + Vite      │
                                  │   Tailwind CSS v4      │
                                  └───────────┬────────────┘
                                              │ HTTP / REST API (Port 8080 -> 5000)
                                              ▼
                                  ┌────────────────────────┐
                                  │  Python 3.14 + Flask   │
                                  │  JWT + SQLAlchemy ORM  │
                                  └───────────┬────────────┘
                                              │ PyMySQL Driver
                                              ▼
                                  ┌────────────────────────┐
                                  │     MySQL Database     │
                                  │  bhc_club_attendance   │
                                  └────────────────────────┘
```

### 1. Frontend Technologies
- **Core Framework**: React 18 with Vite build toolchain (running on port `8080`).
- **Styling Engine**: Tailwind CSS v4 featuring custom BHC ERP Dark Tokens:
  - `--bhc-dark-bg`: `#090D16`
  - `--bhc-dark-surface`: `#111C35`
  - `--bhc-dark-card`: `#162345`
  - `--bhc-purple`: `#7C3AED` (Active Tab & Primary Accent)
  - `--bhc-cyan`: `#06B6D4` (Secondary Metrics)
  - `--bhc-emerald`: `#10B981` (Success / Present)
  - `--bhc-amber`: `#F59E0B` (Warning / Pending)
- **Component Libraries**: `lucide-react` icons, `recharts` for comparative analytics.

### 2. Backend Technologies
- **Server Engine**: Python 3.14 with Flask REST API (running on port `5000`).
- **ORM & Migrations**: SQLAlchemy with `PyMySQL` driver.
- **Authentication**: `flask-jwt-extended` with bcrypt password hashing.
- **PDF Generation Engine**: ReportLab Flowable engine generating pixel-perfect A4 documents.
- **Spreadsheet Processing**: OpenPyXL for parsing and generating `.xlsx` student rosters.

### 3. Database Architecture (MySQL `bhc_club_attendance`)

```sql
users (id, full_name, email, password_hash, role, club_id, is_active, created_at)
clubs (id, club_code, name, category, description, logo_url, created_at)
students (id, club_id, roll_number, student_name, department, shift, year, email, phone, status, created_at)
events (id, club_id, title, description, banner_url, event_date, event_time, venue, number_of_days, status, created_at)
attendance_sessions (id, event_id, marked_by_user_id, session_date, state)
attendance_records (id, session_id, student_id, status, remarks, marked_at)
attendance_corrections (id, record_id, requested_by_user_id, reviewed_by_user_id, previous_status, requested_status, reason, review_status, requested_at, reviewed_at)
activity_logs (id, user_id, action, details, timestamp)
```

---

## 🔐 Institutional Credentials Table

| Role | Email Address | Password | Managed Scope |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `superadmin@bhc.edu.in` | `SuperAdmin@Bhc2026` | Institutional System Governance |
| **Coordinator 01** | `coordinator01@bhc.edu.in` | `Coord@Bhc2026` | Read-only Oversight (All 32 Clubs) |
| **Coordinator 02** | `coordinator02@bhc.edu.in` | `Coord@Bhc2026` | Read-only Oversight (All 32 Clubs) |
| **Coordinator 03** | `coordinator03@bhc.edu.in` | `Coord@Bhc2026` | Read-only Oversight (All 32 Clubs) |
| **Coordinator 04** | `coordinator04@bhc.edu.in` | `Coord@Bhc2026` | Read-only Oversight (All 32 Clubs) |
| **Club 01 Admin** | `club01.admin@bhc.edu.in` | `ClubAdmin@2026` | Managed Scope: **Club 01** |
| **Club 02 Admin** | `club02.admin@bhc.edu.in` | `ClubAdmin@2026` | Managed Scope: **Club 02** |
| ... *(through)* | ... | ... | ... |
---

## 🚀 Production Deployment Guide

### Deployment Architecture
- **Frontend**: [Vercel](https://vercel.com) (React 19 + Vite SPA)
- **Backend**: [Railway](https://railway.app) (Python 3.14 + Flask + Gunicorn WSGI)
- **Database**: [Railway MySQL](https://railway.app) (Managed MySQL with persistent storage)

```
[ Browser Client ]
       │  HTTPS
       ▼
[ Vercel Frontend ]
       │  HTTPS REST API
       ▼
[ Railway Flask Backend (Gunicorn) ]
       │  Private MySQL Connection
       ▼
[ Railway MySQL Database ]
```

---

### Step 1: Deploy Database on Railway
1. Create a new project on [Railway](https://railway.app).
2. Click **+ New** &rarr; **Database** &rarr; **Add MySQL**.
3. Railway will provision a managed MySQL instance and provide `DATABASE_URL` (or `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`).

---

### Step 2: Deploy Backend on Railway
1. In the same Railway project, click **+ New** &rarr; **GitHub Repo** &rarr; Select this repository (root directory or `/backend`).
2. Under **Variables**, configure:
   ```ini
   DATABASE_URL=${{MySQL.DATABASE_URL}}
   SECRET_KEY=YOUR_STRONG_SECRET_KEY
   JWT_SECRET_KEY=YOUR_STRONG_JWT_SECRET_KEY
   ENVIRONMENT=production
   CORS_ALLOWED_ORIGINS=https://YOUR_VERCEL_APP_URL.vercel.app
   APP_URL=https://YOUR_VERCEL_APP_URL.vercel.app
   ```
3. Railway will automatically detect `backend/Procfile` and `backend/railway.json`, install `requirements.txt`, start Gunicorn on `0.0.0.0:$PORT`, and verify `/health`.
4. Copy your public Railway domain (e.g., `https://bhc-attendance-api.up.railway.app`).

---

### Step 3: Deploy Frontend on Vercel
1. Import this repository into [Vercel](https://vercel.com).
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite**.
4. Under **Environment Variables**, add:
   ```ini
   VITE_API_BASE_URL=https://YOUR_RAILWAY_BACKEND_URL.up.railway.app
   ```
5. Deploy! Vercel will use `frontend/vercel.json` for SPA URL rewrites.

---

## 💻 Local Development Setup

### 1. Backend Setup
```bash
cd backend
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
python app.py
```
> Serving Flask REST API on `http://127.0.0.1:5000`

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
> Serving React BHC ERP Web App on `http://localhost:8080` (with dev proxy to backend).

---

### 🏛️ Exclusively Developed for Bishop Heber College (Autonomous), Tiruchirappalli
