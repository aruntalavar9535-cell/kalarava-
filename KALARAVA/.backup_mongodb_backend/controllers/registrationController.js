import crypto from "crypto";
import { withOptionalTransaction } from "../config/db.js";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import Notification from "../models/Notification.js";
import Attendance from "../models/Attendance.js";
import { emitNotificationToUser } from "../socket/socket.js";
import { ApiError } from "../utils/validators.js";

const generateRegistrationId = () =>
  `KLR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

export const joinEvent = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.eventId);
    if (!event) {
      throw new ApiError(404, "Event not found.");
    }

    if (event.status !== "Registration Open") {
      throw new ApiError(400, `Registration is not open (current status: ${event.status}).`);
    }

    if (new Date() > new Date(event.registrationDeadline)) {
      throw new ApiError(400, "The registration deadline for this event has passed.");
    }

    const existing = await Registration.findOne({
      student: req.user._id,
      event: event._id,
    }).populate("event");

    if (existing && existing.registrationStatus !== "Cancelled") {
      if (existing.registrationStatus === "Pending Payment" && event.registrationFee > 0) {
        return res.status(200).json({
          message: "Complete payment to confirm your registration.",
          requiresPayment: true,
          registration: existing,
        });
      }
      throw new ApiError(409, "You are already registered for this event.");
    }

    const isPaidEvent = (event.registrationFee || 0) > 0;

    const { result } = await withOptionalTransaction(async (session) => {
      const opts = session ? { new: true, session } : { new: true };

      // Atomic seat reservation preventing overbooking
      const updatedEvent = await Event.findOneAndUpdate(
        {
          _id: event._id,
          status: "Registration Open",
          $expr: { $lt: ["$registeredCount", "$maxParticipants"] },
        },
        { $inc: { registeredCount: 1 } },
        opts
      );

      if (!updatedEvent) {
        throw new ApiError(400, "No seats available or registration closed for this event.");
      }

      try {
        let registration;
        if (existing && existing.registrationStatus === "Cancelled") {
          existing.registrationStatus = isPaidEvent ? "Pending Payment" : "Confirmed";
          existing.paymentStatus = isPaidEvent ? "Pending" : "Not Required";
          existing.registrationDate = new Date();
          registration = await existing.save(session ? { session } : {});
        } else {
          const createdDocs = await Registration.create(
            [
              {
                registrationId: generateRegistrationId(),
                student: req.user._id,
                event: event._id,
                paymentStatus: isPaidEvent ? "Pending" : "Not Required",
                registrationStatus: isPaidEvent ? "Pending Payment" : "Confirmed",
                attendanceStatus: "Pending",
              },
            ],
            session ? { session } : {}
          );
          registration = createdDocs[0];
        }

        return { registration, updatedEvent };
      } catch (innerErr) {
        if (!session) {
          await Event.findByIdAndUpdate(event._id, { $inc: { registeredCount: -1 } });
        }
        throw innerErr;
      }
    });

    const populatedReg = await Registration.findById(result.registration._id)
      .populate("event")
      .lean();

    if (!isPaidEvent) {
      const notif = await Notification.create({
        recipient: req.user._id,
        title: `Registration Confirmed: ${event.eventName}`,
        message: `You have successfully registered for ${event.eventName} (Pass ID: ${populatedReg.registrationId}).`,
        type: "registration",
        relatedEvent: event._id,
      });
      emitNotificationToUser(req.user._id, notif);
    }

    res.status(201).json({
      message: isPaidEvent
        ? "Seat reserved. Please complete payment to confirm your registration."
        : "Successfully registered for the event!",
      requiresPayment: isPaidEvent,
      registration: populatedReg,
    });
  } catch (err) {
    next(err);
  }
};

export const getMyRegistrations = async (req, res, next) => {
  try {
    const registrations = await Registration.find({ student: req.user._id })
      .populate("event")
      .sort({ createdAt: -1 })
      .lean();

    res.json(registrations.filter((r) => r.event));
  } catch (err) {
    next(err);
  }
};

export const getRegistrationsByEvent = async (req, res, next) => {
  try {
    const filter = req.params.eventId === "all" ? {} : { event: req.params.eventId };
    const registrations = await Registration.find(filter)
      .populate("student", "fullName usn email department semester phone")
      .populate("event", "eventName category eventDate eventTime venue registrationFee status")
      .sort({ createdAt: -1 })
      .lean();

    res.json(registrations.filter((r) => r.event && r.student));
  } catch (err) {
    next(err);
  }
};

export const updateRegistrationStatus = async (req, res, next) => {
  try {
    const registration = await Registration.findById(req.params.id).populate("event");
    if (!registration) {
      throw new ApiError(404, "Registration not found.");
    }

    const { registrationStatus, attendanceStatus } = req.body || {};
    const prevStatus = registration.registrationStatus;

    if (registrationStatus) {
      if (!["Pending Payment", "Confirmed", "Cancelled", "Completed"].includes(registrationStatus)) {
        throw new ApiError(400, "Invalid registration status.");
      }
      registration.registrationStatus = registrationStatus;

      if (prevStatus !== "Cancelled" && registrationStatus === "Cancelled") {
        await Event.findOneAndUpdate(
          { _id: registration.event._id, registeredCount: { $gt: 0 } },
          { $inc: { registeredCount: -1 } }
        );
      } else if (prevStatus === "Cancelled" && registrationStatus !== "Cancelled") {
        await Event.findByIdAndUpdate(registration.event._id, {
          $inc: { registeredCount: 1 },
        });
      }
    }

    if (attendanceStatus) {
      if (!["Pending", "Present", "Absent"].includes(attendanceStatus)) {
        throw new ApiError(400, "Invalid attendance status.");
      }
      registration.attendanceStatus = attendanceStatus;
      if (attendanceStatus === "Present") {
        registration.registrationStatus = "Completed";
      }

      await Attendance.findOneAndUpdate(
        { registration: registration._id },
        {
          student: registration.student,
          event: registration.event._id,
          registration: registration._id,
          attendanceStatus,
          markedBy: req.user._id,
          attendanceDate: new Date(),
        },
        { upsert: true, new: true }
      );
    }

    await registration.save();

    const updated = await Registration.findById(registration._id)
      .populate("student", "fullName usn email department semester phone")
      .populate("event", "eventName category eventDate eventTime venue registrationFee status")
      .lean();

    res.json({ message: "Registration updated.", registration: updated });
  } catch (err) {
    next(err);
  }
};
