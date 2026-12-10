import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import User from "../models/User.js";
import Department from "../models/Department.js";
import EventCategory from "../models/EventCategory.js";
import Event from "../models/Event.js";
import Notification from "../models/Notification.js";
import SportsScore from "../models/SportsScore.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const departments = [
  { departmentName: "Computer Science & Engineering", departmentCode: "CSE", description: "Computing, AI, and Software Engineering" },
  { departmentName: "Electronics & Telecommunication", departmentCode: "ETC", description: "Embedded systems, VLSI, and communication" },
  { departmentName: "Mechanical Engineering", departmentCode: "MECH", description: "Design, robotics, and thermal engineering" },
  { departmentName: "Civil Engineering", departmentCode: "CIVIL", description: "Infrastructure, surveying, and structural design" },
  { departmentName: "Electrical Engineering", departmentCode: "EE", description: "Power systems, automation, and drives" },
];

const categories = [
  { categoryName: "Technical Events", description: "Hackathons, coding contests, and tech competitions" },
  { categoryName: "Cultural Events", description: "Music, dance, drama, and annual cultural nights" },
  { categoryName: "Sports Events", description: "Inter-department tournaments and athletics" },
  { categoryName: "Workshops", description: "Hands-on skill development and bootcamps" },
  { categoryName: "Seminars", description: "Expert talks, panels, and research symposia" },
  { categoryName: "Other Events", description: "Campus drives, clubs, and community initiatives" },
];

const run = async () => {
  await connectDB();

  for (const d of departments) {
    await Department.findOneAndUpdate(
      { departmentCode: d.departmentCode },
      d,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  console.log("Departments seeded.");

  for (const c of categories) {
    await EventCategory.findOneAndUpdate(
      { categoryName: c.categoryName },
      c,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  console.log("Event categories seeded.");

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@kalarava.edu").trim().toLowerCase();
  const adminPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD || "gecr", 12);
  await User.updateMany({ role: "admin" }, { password: adminPassword });
  const admin = await User.findOneAndUpdate(
    { email: adminEmail },
    {
      fullName: process.env.ADMIN_NAME || "KALARAVA Administrator",
      email: adminEmail,
      password: adminPassword,
      role: "admin",
      department: "Administration",
      isActive: true,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const studentEmail = "student@kalarava.edu";
  const studentPassword = await bcrypt.hash("Student@123", 12);
  const student = await User.findOneAndUpdate(
    { email: studentEmail },
    {
      fullName: "Ambadas Verma",
      usn: "GECR24CS001",
      email: studentEmail,
      password: studentPassword,
      role: "student",
      department: "CSE",
      semester: 5,
      phone: "9876543210",
      isActive: true,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  console.log(`Users ready -> Admin: ${admin.email} | Student: ${student.email}`);

  const sampleEvents = [
    {
      eventName: "KALARAVA HackFest 2026",
      description: "24-hour inter-collegiate hackathon solving real campus and civic challenges with AI, web, and IoT.",
      image: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1000&q=80",
      category: "Technical Events",
      eventDate: new Date("2026-12-20T09:00:00Z"),
      eventTime: "09:00 AM",
      venue: "Main Auditorium, GECR",
      registrationFee: 0,
      maxParticipants: 200,
      registrationDeadline: new Date("2026-12-18T23:59:59Z"),
      status: "Registration Open",
      createdBy: admin._id,
    },
    {
      eventName: "Rhythms Cultural Gala",
      description: "Annual celebration of music, classical & contemporary dance, and theatre performances.",
      image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1000&q=80",
      category: "Cultural Events",
      eventDate: new Date("2026-12-24T17:30:00Z"),
      eventTime: "05:30 PM",
      venue: "Open Air Amphitheatre",
      registrationFee: 150,
      maxParticipants: 400,
      registrationDeadline: new Date("2026-12-22T23:59:59Z"),
      status: "Registration Open",
      createdBy: admin._id,
    },
    {
      eventName: "GECR Premier Cricket League",
      description: "Inter-department T10 knockout cricket championship on the main college ground.",
      image: "https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1000&q=80",
      category: "Sports Events",
      eventDate: new Date("2026-12-28T08:00:00Z"),
      eventTime: "08:00 AM",
      venue: "College Sports Ground",
      registrationFee: 100,
      maxParticipants: 180,
      registrationDeadline: new Date("2026-12-26T23:59:59Z"),
      status: "Registration Open",
      createdBy: admin._id,
    },
    {
      eventName: "Full-Stack Cloud Workshop",
      description: "Hands-on bootcamp covering React, Node.js, MongoDB Atlas, and CI/CD deployment.",
      image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1000&q=80",
      category: "Workshops",
      eventDate: new Date("2027-01-05T10:00:00Z"),
      eventTime: "10:00 AM",
      venue: "CSE Seminar Hall 1",
      registrationFee: 0,
      maxParticipants: 120,
      registrationDeadline: new Date("2027-01-03T23:59:59Z"),
      status: "Registration Open",
      createdBy: admin._id,
    },
    {
      eventName: "Industry AI & Career Seminar",
      description: "Keynote session by engineering leaders on emerging AI careers, research, and placements.",
      image: "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1000&q=80",
      category: "Seminars",
      eventDate: new Date("2027-01-10T11:00:00Z"),
      eventTime: "11:00 AM",
      venue: "Lecture Complex Hall 2",
      registrationFee: 0,
      maxParticipants: 250,
      registrationDeadline: new Date("2027-01-09T23:59:59Z"),
      status: "Upcoming",
      createdBy: admin._id,
    },
  ];

  for (const ev of sampleEvents) {
    await Event.findOneAndUpdate(
      { eventName: ev.eventName },
      { $setOnInsert: ev },
      { upsert: true, new: true }
    );
  }
  console.log("Sample events seeded.");

  const existingNotif = await Notification.countDocuments({ recipient: student._id });
  if (!existingNotif) {
    await Notification.create({
      recipient: student._id,
      title: "Welcome to KALARAVA!",
      message: "Explore upcoming campus events, register online, and track your passes right here.",
      type: "announcement",
    });
  }

  const cricketEvent = await Event.findOne({ eventName: "GECR Premier Cricket League" }).lean();
  const existingScores = await SportsScore.countDocuments();
  if (!existingScores) {
    await SportsScore.insertMany([
      {
        event: cricketEvent?._id || null,
        sportType: "Cricket",
        matchTitle: "Semi-Final 1: CSE Titans vs ETC Eagles",
        teamA: "CSE Titans",
        teamB: "ETC Eagles",
        scoreA: "142/4 (15.2)",
        scoreB: "138/7 (16.0)",
        periodLabel: "2nd Innings · Over 15.2",
        matchStatus: "Live",
        summary: "CSE Titans need 4 runs from 4 balls to reach the Final!",
        updatedBy: admin._id,
      },
      {
        event: cricketEvent?._id || null,
        sportType: "Football",
        matchTitle: "Inter-Dept Football: MECH Strikers vs CIVIL United",
        teamA: "MECH Strikers",
        teamB: "CIVIL United",
        scoreA: "2",
        scoreB: "1",
        periodLabel: "2nd Half · 72'",
        matchStatus: "Live",
        summary: "MECH leads 2-1 after a 68th-minute corner header.",
        updatedBy: admin._id,
      },
    ]);
    console.log("Sample live sports scores seeded.");
  }

  console.log("Database seed complete.");
  await mongoose.disconnect();
  process.exit(0);
};

run().catch(async (err) => {
  console.error("Seed failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
