# KALARAVA — AI-Powered Smart Campus Hub (MySQL Edition)

A complete, production-ready College Event Management System built with **React (Vite)**, **Node.js**, **Express.js**, **MySQL (`mysql2/promise`)**, **Socket.IO**, **Razorpay**, **Multer**, **QRCode**, and **PDFKit**.

---

## Implemented Features
1. **Student, Admin & Super Admin Auth**: JWT authentication, bcrypt password hashing, rate limiting, role-based access control, and USN management.
2. **QR Code Attendance System**: Unique QR code pass per registration, downloadable PNG QR codes, camera/image/code QR scanner (`jsQR`), duplicate attendance prevention, and attendance reports.
3. **Live Notification System**: Real-time Socket.IO alerts for new events, event updates/cancellations, registration confirmations, certificates, and admin broadcasts stored in MySQL.
4. **Digital Certificate Generation**: Automatic PDFKit certificate generation for attended participants (`attendance_status = 'Present'`), duplicate prevention, and student PDF downloads.
5. **Event Analytics Dashboard**: Interactive Chart.js charts (Registrations vs Attendance, Monthly Trends, Payment Breakdown), date range filters, student participation reports, and CSV exports.
6. **Multi-College Support**: College registration with logo upload, college-specific admins, isolated student/event/payment/attendance data per `college_id`, and Super Admin management.
7. **AI Chatbot Assistance**: Live MySQL-aware campus assistant supporting `GEMINI_API_KEY` or `OPENAI_API_KEY` with built-in smart rule-based fallback.
8. **Live Sports Scoreboard & Payment Management**: Real-time Socket.IO sports scoreboard plus Razorpay Test Mode & Admin Payment Number (UPI/UTR) verification.
9. **Social Media Sharing & Event Feedback/Ratings**: WhatsApp, Facebook, Telegram, Copy Link sharing; 1–5 star ratings & reviews restricted to attended students with admin moderation.

---

## Local Setup (MySQL / XAMPP)

### 1. Import or Run SQL Migration
- Start **MySQL Server** (port `3306`) or **XAMPP MySQL** (if XAMPP uses `3307`, set `DB_PORT=3307` in `backend/.env`).
- In **phpMyAdmin** or MySQL CLI, import [kalarava_updates.sql](kalarava_updates.sql) (non-destructive: preserves existing tables and rows).

### 2. Configure `backend/.env`
```env
PORT=5000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=kalarava_db

JWT_SECRET=replace_with_a_long_random_secret
CLIENT_URL=http://localhost:5173

ADMIN_EMAIL=admin@kalarava.edu
ADMIN_PASSWORD=gecr
ADMIN_NAME=KALARAVA Administrator

RAZORPAY_KEY_ID=your_test_key_id
RAZORPAY_KEY_SECRET=your_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret

GEMINI_API_KEY=
OPENAI_API_KEY=
```

### 3. Install Packages & Seed Data
```powershell
cd .\KALARAVA\backend
npm install
npm run seed
npm run create-admin
npm run dev
```

In a second terminal:
```powershell
cd .\KALARAVA\frontend
npm install
npm run dev
```

Open **http://localhost:5173**

### Default Seeded Accounts
- **Super Admin** (`/admin/login`): `superadmin@kalarava.edu` / `gecr`
- **College Admin** (`/admin/login`): `admin@kalarava.edu` / `gecr` (and `adminnamea@gmail.com` / `gecr`)
- **Student** (`/student/login`): `student@kalarava.edu` / `Student@123`

---

## Cloud Deployment Guide

### Backend (Render / Railway / VPS)
1. Provision a managed MySQL database (Aiven, Railway MySQL, or AWS RDS) and import `kalarava_updates.sql`.
2. Deploy `KALARAVA/backend` with build command `npm install` and start command `npm start`.
3. Set production environment variables (`NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, strong `JWT_SECRET`, `CLIENT_URL=https://your-frontend-domain.com`, and optional `RAZORPAY_*` / `GEMINI_API_KEY`).

### Frontend (Vercel / Netlify)
1. Deploy `KALARAVA/frontend` with build command `npm run build` and output directory `dist`.
2. `frontend/vercel.json` handles SPA client-side routing rewrites automatically.
3. Set `VITE_API_URL=https://your-backend-domain.com/api` in the hosting dashboard before building.
