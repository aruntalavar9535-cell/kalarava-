import crypto from "crypto";
import { getRazorpayInstance, isRazorpayConfigured } from "../config/razorpay.js";
import Registration from "../models/Registration.js";
import Payment from "../models/Payment.js";
import PaymentSettings from "../models/PaymentSettings.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { emitNotificationToUser, emitNotificationToUsers } from "../socket/socket.js";
import { ApiError, isValidPhone } from "../utils/validators.js";

const RAZORPAY_SETUP_GUIDE = {
  code: "RAZORPAY_NOT_CONFIGURED",
  setupSteps: [
    "Create a Razorpay account and switch to Test Mode in the Razorpay Dashboard.",
    "Generate Test API Keys (Key ID and Key Secret) under Settings -> API Keys.",
    "Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in backend/.env.",
    "Restart the backend server and retry payment.",
  ],
};

export const createPaymentOrder = async (req, res, next) => {
  try {
    const { registrationId, eventId } = req.body || {};

    let registration = null;
    if (registrationId) {
      registration = await Registration.findOne({
        _id: registrationId,
        student: req.user._id,
      }).populate("event");
    } else if (eventId) {
      registration = await Registration.findOne({
        event: eventId,
        student: req.user._id,
      }).populate("event");
    }

    if (!registration || !registration.event) {
      throw new ApiError(404, "Registration not found. Join the event first.");
    }

    if (registration.paymentStatus === "Paid") {
      throw new ApiError(409, "Payment has already been completed for this registration.");
    }

    const amountInRupees = Number(registration.event.registrationFee || 0);
    if (amountInRupees <= 0) {
      throw new ApiError(400, "This is a free event and does not require payment.");
    }

    if (!isRazorpayConfigured()) {
      throw new ApiError(
        503,
        "Razorpay test credentials are not configured in backend/.env.",
        RAZORPAY_SETUP_GUIDE
      );
    }

    const existingPaid = await Payment.findOne({
      registration: registration._id,
      paymentStatus: "Paid",
    }).lean();

    if (existingPaid) {
      throw new ApiError(409, "Duplicate payment blocked: transaction already paid.");
    }

    const razorpay = getRazorpayInstance();
    const order = await razorpay.orders.create({
      amount: Math.round(amountInRupees * 100),
      currency: "INR",
      receipt: registration.registrationId,
      notes: {
        registrationId: registration.registrationId,
        eventId: String(registration.event._id),
        studentId: String(req.user._id),
      },
    });

    const payment = await Payment.create({
      student: req.user._id,
      event: registration.event._id,
      registration: registration._id,
      razorpayOrderId: order.id,
      amount: amountInRupees,
      currency: "INR",
      paymentStatus: "Pending",
      paymentMethod: "Razorpay",
    });

    res.status(201).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID.trim(),
      paymentId: payment._id,
      registrationId: registration._id,
      eventName: registration.event.eventName,
    });
  } catch (err) {
    next(err);
  }
};

export const verifyPayment = async (req, res, next) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new ApiError(400, "Missing Razorpay payment verification parameters.");
    }

    if (!isRazorpayConfigured()) {
      throw new ApiError(503, "Razorpay credentials are not configured.", RAZORPAY_SETUP_GUIDE);
    }

    const payment = await Payment.findOne({
      razorpayOrderId: razorpay_order_id,
      student: req.user._id,
    });

    if (!payment) {
      throw new ApiError(404, "Payment order record not found.");
    }

    if (payment.paymentStatus === "Paid") {
      return res.json({ message: "Payment already verified.", payment });
    }

    const expectedSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET.trim())
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const sigBuffer = Buffer.from(String(razorpay_signature));
    const expectedBuffer = Buffer.from(expectedSig);

    const isValid =
      sigBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(sigBuffer, expectedBuffer);

    if (!isValid) {
      payment.paymentStatus = "Failed";
      await payment.save();
      await Registration.findByIdAndUpdate(payment.registration, {
        paymentStatus: "Failed",
      });
      throw new ApiError(400, "Payment signature verification failed.");
    }

    payment.razorpayPaymentId = razorpay_payment_id;
    payment.paymentStatus = "Paid";
    await payment.save();

    const registration = await Registration.findByIdAndUpdate(
      payment.registration,
      {
        paymentStatus: "Paid",
        registrationStatus: "Confirmed",
      },
      { new: true }
    ).populate("event");

    const notif = await Notification.create({
      recipient: req.user._id,
      title: `Payment Successful: ${registration?.event?.eventName || "Event"}`,
      message: `Payment of INR ${payment.amount} verified (Payment ID: ${razorpay_payment_id}). Your registration is confirmed.`,
      type: "payment",
      relatedEvent: payment.event,
    });
    emitNotificationToUser(req.user._id, notif);

    res.json({
      message: "Payment verified and registration confirmed!",
      payment,
      registration,
    });
  } catch (err) {
    next(err);
  }
};

export const razorpayWebhook = async (req, res, next) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    const signature = req.headers["x-razorpay-signature"];

    if (!webhookSecret || /your_webhook_secret/i.test(webhookSecret)) {
      return res.status(503).json({ message: "Webhook secret is not configured." });
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
    const expected = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const sigBuf = Buffer.from(String(signature || ""));
    const expBuf = Buffer.from(expected);

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(400).json({ message: "Invalid webhook signature." });
    }

    const eventPayload = JSON.parse(rawBody.toString("utf8"));
    const entity = eventPayload?.payload?.payment?.entity;

    if (entity?.order_id) {
      const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
      if (payment && payment.paymentStatus !== "Paid") {
        if (eventPayload.event === "payment.captured") {
          payment.paymentStatus = "Paid";
          payment.razorpayPaymentId = entity.id || payment.razorpayPaymentId;
          payment.paymentMethod = entity.method || payment.paymentMethod;
          await payment.save();

          await Registration.findByIdAndUpdate(payment.registration, {
            paymentStatus: "Paid",
            registrationStatus: "Confirmed",
          });
        } else if (eventPayload.event === "payment.failed") {
          payment.paymentStatus = "Failed";
          await payment.save();
          await Registration.findByIdAndUpdate(payment.registration, {
            paymentStatus: "Failed",
          });
        }
      }
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
};

export const getMyPaymentHistory = async (req, res, next) => {
  try {
    const payments = await Payment.find({ student: req.user._id })
      .populate("event", "eventName category eventDate venue")
      .populate("registration", "registrationId registrationStatus")
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      razorpayConfigured: isRazorpayConfigured(),
      payments,
    });
  } catch (err) {
    next(err);
  }
};

export const getPaymentSettings = async (_req, res, next) => {
  try {
    let settings = await PaymentSettings.findOne({ key: "default" }).lean();
    if (!settings) {
      settings = {
        adminPhone: process.env.ADMIN_PAYMENT_PHONE || "",
        upiId: process.env.ADMIN_UPI_ID || "",
        accountName: process.env.ADMIN_PAYMENT_NAME || "KALARAVA Admin",
        instructions:
          "Send the event fee via UPI/PhonePe/GPay to the admin number and enter your UTR / Transaction ID for verification.",
      };
    }

    res.json({
      adminPhone: settings.adminPhone || "",
      upiId: settings.upiId || "",
      accountName: settings.accountName || "KALARAVA Admin",
      instructions: settings.instructions || "",
      razorpayConfigured: isRazorpayConfigured(),
    });
  } catch (err) {
    next(err);
  }
};

export const updatePaymentSettings = async (req, res, next) => {
  try {
    const adminPhone = String(req.body?.adminPhone || "").trim();
    const upiId = String(req.body?.upiId || "").trim();
    const accountName = String(req.body?.accountName || "KALARAVA Admin").trim();
    const instructions = String(req.body?.instructions || "").trim();

    if (!adminPhone || !isValidPhone(adminPhone)) {
      throw new ApiError(400, "Please provide a valid admin payment phone number.");
    }

    const updated = await PaymentSettings.findOneAndUpdate(
      { key: "default" },
      {
        key: "default",
        adminPhone,
        upiId,
        accountName,
        instructions:
          instructions ||
          "Send the event fee via UPI/PhonePe/GPay to the admin number and enter your UTR / Transaction ID for verification.",
        updatedBy: req.user._id,
      },
      { upsert: true, new: true }
    ).lean();

    res.json({
      message: "Admin payment number updated successfully.",
      settings: updated,
    });
  } catch (err) {
    next(err);
  }
};

export const submitUpiPayment = async (req, res, next) => {
  try {
    const registrationId = req.body?.registrationId;
    const utrNumber = String(req.body?.utrNumber || "").trim().toUpperCase();

    if (!registrationId) {
      throw new ApiError(400, "Registration ID is required.");
    }
    if (!utrNumber || utrNumber.length < 6) {
      throw new ApiError(400, "Enter a valid UPI / UTR Transaction ID (at least 6 characters).");
    }

    const registration = await Registration.findOne({
      _id: registrationId,
      student: req.user._id,
    }).populate("event");

    if (!registration || !registration.event) {
      throw new ApiError(404, "Registration not found.");
    }

    if (registration.paymentStatus === "Paid") {
      throw new ApiError(409, "Payment is already verified for this registration.");
    }

    const amountInRupees = Number(registration.event.registrationFee || 0);
    if (amountInRupees <= 0) {
      throw new ApiError(400, "This is a free event and does not require payment.");
    }

    const settings = await PaymentSettings.findOne({ key: "default" }).lean();
    const adminPhone = settings?.adminPhone || process.env.ADMIN_PAYMENT_PHONE || "";
    if (!adminPhone) {
      throw new ApiError(400, "Admin payment number is not configured yet.");
    }

    const duplicateUtr = await Payment.findOne({ utrNumber }).lean();
    if (duplicateUtr) {
      throw new ApiError(409, "This UTR / Transaction ID has already been submitted.");
    }

    const payment = await Payment.create({
      student: req.user._id,
      event: registration.event._id,
      registration: registration._id,
      razorpayOrderId: `UPI-${utrNumber}`,
      utrNumber,
      paidToPhone: adminPhone,
      amount: amountInRupees,
      currency: "INR",
      paymentStatus: "Pending",
      paymentMethod: "UPI (Admin Number)",
    });

    registration.paymentStatus = "Pending";
    await registration.save();

    // Notify admins of new pending payment verification
    const admins = await User.find({ role: "admin", isActive: true }).select("_id").lean();
    if (admins.length) {
      const docs = admins.map((a) => ({
        recipient: a._id,
        title: `Payment Verification Needed: ${registration.event.eventName}`,
        message: `${req.user.fullName} (${req.user.usn}) submitted ₹${amountInRupees} to ${adminPhone} (UTR: ${utrNumber}).`,
        type: "payment",
        relatedEvent: registration.event._id,
      }));
      const created = await Notification.insertMany(docs);
      emitNotificationToUsers(created);
    }

    res.status(201).json({
      message: "Payment reference submitted! Pending admin verification.",
      payment,
    });
  } catch (err) {
    next(err);
  }
};

export const verifyManualPayment = async (req, res, next) => {
  try {
    const action = String(req.body?.action || "").toLowerCase();
    if (!["approve", "reject"].includes(action)) {
      throw new ApiError(400, "Action must be 'approve' or 'reject'.");
    }

    const payment = await Payment.findById(req.params.id).populate("event");
    if (!payment) {
      throw new ApiError(404, "Payment record not found.");
    }

    if (payment.paymentStatus === "Paid" && action === "approve") {
      return res.json({ message: "Payment is already approved.", payment });
    }

    const isApprove = action === "approve";
    payment.paymentStatus = isApprove ? "Paid" : "Failed";
    payment.verifiedBy = req.user._id;
    await payment.save();

    await Registration.findByIdAndUpdate(payment.registration, {
      paymentStatus: isApprove ? "Paid" : "Failed",
      registrationStatus: isApprove ? "Confirmed" : "Pending Payment",
    });

    const notif = await Notification.create({
      recipient: payment.student,
      title: isApprove
        ? `Payment Approved: ${payment.event?.eventName || "Event"}`
        : `Payment Rejected: ${payment.event?.eventName || "Event"}`,
      message: isApprove
        ? `Your payment of ₹${payment.amount} (UTR: ${payment.utrNumber || payment.razorpayOrderId}) was verified by admin. Registration confirmed!`
        : `Your payment submission (UTR: ${payment.utrNumber || payment.razorpayOrderId}) could not be verified. Please contact the admin or retry.`,
      type: "payment",
      relatedEvent: payment.event?._id || null,
    });
    emitNotificationToUser(payment.student, notif);

    res.json({
      message: isApprove ? "Payment approved and registration confirmed." : "Payment rejected.",
      payment,
    });
  } catch (err) {
    next(err);
  }
};
