import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import QRCode from "qrcode";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const run = async () => {
  const host = process.env.DB_HOST || "localhost";
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASSWORD || "";
  const dbName = process.env.DB_NAME || "kalarava_db";

  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
    ...(process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  // Execute kalarava_updates.sql safely without DELIMITER issues by using DB pool after ensuring tables
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.query(`USE \`${dbName}\``);

  const sqlPath = path.resolve(__dirname, "../../kalarava_updates.sql");
  if (fs.existsSync(sqlPath)) {
    const rawSql = fs
      .readFileSync(sqlPath, "utf8")
      .replace(/DELIMITER \$\$/g, "")
      .replace(/DELIMITER ;/g, "")
      .replace(/END\$\$/g, "END;");
    await conn.query(rawSql);
    console.log("Applied kalarava_updates.sql schema.");
  }

  const departments = [
    ["CSE", "Computer Science & Engineering", "Computing, AI, and Software Engineering"],
    ["ETC", "Electronics & Telecommunication", "Embedded systems, VLSI, and communication"],
    ["MECH", "Mechanical Engineering", "Design, robotics, and thermal engineering"],
    ["CIVIL", "Civil Engineering", "Infrastructure, surveying, and structural design"],
    ["EE", "Electrical Engineering", "Power systems, automation, and drives"],
  ];

  for (const [code, name, desc] of departments) {
    await conn.execute(
      `INSERT INTO departments (department_code, department_name, description)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE department_name = VALUES(department_name)`,
      [code, name, desc]
    );
  }

  const categories = [
    ["Technical Events", "Hackathons, coding contests, and tech competitions"],
    ["Cultural Events", "Music, dance, drama, and annual cultural nights"],
    ["Sports Events", "Inter-department tournaments and athletics"],
    ["Workshops", "Hands-on skill development and bootcamps"],
    ["Seminars", "Expert talks, panels, and research symposia"],
    ["Other Events", "Campus drives, clubs, and community initiatives"],
  ];

  for (const [catName, desc] of categories) {
    await conn.execute(
      `INSERT INTO event_categories (category_name, description)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE description = VALUES(description)`,
      [catName, desc]
    );
  }

  const adminPassHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || "gecr", 12);
  const studentPassHash = await bcrypt.hash("Student@123", 12);

  // Seed default college admin, second admin (adminnamea@gmail.com), and super_admin
  const admins = [
    ["KALARAVA Administrator", process.env.ADMIN_EMAIL || "admin@kalarava.edu", "admin"],
    ["Admin", "adminnamea@gmail.com", "admin"],
    ["Platform Super Admin", "superadmin@kalarava.edu", "super_admin"],
  ];

  for (const [fullName, email, role] of admins) {
    await conn.execute(
      `INSERT INTO users (college_id, name, full_name, email, password_hash, role, department, is_active)
       VALUES (1, ?, ?, ?, ?, ?, 'Administration', 1)
       ON DUPLICATE KEY UPDATE name = VALUES(name), full_name = VALUES(full_name), password_hash = VALUES(password_hash), role = VALUES(role)`,
      [fullName, fullName, email.toLowerCase(), adminPassHash, role]
    );
  }

  // Seed demo student (preserve existing students like aruntalavar9535@gmail.com)
  await conn.execute(
    `INSERT INTO users (college_id, name, full_name, usn, email, password_hash, role, department, semester, phone, is_active)
     VALUES (1, 'Ambadas Verma', 'Ambadas Verma', 'GECR24CS001', 'student@kalarava.edu', ?, 'student', 'CSE', 5, '9876543210', 1)
     ON DUPLICATE KEY UPDATE name = VALUES(name), full_name = VALUES(full_name), department = VALUES(department)`,
    [studentPassHash]
  );

  // Backfill USNs for any existing students missing a USN
  const [noUsnStudents] = await conn.execute(
    "SELECT id FROM users WHERE role = 'student' AND (usn IS NULL OR usn = '')"
  );
  for (const s of noUsnStudents) {
    await conn.execute("UPDATE users SET usn = ? WHERE id = ?", [
      `GECR24MIG${String(s.id).padStart(3, "0")}`,
      s.id,
    ]);
  }

  const [[adminRow]] = await conn.execute("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  const [[studentRow]] = await conn.execute(
    "SELECT id FROM users WHERE email = 'student@kalarava.edu' LIMIT 1"
  );

  const sampleEvents = [
    [
      "KALARAVA HackFest 2026",
      "24-hour inter-collegiate hackathon solving real campus and civic challenges with AI, web, and IoT.",
      "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1000&q=80",
      "Technical Events",
      "2026-12-20",
      "09:00 AM",
      "Main Auditorium, GECR",
      0,
      200,
      "2026-12-18",
      "Registration Open",
    ],
    [
      "Rhythms Cultural Gala",
      "Annual celebration of music, classical & contemporary dance, and theatre performances.",
      "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1000&q=80",
      "Cultural Events",
      "2026-12-24",
      "05:30 PM",
      "Open Air Amphitheatre",
      150,
      400,
      "2026-12-22",
      "Registration Open",
    ],
    [
      "GECR Premier Cricket League",
      "Inter-department T10 knockout cricket championship on the main college ground.",
      "https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1000&q=80",
      "Sports Events",
      "2026-12-28",
      "08:00 AM",
      "College Sports Ground",
      100,
      180,
      "2026-12-26",
      "Registration Open",
    ],
    [
      "Full-Stack Cloud Workshop",
      "Hands-on bootcamp covering React, Node.js, MySQL, and cloud deployment.",
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1000&q=80",
      "Workshops",
      "2027-01-05",
      "10:00 AM",
      "CSE Seminar Hall 1",
      0,
      120,
      "2027-01-03",
      "Registration Open",
    ],
    [
      "Industry AI & Career Seminar",
      "Keynote session by engineering leaders on emerging AI careers, research, and placements.",
      "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1000&q=80",
      "Seminars",
      "2027-01-10",
      "11:00 AM",
      "Lecture Complex Hall 2",
      0,
      250,
      "2027-01-09",
      "Upcoming",
    ],
  ];

  for (const ev of sampleEvents) {
    const [[existingEv]] = await conn.execute(
      "SELECT id FROM events WHERE event_name = ? AND college_id = 1 LIMIT 1",
      [ev[0]]
    );
    if (!existingEv) {
      await conn.execute(
        `INSERT INTO events
          (college_id, name, event_name, description, image, category, event_date, time_label, event_time, venue, registration_fee, capacity, max_participants, registration_deadline, status, created_by)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ev[0], ev[0], ev[1], ev[2], ev[3], ev[4], ev[5], ev[5], ev[6], ev[7], ev[8], ev[8], ev[9], ev[10], adminRow?.id || null]
      );
    }
  }

  // Generate QR codes for existing registrations missing qr_code_data_url
  const [missingQrRegs] = await conn.execute(
    "SELECT id, registration_code, qr_token, event_id, student_id FROM registrations WHERE qr_code_data_url IS NULL OR qr_code_data_url = ''"
  );
  for (const r of missingQrRegs) {
    const qrPayload = JSON.stringify({
      type: "KALARAVA_PASS",
      registrationCode: r.registration_code,
      qrToken: r.qr_token,
      eventId: r.event_id,
      studentId: r.student_id,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 260, margin: 2 });
    await conn.execute("UPDATE registrations SET qr_code_data_url = ? WHERE id = ?", [qrDataUrl, r.id]);
  }

  const [[cricketEv]] = await conn.execute(
    "SELECT id FROM events WHERE event_name = 'GECR Premier Cricket League' LIMIT 1"
  );
  const [[scoreCount]] = await conn.execute("SELECT COUNT(*) AS cnt FROM sports_scores");
  if (scoreCount.cnt === 0) {
    await conn.execute(
      `INSERT INTO sports_scores (college_id, event_id, sport_type, match_title, team_a, team_b, score_a, score_b, period_label, match_status, summary, updated_by)
       VALUES
         (1, ?, 'Cricket', 'Semi-Final 1: CSE Titans vs ETC Eagles', 'CSE Titans', 'ETC Eagles', '142/4 (15.2)', '138/7 (16.0)', '2nd Innings · Over 15.2', 'Live', 'CSE Titans need 4 runs from 4 balls to reach the Final!', ?),
         (1, ?, 'Football', 'Inter-Dept Football: MECH Strikers vs CIVIL United', 'MECH Strikers', 'CIVIL United', '2', '1', '2nd Half · 72''', 'Live', 'MECH leads 2-1 after a 68th-minute corner header.', ?)`,
      [cricketEv?.id || null, adminRow?.id || null, cricketEv?.id || null, adminRow?.id || null]
    );
  }

  if (studentRow) {
    const [[notifCnt]] = await conn.execute(
      "SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ?",
      [studentRow.id]
    );
    if (notifCnt.cnt === 0) {
      await conn.execute(
        `INSERT INTO notifications (recipient_id, college_id, title, message, type)
         VALUES (?, 1, 'Welcome to KALARAVA!', 'Explore campus events, grab your QR pass, and download certificates after attending.', 'announcement')`,
        [studentRow.id]
      );
    }
  }

  console.log("MySQL seed complete.");
  await conn.end();
  process.exit(0);
};

run().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
