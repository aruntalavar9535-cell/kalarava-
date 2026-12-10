import User from "../models/User.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import Payment from "../models/Payment.js";
import Notification from "../models/Notification.js";
import { ApiError } from "../utils/validators.js";

export const getAdminDashboard = async (_req, res, next) => {
  try {
    const now = new Date();
    const [
      totalStudents,
      totalEvents,
      totalRegistrations,
      successfulPaymentsAgg,
      upcomingEvents,
      recentRegistrations,
      recentPayments,
      categoryStats,
    ] = await Promise.all([
      User.countDocuments({ role: "student" }),
      Event.countDocuments(),
      Registration.countDocuments({ registrationStatus: { $ne: "Cancelled" } }),
      Payment.aggregate([
        { $match: { paymentStatus: "Paid" } },
        { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: "$amount" } } },
      ]),
      Event.find({ eventDate: { $gte: now }, status: { $ne: "Cancelled" } })
        .sort({ eventDate: 1 })
        .limit(5)
        .lean(),
      Registration.find()
        .populate("student", "fullName usn department")
        .populate("event", "eventName eventDate")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Payment.find()
        .populate("student", "fullName usn")
        .populate("event", "eventName")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Event.aggregate([
        { $group: { _id: "$category", events: { $sum: 1 }, registrations: { $sum: "$registeredCount" } } },
        { $sort: { registrations: -1 } },
      ]),
    ]);

    const paymentSummary = successfulPaymentsAgg[0] || { count: 0, revenue: 0 };

    res.json({
      stats: {
        totalStudents,
        totalEvents,
        totalRegistrations,
        successfulPayments: paymentSummary.count,
        totalRevenue: paymentSummary.revenue,
        upcomingEventsCount: upcomingEvents.length,
      },
      upcomingEvents,
      recentRegistrations: recentRegistrations.filter((r) => r.student && r.event),
      recentPayments: recentPayments.filter((p) => p.student && p.event),
      categoryStats,
    });
  } catch (err) {
    next(err);
  }
};

export const getAllStudents = async (req, res, next) => {
  try {
    const search = String(req.query?.search || "").trim();
    const filter = { role: "student" };

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ fullName: regex }, { usn: regex }, { email: regex }, { department: regex }];
    }

    const students = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    res.json(students);
  } catch (err) {
    next(err);
  }
};

export const toggleStudentStatus = async (req, res, next) => {
  try {
    const student = await User.findOne({ _id: req.params.id, role: "student" }).select("-password");
    if (!student) {
      throw new ApiError(404, "Student not found.");
    }
    student.isActive = !student.isActive;
    await student.save();
    res.json({ message: `Student account ${student.isActive ? "activated" : "deactivated"}.`, student });
  } catch (err) {
    next(err);
  }
};

export const updateStudentUsn = async (req, res, next) => {
  try {
    const usn = String(req.body?.usn || "").trim().toUpperCase();
    if (!usn || usn.length < 4) {
      throw new ApiError(400, "USN must be at least 4 characters.");
    }

    const student = await User.findOne({ _id: req.params.id, role: "student" }).select("-password");
    if (!student) {
      throw new ApiError(404, "Student not found.");
    }

    const duplicate = await User.findOne({ usn, _id: { $ne: student._id } }).lean();
    if (duplicate) {
      throw new ApiError(409, "Another account is already using this USN.");
    }

    student.usn = usn;
    await student.save();
    res.json({ message: `USN updated to ${usn}.`, student });
  } catch (err) {
    next(err);
  }
};

export const getAdminPayments = async (_req, res, next) => {
  try {
    const payments = await Payment.find()
      .populate("student", "fullName usn email department")
      .populate("event", "eventName category eventDate")
      .populate("registration", "registrationId registrationStatus")
      .sort({ createdAt: -1 })
      .lean();

    res.json(payments);
  } catch (err) {
    next(err);
  }
};

export const getAdminReports = async (_req, res, next) => {
  try {
    const [
      eventsReport,
      departmentStats,
      paymentStatusBreakdown,
      registrationStatusBreakdown,
      notificationsCount,
    ] = await Promise.all([
      Event.find()
        .select("eventName category eventDate venue registrationFee maxParticipants registeredCount status")
        .sort({ eventDate: 1 })
        .lean(),
      User.aggregate([
        { $match: { role: "student" } },
        { $group: { _id: "$department", students: { $sum: 1 } } },
        { $sort: { students: -1 } },
      ]),
      Payment.aggregate([
        { $group: { _id: "$paymentStatus", count: { $sum: 1 }, amount: { $sum: "$amount" } } },
      ]),
      Registration.aggregate([
        { $group: { _id: "$registrationStatus", count: { $sum: 1 } } },
      ]),
      Notification.countDocuments(),
    ]);

    res.json({
      eventsReport,
      departmentStats,
      paymentStatusBreakdown,
      registrationStatusBreakdown,
      notificationsCount,
    });
  } catch (err) {
    next(err);
  }
};
