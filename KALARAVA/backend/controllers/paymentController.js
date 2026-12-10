import crypto from "crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { query, queryOne, withTransaction } from "../config/db.js";
import { getRazorpayInstance, isRazorpayConfigured } from "../config/razorpay.js";
import {
  emitNotificationToUser,
  emitNotificationToUsers,
  emitPaymentEvent,
} from "../socket/socket.js";
import { mapPayment } from "../utils/mappers.js";
import { analyzePaymentTransaction } from "../utils/paymentAiAnalyzer.js";
import { ApiError, isValidPhone } from "../utils/validators.js";

const RAZORPAY_SETUP_GUIDE = {
  code: "RAZORPAY_NOT_CONFIGURED",
  setupSteps: [
    "Create a Razorpay account and switch to Test Mode in the Razorpay Dashboard.",
    "Generate Test API Keys (Key ID and Key Secret) under Account & Settings -> API Keys.",
    "Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in backend/.env.",
    "Restart the backend server and retry payment.",
  ],
};

const PAY_SELECT = `
  SELECT p.*,
         COALESCE(NULLIF(u.full_name, ''), u.name) AS student_name,
         u.usn AS student_usn, u.email AS student_email, u.phone AS student_phone, u.department AS student_department,
         COALESCE(NULLIF(e.event_name, ''), e.name) AS event_name,
         e.category AS event_category, e.event_date, e.venue AS event_venue,
         r.registration_code, r.registration_status, r.qr_code_data_url AS reg_qr_code_data_url,
         c.college_name
  FROM payments p
  JOIN users u ON u.id = p.student_id
  LEFT JOIN events e ON e.id = p.event_id
  LEFT JOIN registrations r ON r.id = p.registration_id
  LEFT JOIN colleges c ON c.id = p.college_id
`;

const logPaymentAudit = async ({
  paymentId = null,
  studentId = null,
  collegeId = 1,
  eventType,
  req = null,
  actorId = null,
  actorRole = "",
  details = "",
}) => {
  try {
    const ip =
      req?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req?.socket?.remoteAddress ||
      "";
    await query(
      `INSERT INTO payment_audit_logs (payment_id, student_id, college_id, event_type, actor_id, actor_role, ip_address, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        studentId,
        collegeId || 1,
        eventType,
        actorId ?? req?.user?.id ?? null,
        actorRole || req?.user?.role || "",
        ip.slice(0, 60),
        String(details).slice(0, 1000),
      ]
    );
  } catch (err) {
    console.warn("Audit log write warning:", err.message);
  }
};

const finalizePaymentSuccess = async ({
  payment,
  razorpayPaymentId = "",
  method = "Razorpay",
  source = "checkout_signature",
  webhookEventId = "",
  verifiedById = null,
}) => {
  await withTransaction(async (conn) => {
    const [upd] = await conn.execute(
      `UPDATE payments
       SET payment_status = 'Paid',
           razorpay_payment_id = COALESCE(NULLIF(?, ''), razorpay_payment_id),
           payment_method = COALESCE(NULLIF(?, ''), payment_method),
           verification_source = ?,
           webhook_event_id = COALESCE(NULLIF(?, ''), webhook_event_id),
           verified_by = COALESCE(?, verified_by),
           payment_date = COALESCE(payment_date, NOW()),
           verified_at = NOW(),
           failure_reason = '',
           ai_risk_score = 0,
           ai_risk_level = 'Low',
           ai_decision = 'Safe',
           ai_flags = '[]',
           ai_summary = 'Verified payment confirmed.'
       WHERE id = ? AND payment_status != 'Paid'`,
      [razorpayPaymentId, method, source, webhookEventId, verifiedById, payment.id]
    );

    if (upd.affectedRows === 0) return;

    if (payment.payment_type === "registration") {
      await conn.execute(
        "UPDATE users SET payment_status = 'Paid', registration_status = 'Active' WHERE id = ?",
        [payment.student_id]
      );
    } else if (payment.registration_id) {
      await conn.execute(
        "UPDATE registrations SET payment_status = 'Paid', registration_status = 'Join Successful' WHERE id = ?",
        [payment.registration_id]
      );
    }
  });

  const populated = await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [payment.id]);
  const mapped = mapPayment(populated);

  const label = mapped.event?.eventName || "Student Registration Fee";
  const txId = mapped.razorpayPaymentId || mapped.utrNumber || mapped.razorpayOrderId;
  const regCode = mapped.registration?.registrationId ? ` · Reg ID: ${mapped.registration.registrationId}` : "";
  const title = `Join Successful: ${label}`;
  const message = `Payment of INR ${mapped.amount} verified (${txId})${regCode}. Status is now SUCCESSFUL.`;

  const nr = await query(
    `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
     VALUES (?, ?, ?, ?, 'payment', ?)`,
    [payment.student_id, payment.college_id, title, message, payment.event_id || null]
  );

  emitNotificationToUser(payment.student_id, {
    _id: nr.insertId,
    recipient: payment.student_id,
    title,
    message,
    type: "payment",
    isRead: false,
    createdAt: new Date().toISOString(),
  });

  emitPaymentEvent("payment:verified", {
    userId: payment.student_id,
    collegeId: payment.college_id,
    payload: { payment: mapped, source },
  });

  return mapped;
};

const markPaymentFailed = async ({
  payment,
  reason = "Payment failed",
  webhookEventId = "",
}) => {
  await query(
    `UPDATE payments
     SET payment_status = 'Failed',
         failure_reason = ?,
         webhook_event_id = COALESCE(NULLIF(?, ''), webhook_event_id)
     WHERE id = ? AND payment_status != 'Paid'`,
    [String(reason).slice(0, 290), webhookEventId, payment.id]
  );

  if (payment.payment_type === "registration") {
    await query("UPDATE users SET payment_status = 'Failed' WHERE id = ? AND payment_status != 'Paid'", [
      payment.student_id,
    ]);
  } else if (payment.registration_id) {
    await query(
      "UPDATE registrations SET payment_status = 'Failed' WHERE id = ? AND payment_status != 'Paid'",
      [payment.registration_id]
    );
  }

  const populated = await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [payment.id]);
  const mapped = mapPayment(populated);
  emitPaymentEvent("payment:failed", {
    userId: payment.student_id,
    collegeId: payment.college_id,
    payload: { payment: mapped, reason },
  });
  return mapped;
};

export const createPaymentOrder = async (req, res, next) => {
  try {
    const { registrationId, eventId, paymentType = "event", retryPaymentId } = req.body || {};
    const collegeId = req.user.collegeId || 1;

    let targetType = paymentType === "registration" ? "registration" : "event";
    let targetEventId = null;
    let targetRegId = null;
    let amountInRupees = 0;
    let receiptRef = "";
    let descriptionLabel = "";

    // Support retrying a specific failed/pending payment safely using server-side stored fee
    if (retryPaymentId) {
      const prevPay = await queryOne(
        "SELECT * FROM payments WHERE id = ? AND student_id = ? LIMIT 1",
        [Number(retryPaymentId), req.user.id]
      );
      if (!prevPay) throw new ApiError(404, "Payment record not found.");
      if (prevPay.payment_status === "Paid") {
        throw new ApiError(409, "This payment has already been completed.");
      }
      targetType = prevPay.payment_type || "event";
      targetEventId = prevPay.event_id;
      targetRegId = prevPay.registration_id;
    }

    if (targetType === "registration") {
      if (req.user.paymentStatus === "Paid") {
        throw new ApiError(409, "Your student registration fee has already been paid.");
      }
      const settings = await queryOne(
        "SELECT student_registration_fee FROM payment_settings WHERE college_id = ? LIMIT 1",
        [collegeId]
      );
      amountInRupees = Number(settings?.student_registration_fee || 0);
      if (amountInRupees <= 0) {
        throw new ApiError(400, "Student registration fee is currently free.");
      }
      receiptRef = `STUREG-${req.user.id}-${Date.now().toString(36).toUpperCase()}`;
      descriptionLabel = "Student Registration Fee";
    } else {
      let reg = null;
      if (targetRegId || registrationId) {
        reg = await queryOne(
          `SELECT r.*, r.registration_fee AS computed_reg_fee,
                  COALESCE(NULLIF(e.event_name, ''), e.name) AS event_name,
                  e.registration_fee AS event_base_fee, e.team_fee_mode
           FROM registrations r JOIN events e ON e.id = r.event_id
           WHERE r.id = ? LIMIT 1`,
          [targetRegId || registrationId]
        );
      } else if (targetEventId || eventId) {
        reg = await queryOne(
          `SELECT r.*, r.registration_fee AS computed_reg_fee,
                  COALESCE(NULLIF(e.event_name, ''), e.name) AS event_name,
                  e.registration_fee AS event_base_fee, e.team_fee_mode
           FROM registrations r JOIN events e ON e.id = r.event_id
           WHERE r.event_id = ? AND r.student_id = ? LIMIT 1`,
          [targetEventId || eventId, req.user.id]
        );
      }

      if (!reg) throw new ApiError(404, "Registration not found. Join the event first.");
      if (Number(reg.team_leader_id || reg.student_id) !== Number(req.user.id)) {
        throw new ApiError(403, "Only the Team Leader can initiate payment for a team registration.");
      }
      if (reg.payment_status === "Paid") {
        throw new ApiError(409, "Payment has already been completed for this registration.");
      }

      // Server-side authoritative amount lookup honoring Solo vs Team fee rule
      const baseFee = Number(reg.event_base_fee || 0);
      let memberCount = 0;
      try {
        const parsed = JSON.parse(reg.team_members || "[]");
        if (Array.isArray(parsed)) memberCount = parsed.length;
      } catch {
        memberCount = 0;
      }
      amountInRupees =
        reg.participation_mode === "Team" && reg.team_fee_mode === "per_member"
          ? baseFee * (1 + memberCount)
          : Math.max(baseFee, Number(reg.computed_reg_fee || 0));
      if (amountInRupees <= 0) {
        throw new ApiError(400, "This is a free event and does not require payment.");
      }

      const existingPaid = await queryOne(
        "SELECT id FROM payments WHERE registration_id = ? AND payment_status = 'Paid' LIMIT 1",
        [reg.id]
      );
      if (existingPaid) {
        throw new ApiError(409, "Duplicate payment blocked: transaction already paid.");
      }

      targetEventId = reg.event_id;
      targetRegId = reg.id;
      receiptRef = `${reg.registration_code}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
      descriptionLabel = reg.event_name;
    }

    if (!isRazorpayConfigured()) {
      throw new ApiError(
        503,
        "Razorpay test credentials are not configured in backend/.env.",
        RAZORPAY_SETUP_GUIDE
      );
    }

    const razorpay = getRazorpayInstance();
    const order = await razorpay.orders.create({
      amount: Math.round(amountInRupees * 100),
      currency: "INR",
      receipt: receiptRef.slice(0, 40),
      notes: {
        paymentType: targetType,
        registrationId: String(targetRegId || ""),
        eventId: String(targetEventId || ""),
        studentId: String(req.user.id),
      },
    });

    const ins = await query(
      `INSERT INTO payments
        (student_id, event_id, registration_id, college_id, payment_type, razorpay_order_id, amount, currency, payment_status, payment_method, payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', 'Pending', 'Razorpay', NOW())`,
      [req.user.id, targetEventId, targetRegId, collegeId, targetType, order.id, amountInRupees]
    );

    await logPaymentAudit({
      paymentId: ins.insertId,
      studentId: req.user.id,
      collegeId,
      eventType: retryPaymentId ? "RETRY_INITIATED" : "ORDER_CREATED",
      req,
      details: `Order ${order.id} created for INR ${amountInRupees} (${targetType})`,
    });

    res.status(201).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID.trim(),
      paymentId: ins.insertId,
      registrationId: targetRegId,
      eventName: descriptionLabel,
    });
  } catch (err) {
    next(err);
  }
};

export const verifyPayment = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, payment_method } = req.body || {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new ApiError(400, "Missing Razorpay payment verification parameters.");
    }
    if (!isRazorpayConfigured()) {
      throw new ApiError(503, "Razorpay credentials are not configured.", RAZORPAY_SETUP_GUIDE);
    }

    const payment = await queryOne(
      "SELECT * FROM payments WHERE razorpay_order_id = ? AND student_id = ? LIMIT 1",
      [razorpay_order_id, req.user.id]
    );
    if (!payment) throw new ApiError(404, "Payment order record not found.");

    if (payment.payment_status === "Paid") {
      const existingPopulated = await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [payment.id]);
      return res.json({
        message: "Payment already verified.",
        payment: mapPayment(existingPopulated),
      });
    }

    const expectedSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET.trim())
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const sigBuf = Buffer.from(String(razorpay_signature));
    const expBuf = Buffer.from(expectedSig);

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      const aiFail = analyzePaymentTransaction({
        utrNumber: razorpay_payment_id,
        expectedAmount: payment.amount,
        signatureFailed: true,
      });
      await query(
        "UPDATE payments SET ai_risk_score = ?, ai_risk_level = ?, ai_decision = ?, ai_flags = ?, ai_summary = ? WHERE id = ?",
        [aiFail.riskScore, aiFail.riskLevel, aiFail.decision, JSON.stringify(aiFail.flags), aiFail.summary, payment.id]
      );
      await markPaymentFailed({
        payment,
        reason: "Invalid Razorpay signature",
      });
      await logPaymentAudit({
        paymentId: payment.id,
        studentId: req.user.id,
        collegeId: payment.college_id,
        eventType: "SIGNATURE_FAILED",
        req,
        details: `Signature verification failed for order ${razorpay_order_id}`,
      });
      throw new ApiError(400, "Payment signature verification failed.", { paymentId: payment.id });
    }

    const updated = await finalizePaymentSuccess({
      payment,
      razorpayPaymentId: razorpay_payment_id,
      method: payment_method || "Razorpay",
      source: "checkout_signature",
    });

    await logPaymentAudit({
      paymentId: payment.id,
      studentId: req.user.id,
      collegeId: payment.college_id,
      eventType: "SIGNATURE_VERIFIED",
      req,
      details: `Verified Razorpay payment ${razorpay_payment_id} for order ${razorpay_order_id}`,
    });

    res.json({
      message: "Payment verified and confirmed!",
      payment: updated,
    });
  } catch (err) {
    next(err);
  }
};

export const razorpayWebhook = async (req, res, next) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    const signature = req.headers["x-razorpay-signature"];
    const webhookEventId = String(req.headers["x-razorpay-event-id"] || "").trim();

    if (!webhookSecret || /your_webhook_secret/i.test(webhookSecret)) {
      return res.status(503).json({ message: "Webhook secret is not configured." });
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
    const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");

    const sigBuf = Buffer.from(String(signature || ""));
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      await logPaymentAudit({
        eventType: "WEBHOOK_REJECTED",
        req,
        actorRole: "webhook",
        details: "Invalid x-razorpay-signature on webhook",
      });
      return res.status(400).json({ message: "Invalid webhook signature." });
    }

    const eventPayload = JSON.parse(rawBody.toString("utf8"));
    const entity = eventPayload?.payload?.payment?.entity;
    const dedupEventId = webhookEventId || `${eventPayload.event}:${entity?.id || ""}`;

    if (entity?.order_id) {
      const payment = await queryOne(
        "SELECT * FROM payments WHERE razorpay_order_id = ? LIMIT 1",
        [entity.order_id]
      );
      if (!payment) {
        return res.json({ received: true, ignored: true });
      }

      // Idempotent webhook check
      if (
        (payment.webhook_event_id && payment.webhook_event_id === dedupEventId) ||
        (eventPayload.event === "payment.captured" && payment.payment_status === "Paid")
      ) {
        return res.json({ received: true, duplicate: true });
      }

      if (eventPayload.event === "payment.captured") {
        const expectedPaise = Math.round(Number(payment.amount || 0) * 100);
        if (entity.amount && Number(entity.amount) !== expectedPaise) {
          const aiMismatch = analyzePaymentTransaction({
            expectedAmount: payment.amount,
            reportedAmount: Number(entity.amount) / 100,
          });
          await query(
            `UPDATE payments
             SET payment_status = 'Under Review',
                 razorpay_payment_id = COALESCE(NULLIF(?, ''), razorpay_payment_id),
                 webhook_event_id = COALESCE(NULLIF(?, ''), webhook_event_id),
                 ai_risk_score = ?, ai_risk_level = ?, ai_decision = ?, ai_flags = ?, ai_summary = ?
             WHERE id = ?`,
            [
              entity.id || "",
              dedupEventId,
              aiMismatch.riskScore,
              aiMismatch.riskLevel,
              aiMismatch.decision,
              JSON.stringify(aiMismatch.flags),
              aiMismatch.summary,
              payment.id,
            ]
          );
          if (payment.registration_id) {
            await query("UPDATE registrations SET payment_status = 'Under Review' WHERE id = ?", [
              payment.registration_id,
            ]);
          }
          await logPaymentAudit({
            paymentId: payment.id,
            studentId: payment.student_id,
            collegeId: payment.college_id,
            eventType: "WEBHOOK_AMOUNT_MISMATCH",
            req,
            actorRole: "webhook",
            details: aiMismatch.summary,
          });
          const flagged = mapPayment(await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [payment.id]));
          emitPaymentEvent("payment:under_review", {
            userId: payment.student_id,
            collegeId: payment.college_id,
            payload: { payment: flagged, reason: aiMismatch.summary },
          });
        } else {
          await finalizePaymentSuccess({
            payment,
            razorpayPaymentId: entity.id || "",
            method: entity.method || "Razorpay",
            source: "webhook",
            webhookEventId: dedupEventId,
          });
          await logPaymentAudit({
            paymentId: payment.id,
            studentId: payment.student_id,
            collegeId: payment.college_id,
            eventType: "WEBHOOK_CAPTURED",
            req,
            actorRole: "webhook",
            details: `Webhook captured ${entity.id} (event ${dedupEventId})`,
          });
        }
      } else if (eventPayload.event === "payment.failed") {
        const reason = entity.error_description || entity.error_reason || "Payment failed at gateway";
        await markPaymentFailed({
          payment,
          reason,
          webhookEventId: dedupEventId,
        });
        await logPaymentAudit({
          paymentId: payment.id,
          studentId: payment.student_id,
          collegeId: payment.college_id,
          eventType: "WEBHOOK_FAILED",
          req,
          actorRole: "webhook",
          details: reason,
        });
      } else if (eventPayload.event === "payment.refunded" || eventPayload.event === "refund.processed") {
        await withTransaction(async (conn) => {
          await conn.execute(
            "UPDATE payments SET payment_status = 'Refunded', refunded_at = NOW(), webhook_event_id = COALESCE(NULLIF(?, ''), webhook_event_id) WHERE id = ?",
            [dedupEventId, payment.id]
          );
          if (payment.payment_type === "registration") {
            await conn.execute("UPDATE users SET payment_status = 'Failed' WHERE id = ?", [payment.student_id]);
          } else if (payment.registration_id) {
            await conn.execute("UPDATE registrations SET payment_status = 'Refunded' WHERE id = ?", [
              payment.registration_id,
            ]);
          }
        });
        await logPaymentAudit({
          paymentId: payment.id,
          studentId: payment.student_id,
          collegeId: payment.college_id,
          eventType: "WEBHOOK_REFUNDED",
          req,
          actorRole: "webhook",
          details: `Webhook marked ${entity.id || payment.razorpay_order_id} as Refunded`,
        });
        const refunded = mapPayment(await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [payment.id]));
        emitPaymentEvent("payment:refunded", {
          userId: payment.student_id,
          collegeId: payment.college_id,
          payload: { payment: refunded },
        });
      }
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
};

export const getMyPaymentHistory = async (req, res, next) => {
  try {
    const rows = await query(
      `${PAY_SELECT} WHERE p.student_id = ? ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json({
      razorpayConfigured: isRazorpayConfigured(),
      payments: rows.map(mapPayment),
    });
  } catch (err) {
    next(err);
  }
};

export const getPaymentStatusById = async (req, res, next) => {
  try {
    const row = await queryOne(`${PAY_SELECT} WHERE p.id = ? LIMIT 1`, [req.params.paymentId]);
    if (!row) throw new ApiError(404, "Payment transaction not found.");

    if (req.user.role === "student" && Number(row.student_id) !== Number(req.user.id)) {
      throw new ApiError(403, "You can only view your own payment transactions.");
    }
    if (
      req.user.role === "admin" &&
      Number(row.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Access denied for another college's transaction.");
    }

    const logs = await query(
      "SELECT id, event_type AS eventType, actor_role AS actorRole, details, created_at AS createdAt FROM payment_audit_logs WHERE payment_id = ? ORDER BY created_at DESC",
      [row.id]
    );

    res.json({
      payment: mapPayment(row),
      auditLogs: logs,
    });
  } catch (err) {
    next(err);
  }
};

export const getAdminTransactions = async (req, res, next) => {
  try {
    const collegeId =
      req.user.role === "super_admin"
        ? req.query?.collegeId
          ? Number(req.query.collegeId)
          : null
        : req.user.collegeId || 1;

    const search = String(req.query?.search || "").trim();
    const status = String(req.query?.status || "").trim();
    const eventId = req.query?.eventId ? Number(req.query.eventId) : null;
    const from = req.query?.from ? String(req.query.from).slice(0, 10) : null;
    const to = req.query?.to ? String(req.query.to).slice(0, 10) : null;

    const clauses = [];
    const params = [];

    if (collegeId) {
      clauses.push("p.college_id = ?");
      params.push(collegeId);
    }
    if (status && status !== "All") {
      clauses.push("p.payment_status = ?");
      params.push(status);
    }
    if (eventId) {
      clauses.push("p.event_id = ?");
      params.push(eventId);
    }
    if (from) {
      clauses.push("DATE(p.created_at) >= ?");
      params.push(from);
    }
    if (to) {
      clauses.push("DATE(p.created_at) <= ?");
      params.push(to);
    }
    if (search) {
      const like = `%${search}%`;
      clauses.push(
        "(u.full_name LIKE ? OR u.name LIKE ? OR u.usn LIKE ? OR p.razorpay_order_id LIKE ? OR p.razorpay_payment_id LIKE ? OR p.utr_number LIKE ?)"
      );
      params.push(like, like, like, like, like, like);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const cWhere = collegeId ? "WHERE college_id = ?" : "";
    const cParams = collegeId ? [collegeId] : [];

    const [transactions, statsRow, studentsRow, paidStudentsRow, eventRevenueRows, auditLogs] =
      await Promise.all([
        query(`${PAY_SELECT} ${whereSql} ORDER BY p.created_at DESC`, params),
        queryOne(
          `SELECT
             COALESCE(SUM(CASE WHEN payment_status = 'Paid' THEN amount ELSE 0 END), 0) AS totalRevenue,
             COALESCE(SUM(CASE WHEN payment_status = 'Paid' AND payment_type = 'event' THEN amount ELSE 0 END), 0) AS totalEventRevenue,
             COALESCE(SUM(CASE WHEN payment_status = 'Paid' AND payment_type = 'registration' THEN amount ELSE 0 END), 0) AS totalRegistrationRevenue,
             COUNT(CASE WHEN payment_status = 'Pending' THEN 1 END) AS pendingPayments,
             COUNT(CASE WHEN payment_status = 'Under Review' THEN 1 END) AS underReviewPayments,
             COUNT(CASE WHEN payment_status = 'Failed' THEN 1 END) AS failedPayments,
             COUNT(CASE WHEN payment_status = 'Refunded' THEN 1 END) AS refundedPayments,
             COUNT(CASE WHEN ai_risk_level IN ('Medium', 'High') OR payment_status = 'Under Review' THEN 1 END) AS flaggedAlertsCount,
             COUNT(CASE WHEN payment_status = 'Paid' THEN 1 END) AS paidTransactions
           FROM payments ${cWhere}`,
          cParams
        ),
        queryOne(
          `SELECT COUNT(*) AS cnt FROM users WHERE role = 'student' ${collegeId ? "AND college_id = ?" : ""}`,
          cParams
        ),
        queryOne(
          `SELECT COUNT(DISTINCT student_id) AS cnt FROM payments WHERE payment_status = 'Paid' ${collegeId ? "AND college_id = ?" : ""}`,
          cParams
        ),
        query(
          `SELECT e.id AS eventId, COALESCE(NULLIF(e.event_name, ''), e.name) AS eventName,
                  e.registration_fee AS fee,
                  COUNT(CASE WHEN p.payment_status = 'Paid' THEN 1 END) AS paidCount,
                  COALESCE(SUM(CASE WHEN p.payment_status = 'Paid' THEN p.amount ELSE 0 END), 0) AS revenue
           FROM events e
           LEFT JOIN payments p ON p.event_id = e.id
           ${collegeId ? "WHERE e.college_id = ?" : ""}
           GROUP BY e.id
           HAVING paidCount > 0 OR e.registration_fee > 0
           ORDER BY revenue DESC`,
          cParams
        ),
        query(
          `SELECT l.id, l.payment_id AS paymentId, l.event_type AS eventType, l.actor_role AS actorRole,
                  l.ip_address AS ipAddress, l.details, l.created_at AS createdAt
           FROM payment_audit_logs l
           ${collegeId ? "WHERE l.college_id = ?" : ""}
           ORDER BY l.created_at DESC LIMIT 25`,
          cParams
        ),
      ]);

    res.json({
      summary: {
        totalRegisteredStudents: Number(studentsRow?.cnt || 0),
        totalPaidStudents: Number(paidStudentsRow?.cnt || 0),
        pendingPayments: Number(statsRow?.pendingPayments || 0),
        underReviewPayments: Number(statsRow?.underReviewPayments || 0),
        failedPayments: Number(statsRow?.failedPayments || 0),
        refundedPayments: Number(statsRow?.refundedPayments || 0),
        flaggedAlertsCount: Number(statsRow?.flaggedAlertsCount || 0),
        paidTransactions: Number(statsRow?.paidTransactions || 0),
        totalRevenue: Number(statsRow?.totalRevenue || 0),
        totalEventRevenue: Number(statsRow?.totalEventRevenue || 0),
        totalRegistrationRevenue: Number(statsRow?.totalRegistrationRevenue || 0),
      },
      eventWiseRevenue: eventRevenueRows.map((r) => ({
        ...r,
        fee: Number(r.fee || 0),
        paidCount: Number(r.paidCount || 0),
        revenue: Number(r.revenue || 0),
      })),
      transactions: transactions.map(mapPayment),
      auditLogs,
    });
  } catch (err) {
    next(err);
  }
};

export const downloadPaymentReceipt = async (req, res, next) => {
  try {
    const p = await queryOne(`${PAY_SELECT} WHERE p.id = ? LIMIT 1`, [req.params.paymentId]);
    if (!p) throw new ApiError(404, "Payment transaction not found.");

    if (req.user.role === "student" && Number(p.student_id) !== Number(req.user.id)) {
      throw new ApiError(403, "You can only download your own payment receipts.");
    }
    if (
      req.user.role === "admin" &&
      Number(p.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Access denied for another college's receipt.");
    }

    const txId = p.razorpay_payment_id || p.utr_number || p.razorpay_order_id;
    const doc = new PDFDocument({ size: "A4", margin: 48 });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="KALARAVA-Receipt-${p.id}.pdf"`
    );
    doc.pipe(res);

    // Header Banner
    doc.rect(0, 0, doc.page.width, 110).fill("#2f239f");
    doc.fillColor("#f0c243").fontSize(24).font("Helvetica-Bold")
      .text("KALARAVA", 48, 30);
    doc.fillColor("#ffffff").fontSize(11).font("Helvetica")
      .text(p.college_name || "College Event Management System", 48, 60)
      .text("OFFICIAL PAYMENT RECEIPT", 48, 78);

    doc.fillColor("#171544").fontSize(14).font("Helvetica-Bold")
      .text(`Receipt #KLR-PAY-${String(p.id).padStart(5, "0")}`, 48, 134);
    doc.fillColor("#6c7186").fontSize(10).font("Helvetica")
      .text(`Generated on: ${new Date().toLocaleString("en-IN")}`, 48, 154);

    const rows = [
      ["Student Name", p.student_name],
      ["USN", p.student_usn || "N/A"],
      ["Email / Phone", `${p.student_email} · ${p.student_phone || "—"}`],
      ["Payment Type", p.payment_type === "registration" ? "Student Account Registration" : "Event Registration"],
      ["Event Name", p.event_name || "Campus Registration Fee"],
      ["Registration ID", p.registration_code || `STU-${p.student_id}`],
      ["Transaction ID", txId],
      ["Order Reference", p.razorpay_order_id],
      ["Payment Amount", `INR ${Number(p.amount).toFixed(2)} (${p.currency})`],
      ["Payment Method", p.payment_method || "Razorpay"],
      ["Payment Date", new Date(p.payment_date || p.created_at).toLocaleString("en-IN")],
      ["Payment Status", p.payment_status],
      ["Verified At", p.verified_at ? new Date(p.verified_at).toLocaleString("en-IN") : "Pending Verification"],
    ];

    let y = 190;
    for (const [label, val] of rows) {
      doc.rect(48, y, doc.page.width - 96, 28).fill(y % 56 === 0 ? "#f7f8fc" : "#ffffff");
      doc.fillColor("#555a70").fontSize(10).font("Helvetica-Bold").text(label, 60, y + 9);
      doc.fillColor("#171544").fontSize(10).font("Helvetica").text(String(val || "—"), 230, y + 9);
      y += 28;
    }

    doc.moveTo(48, y + 24).lineTo(doc.page.width - 48, y + 24).stroke("#e7e9f1");
    doc.fillColor("#7c8092").fontSize(9).font("Helvetica")
      .text("This is a system-generated receipt from KALARAVA. Payment status is verified server-side.", 48, y + 36, {
        align: "center",
      });

    doc.end();
  } catch (err) {
    next(err);
  }
};

export const getPaymentSettings = async (req, res, next) => {
  try {
    const collegeId = req.user?.collegeId || Number(req.query?.collegeId || 1);
    const settings = await queryOne(
      "SELECT * FROM payment_settings WHERE college_id = ? LIMIT 1",
      [collegeId]
    );

    res.json({
      studentRegistrationFee: Number(settings?.student_registration_fee || 0),
      adminPhone: settings?.admin_phone || process.env.ADMIN_PAYMENT_PHONE || "",
      upiId: settings?.upi_id || process.env.ADMIN_UPI_ID || "",
      accountName: settings?.account_name || process.env.ADMIN_PAYMENT_NAME || "KALARAVA Admin",
      instructions:
        settings?.instructions ||
        "Send the event fee via UPI/PhonePe/GPay to the admin number and enter your UTR / Transaction ID for verification.",
      qrCodeUrl: settings?.qr_code_url || "",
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
    const studentRegistrationFee = Math.max(0, Number(req.body?.studentRegistrationFee || 0));
    const collegeId = req.user.collegeId || 1;

    if (adminPhone && !isValidPhone(adminPhone)) {
      throw new ApiError(400, "Please provide a valid admin payment phone number.");
    }

    const existing = await queryOne(
      "SELECT qr_code_url FROM payment_settings WHERE college_id = ? LIMIT 1",
      [collegeId]
    );
    let qrCodeUrl = existing?.qr_code_url || "";
    if (req.file) {
      qrCodeUrl = `/uploads/${req.file.filename}`;
    } else if (String(req.body?.removeQrCode || "").toLowerCase() === "true") {
      qrCodeUrl = "";
    }

    await query(
      `INSERT INTO payment_settings (college_id, student_registration_fee, admin_phone, upi_id, account_name, instructions, qr_code_url, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         student_registration_fee = VALUES(student_registration_fee),
         admin_phone = VALUES(admin_phone),
         upi_id = VALUES(upi_id),
         account_name = VALUES(account_name),
         instructions = VALUES(instructions),
         qr_code_url = VALUES(qr_code_url),
         updated_by = VALUES(updated_by)`,
      [
        collegeId,
        studentRegistrationFee,
        adminPhone,
        upiId,
        accountName,
        instructions ||
          "Send the event fee via UPI/PhonePe/GPay to the admin number and enter your UTR / Transaction ID for verification.",
        qrCodeUrl,
        req.user.id,
      ]
    );

    const saved = await queryOne("SELECT * FROM payment_settings WHERE college_id = ?", [collegeId]);
    res.json({
      message: "Payment settings updated successfully.",
      settings: {
        studentRegistrationFee: Number(saved.student_registration_fee || 0),
        adminPhone: saved.admin_phone,
        upiId: saved.upi_id,
        accountName: saved.account_name,
        instructions: saved.instructions,
        qrCodeUrl: saved.qr_code_url || "",
      },
    });
  } catch (err) {
    next(err);
  }
};

const resolveStudentFeeContext = async ({ user, paymentType = "event", registrationId }) => {
  const collegeId = user.collegeId || 1;
  const settings = await queryOne(
    "SELECT admin_phone, upi_id, account_name, qr_code_url, student_registration_fee FROM payment_settings WHERE college_id = ? LIMIT 1",
    [collegeId]
  );

  if (paymentType === "registration") {
    if (user.paymentStatus === "Paid") {
      throw new ApiError(409, "Registration fee is already verified.");
    }
    const amountInRupees = Number(settings?.student_registration_fee || 0);
    if (amountInRupees <= 0) throw new ApiError(400, "Student registration fee is free.");
    return {
      collegeId,
      settings,
      targetType: "registration",
      amountInRupees,
      targetEventId: null,
      targetRegId: null,
      regCode: `STUREG-${user.id}`,
      label: "Student Registration Fee",
    };
  }

  if (!registrationId) throw new ApiError(400, "Registration ID is required.");
  const reg = await queryOne(
    `SELECT r.*, r.registration_fee AS computed_reg_fee,
            COALESCE(NULLIF(e.event_name, ''), e.name) AS event_name,
            e.registration_fee AS event_base_fee, e.team_fee_mode
     FROM registrations r JOIN events e ON e.id = r.event_id
     WHERE r.id = ? LIMIT 1`,
    [Number(registrationId)]
  );
  if (!reg) throw new ApiError(404, "Registration not found.");
  if (Number(reg.team_leader_id || reg.student_id) !== Number(user.id)) {
    throw new ApiError(403, "Only the Team Leader can complete payment for a team registration.");
  }
  if (reg.payment_status === "Paid") {
    throw new ApiError(409, "Payment is already verified for this registration.");
  }
  const baseFee = Number(reg.event_base_fee || 0);
  let memberCount = 0;
  try {
    const parsed = JSON.parse(reg.team_members || "[]");
    if (Array.isArray(parsed)) memberCount = parsed.length;
  } catch {
    memberCount = 0;
  }
  const amountInRupees =
    reg.participation_mode === "Team" && reg.team_fee_mode === "per_member"
      ? baseFee * (1 + memberCount)
      : Math.max(baseFee, Number(reg.computed_reg_fee || 0));
  if (amountInRupees <= 0) throw new ApiError(400, "This is a free event.");

  return {
    collegeId,
    settings,
    targetType: "event",
    amountInRupees,
    targetEventId: reg.event_id,
    targetRegId: reg.id,
    regCode: reg.registration_code || `REG-${reg.id}`,
    label: reg.event_name,
  };
};

export const createUpiIntent = async (req, res, next) => {
  try {
    const { registrationId, paymentType = "event", upiApp = "UPI QR / App" } = req.body || {};
    const ctx = await resolveStudentFeeContext({
      user: req.user,
      paymentType,
      registrationId,
    });

    const adminPhone = ctx.settings?.admin_phone || process.env.ADMIN_PAYMENT_PHONE || "";
    const upiId = ctx.settings?.upi_id || process.env.ADMIN_UPI_ID || "";
    const accountName = ctx.settings?.account_name || "KALARAVA Admin";
    const staticQrUrl = ctx.settings?.qr_code_url || "";
    if (!adminPhone && !upiId && !staticQrUrl) {
      throw new ApiError(400, "Admin UPI ID, phone number, or payment QR code is not configured yet.");
    }

    const orderRef = `KLRPAY-${ctx.regCode}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`.slice(0, 60);
    const vpa = upiId || "";
    const upiUri = vpa
      ? `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(accountName)}&tr=${encodeURIComponent(orderRef)}&tn=${encodeURIComponent(`KALARAVA ${ctx.label}`)}&am=${ctx.amountInRupees.toFixed(2)}&cu=INR`
      : "";
    const qrCodeDataUrl = upiUri ? await QRCode.toDataURL(upiUri, { width: 260, margin: 2 }) : "";

    const ai = analyzePaymentTransaction({
      expectedAmount: ctx.amountInRupees,
      isGatewayVerified: false,
    });

    const ins = await query(
      `INSERT INTO payments
        (student_id, event_id, registration_id, college_id, payment_type, razorpay_order_id, paid_to_phone, amount, currency, payment_status, payment_method, ai_risk_score, ai_risk_level, ai_decision, ai_flags, ai_summary, upi_qr_data_url, upi_intent_uri, payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', 'Pending', ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        req.user.id,
        ctx.targetEventId,
        ctx.targetRegId,
        ctx.collegeId,
        ctx.targetType,
        orderRef,
        adminPhone || vpa || "QR",
        ctx.amountInRupees,
        String(upiApp || "UPI QR / App").slice(0, 55),
        ai.riskScore,
        ai.riskLevel,
        ai.decision,
        JSON.stringify(ai.flags),
        ai.summary,
        qrCodeDataUrl,
        upiUri,
      ]
    );

    await logPaymentAudit({
      paymentId: ins.insertId,
      studentId: req.user.id,
      collegeId: ctx.collegeId,
      eventType: "UPI_INTENT_CREATED",
      req,
      details: `Generated unique UPI payment reference ${orderRef} for INR ${ctx.amountInRupees}`,
    });

    const created = await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [ins.insertId]);
    res.status(201).json({
      payment: mapPayment(created),
      upiUri,
      qrCodeDataUrl,
      staticQrUrl,
      adminPhone,
      upiId: vpa,
      accountName,
    });
  } catch (err) {
    next(err);
  }
};

export const submitUpiPayment = async (req, res, next) => {
  try {
    const {
      registrationId,
      paymentType = "event",
      reportedAmount,
      upiApp = "UPI (Admin Number)",
      paymentId: intentPaymentId,
    } = req.body || {};
    const utrNumber = String(req.body?.utrNumber || "").trim().toUpperCase();

    if (!utrNumber || utrNumber.length < 6) {
      throw new ApiError(400, "Enter a valid UPI / UTR Transaction ID (at least 6 characters).");
    }

    const ctx = await resolveStudentFeeContext({
      user: req.user,
      paymentType,
      registrationId,
    });
    const adminPhone = ctx.settings?.admin_phone || process.env.ADMIN_PAYMENT_PHONE || "";
    const hasAdminReceiver = Boolean(adminPhone || ctx.settings?.upi_id || ctx.settings?.qr_code_url);
    if (!hasAdminReceiver) {
      throw new ApiError(400, "Admin payment details or QR code are not configured yet.");
    }

    const dupUtr = await queryOne("SELECT id FROM payments WHERE utr_number = ? LIMIT 1", [utrNumber]);
    if (dupUtr) {
      const aiDup = analyzePaymentTransaction({
        utrNumber,
        expectedAmount: ctx.amountInRupees,
        duplicateTxFound: true,
      });
      await logPaymentAudit({
        paymentId: dupUtr.id,
        studentId: req.user.id,
        collegeId: ctx.collegeId,
        eventType: "AI_DUPLICATE_UTR_BLOCKED",
        req,
        details: `${aiDup.summary} (UTR: ${utrNumber})`,
      });
      throw new ApiError(409, "Duplicate transaction detected: this UTR / Transaction ID has already been submitted.");
    }

    const attemptRow = await queryOne(
      `SELECT COUNT(*) AS cnt FROM payments
       WHERE student_id = ? AND payment_status IN ('Pending', 'Under Review', 'Failed')
         AND created_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)`,
      [req.user.id]
    );

    const proofImageUrl = req.file ? `/uploads/${req.file.filename}` : "";
    const ai = analyzePaymentTransaction({
      utrNumber,
      expectedAmount: ctx.amountInRupees,
      reportedAmount: reportedAmount !== undefined && reportedAmount !== "" ? reportedAmount : null,
      duplicateTxFound: false,
      recentAttemptsCount: Number(attemptRow?.cnt || 0),
      hasProofImage: Boolean(req.file),
      isGatewayVerified: false,
    });

    const isSuspicious = ai.decision !== "Safe";
    const nextPaymentStatus = isSuspicious ? "Under Review" : "Pending";
    const payMethodLabel = String(upiApp || "UPI (Admin Number)").slice(0, 55);
    const paidToLabel = adminPhone || ctx.settings?.upi_id || "QR Code";

    let savedId = null;
    if (intentPaymentId) {
      const existingIntent = await queryOne(
        "SELECT id FROM payments WHERE id = ? AND student_id = ? AND payment_status = 'Pending' AND utr_number = '' LIMIT 1",
        [Number(intentPaymentId), req.user.id]
      );
      if (existingIntent) {
        await query(
          `UPDATE payments
           SET utr_number = ?, paid_to_phone = ?, payment_status = ?, payment_method = ?,
               ai_risk_score = ?, ai_risk_level = ?, ai_decision = ?, ai_flags = ?, ai_summary = ?,
               proof_image_url = COALESCE(NULLIF(?, ''), proof_image_url),
               payment_date = NOW()
           WHERE id = ?`,
          [
            utrNumber,
            paidToLabel,
            nextPaymentStatus,
            payMethodLabel,
            ai.riskScore,
            ai.riskLevel,
            ai.decision,
            JSON.stringify(ai.flags),
            ai.summary,
            proofImageUrl,
            existingIntent.id,
          ]
        );
        savedId = existingIntent.id;
      }
    }

    if (!savedId) {
      const ins = await query(
        `INSERT INTO payments
          (student_id, event_id, registration_id, college_id, payment_type, razorpay_order_id, utr_number, paid_to_phone, amount, currency, payment_status, payment_method, ai_risk_score, ai_risk_level, ai_decision, ai_flags, ai_summary, proof_image_url, payment_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          req.user.id,
          ctx.targetEventId,
          ctx.targetRegId,
          ctx.collegeId,
          ctx.targetType,
          `UPI-${utrNumber}`,
          utrNumber,
          paidToLabel,
          ctx.amountInRupees,
          nextPaymentStatus,
          payMethodLabel,
          ai.riskScore,
          ai.riskLevel,
          ai.decision,
          JSON.stringify(ai.flags),
          ai.summary,
          proofImageUrl,
        ]
      );
      savedId = ins.insertId;
    }

    if (ctx.targetRegId) {
      await query("UPDATE registrations SET payment_status = ? WHERE id = ?", [
        nextPaymentStatus,
        ctx.targetRegId,
      ]);
    }

    await logPaymentAudit({
      paymentId: savedId,
      studentId: req.user.id,
      collegeId: ctx.collegeId,
      eventType: isSuspicious ? "AI_FLAGGED_UNDER_REVIEW" : "UPI_SUBMITTED",
      req,
      details: `${isSuspicious ? `[AI Risk ${ai.riskScore}/100 - ${ai.riskLevel}] ` : ""}UTR ${utrNumber} (${payMethodLabel}) for INR ${ctx.amountInRupees}. ${ai.summary}`,
    });

    const admins = await query(
      "SELECT id FROM users WHERE role = 'admin' AND is_active = 1 AND college_id = ?",
      [ctx.collegeId]
    );
    if (admins.length) {
      const title = isSuspicious
        ? `AI Fraud Alert (Under Review): ${ctx.label}`
        : `Payment Verification Needed: ${ctx.label}`;
      const message = isSuspicious
        ? `${req.user.fullName} (${req.user.usn}) submitted UTR ${utrNumber} flagged as ${ai.riskLevel} Risk (${ai.riskScore}/100): ${ai.summary}`
        : `${req.user.fullName} (${req.user.usn}) submitted INR ${ctx.amountInRupees} (UTR: ${utrNumber}).`;
      const emitted = [];
      for (const a of admins) {
        const nr = await query(
          `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
           VALUES (?, ?, ?, ?, 'payment', ?)`,
          [a.id, ctx.collegeId, title, message, ctx.targetEventId]
        );
        emitted.push({
          _id: nr.insertId,
          recipient: a.id,
          title,
          message,
          type: "payment",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      emitNotificationToUsers(emitted);
    }

    const created = mapPayment(await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [savedId]));
    emitPaymentEvent(isSuspicious ? "payment:under_review" : "payment:pending", {
      userId: req.user.id,
      collegeId: ctx.collegeId,
      payload: { payment: created, ai },
    });

    res.status(201).json({
      message: isSuspicious
        ? "Payment placed UNDER REVIEW by AI Fraud Check. Admin verification is required."
        : "Payment reference submitted! Pending verified confirmation.",
      payment: created,
      aiAnalysis: ai,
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

    const payment = await queryOne("SELECT * FROM payments WHERE id = ? LIMIT 1", [req.params.id]);
    if (!payment) throw new ApiError(404, "Payment record not found.");

    if (
      req.user.role === "admin" &&
      Number(payment.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot verify payments from another college.");
    }

    // Security rule: never allow manual approval of Razorpay gateway transactions
    if (payment.payment_method === "Razorpay" || !payment.utr_number) {
      throw new ApiError(
        403,
        "Razorpay transactions cannot be manually approved; they require Razorpay signature or webhook verification."
      );
    }

    if (action === "approve") {
      const updated = await finalizePaymentSuccess({
        payment,
        method: payment.payment_method || "UPI (Admin Number)",
        source: "admin_upi",
        verifiedById: req.user.id,
      });
      await logPaymentAudit({
        paymentId: payment.id,
        studentId: payment.student_id,
        collegeId: payment.college_id,
        eventType: "UPI_APPROVED",
        req,
        details: `Admin verified & approved UTR ${payment.utr_number} (prior status: ${payment.payment_status})`,
      });
      return res.json({
        message: "UPI payment verified! Registration updated to Join Successful.",
        payment: updated,
      });
    }

    const failed = await markPaymentFailed({
      payment,
      reason: "Admin rejected UPI / UTR reference after review",
    });
    await logPaymentAudit({
      paymentId: payment.id,
      studentId: payment.student_id,
      collegeId: payment.college_id,
      eventType: "UPI_REJECTED",
      req,
      details: `Admin rejected UTR ${payment.utr_number}`,
    });

    res.json({
      message: "Payment rejected.",
      payment: failed,
    });
  } catch (err) {
    next(err);
  }
};

export const refundPayment = async (req, res, next) => {
  try {
    const payment = await queryOne("SELECT * FROM payments WHERE id = ? LIMIT 1", [req.params.id]);
    if (!payment) throw new ApiError(404, "Payment record not found.");

    if (
      req.user.role === "admin" &&
      Number(payment.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot refund payments from another college.");
    }
    if (payment.payment_status !== "Paid") {
      throw new ApiError(400, "Only verified Paid transactions can be marked as Refunded.");
    }

    await withTransaction(async (conn) => {
      await conn.execute(
        "UPDATE payments SET payment_status = 'Refunded', refunded_at = NOW(), verified_by = ? WHERE id = ?",
        [req.user.id, payment.id]
      );
      if (payment.payment_type === "registration") {
        await conn.execute("UPDATE users SET payment_status = 'Failed' WHERE id = ?", [
          payment.student_id,
        ]);
      } else if (payment.registration_id) {
        await conn.execute("UPDATE registrations SET payment_status = 'Refunded' WHERE id = ?", [
          payment.registration_id,
        ]);
      }
    });

    await logPaymentAudit({
      paymentId: payment.id,
      studentId: payment.student_id,
      collegeId: payment.college_id,
      eventType: "ADMIN_REFUNDED",
      req,
      details: `Admin marked transaction #${payment.id} as Refunded`,
    });

    const refunded = mapPayment(await queryOne(`${PAY_SELECT} WHERE p.id = ?`, [payment.id]));
    emitPaymentEvent("payment:refunded", {
      userId: payment.student_id,
      collegeId: payment.college_id,
      payload: { payment: refunded },
    });

    res.json({
      message: "Transaction marked as Refunded.",
      payment: refunded,
    });
  } catch (err) {
    next(err);
  }
};
