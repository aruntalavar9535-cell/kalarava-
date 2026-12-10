export const EVENT_CATEGORIES = [
  "Technical Events",
  "Cultural Events",
  "Sports Events",
  "Workshops",
  "Seminars",
  "Other Events",
  "Technical",
  "Cultural",
  "Sports",
  "Academic",
];

export const EVENT_STATUSES = [
  "Upcoming",
  "Registration Open",
  "Registration Closed",
  "Completed",
  "Cancelled",
];

export const SPORT_TYPES = [
  "Cricket",
  "Football",
  "Basketball",
  "Volleyball",
  "Badminton",
  "Table Tennis",
  "Athletics",
  "Other",
];

export const MATCH_STATUSES = ["Upcoming", "Live", "Half Time", "Paused", "Completed"];

export const EVENT_PARTICIPATION_TYPES = ["Solo", "Team", "Both"];

const safeParseJsonArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const mapCollege = (c) =>
  !c
    ? null
    : {
        _id: c.id,
        id: c.id,
        collegeCode: c.college_code,
        collegeName: c.college_name,
        logoUrl: c.logo_url || "",
        city: c.city || "",
        address: c.address || "",
        contactEmail: c.contact_email || "",
        contactPhone: c.contact_phone || "",
        isActive: Boolean(c.is_active),
        createdAt: c.created_at,
      };

export const mapUser = (u) =>
  !u
    ? null
    : {
        _id: u.id,
        id: u.id,
        collegeId: u.college_id || 1,
        collegeName: u.college_name || "",
        collegeCode: u.college_code || "",
        fullName: u.full_name || u.name || "",
        usn: u.usn || "",
        email: u.email,
        role: u.role,
        department: u.department || "",
        semester: u.semester ?? null,
        phone: u.phone || "",
        profileImage: u.profile_image || "",
        teamName: u.team_name || "",
        teamLogo: u.team_logo || "",
        teamMembers: safeParseJsonArray(u.team_members),
        registrationStatus: u.registration_status || "Active",
        paymentStatus: u.payment_status || "Not Required",
        isActive: Boolean(u.is_active),
        createdAt: u.created_at,
      };

export const mapEvent = (e) =>
  !e
    ? null
    : {
        _id: e.id,
        id: e.id,
        collegeId: e.college_id || 1,
        collegeName: e.college_name || "",
        collegeCode: e.college_code || "",
        eventName: e.event_name || e.name || "",
        description: e.description,
        image: e.image || "",
        category: e.category,
        eventDate: e.event_date,
        eventTime: e.event_time || e.time_label || "10:00 AM",
        venue: e.venue,
        registrationFee: Number(e.registration_fee || 0),
        maxParticipants: Number(e.max_participants || e.capacity || 200),
        registeredCount: Number(e.registered_count || 0),
        registrationDeadline: e.registration_deadline,
        status: e.status,
        participationType: e.participation_type || "Both",
        soloAllowed: e.solo_allowed !== undefined ? Boolean(e.solo_allowed) : (e.participation_type || "Both") !== "Team",
        teamAllowed: e.team_allowed !== undefined ? Boolean(e.team_allowed) : (e.participation_type || "Both") !== "Solo",
        minTeamMembers: Number(e.min_team_members || 2),
        maxTeamMembers: Number(e.max_team_members || 5),
        teamFeeMode: e.team_fee_mode || "per_team",
        isPublic: Boolean(e.is_public ?? 1),
        avgRating: e.avg_rating !== undefined ? Number(Number(e.avg_rating).toFixed(1)) : undefined,
        reviewCount: e.review_count !== undefined ? Number(e.review_count) : undefined,
        createdBy: e.creator_name
          ? { _id: e.created_by, fullName: e.creator_name, email: e.creator_email || "" }
          : e.created_by,
        createdAt: e.created_at,
      };

export const mapRegistration = (r) =>
  !r
    ? null
    : {
        _id: r.id,
        id: r.id,
        registrationId: r.registration_code,
        collegeId: r.college_id || 1,
        registrationFee: Number(r.registration_fee || r.event_registration_fee || 0),
        participationMode:
          r.participation_mode ||
          (r.team_name || r.team_logo || safeParseJsonArray(r.team_members).length > 0 ? "Team" : "Solo"),
        teamLeaderId: r.team_leader_id || r.student_id,
        teamName: r.team_name || "",
        teamLogo: r.team_logo || "",
        teamMembers: safeParseJsonArray(r.team_members),
        qrToken: r.qr_token || "",
        qrCodeDataUrl: r.qr_code_data_url || "",
        registrationDate: r.registration_date,
        paymentStatus: r.payment_status,
        registrationStatus: r.registration_status,
        attendanceStatus: r.attendance_status,
        createdAt: r.created_at,
        student: r.student_name
          ? {
              _id: r.student_id,
              id: r.student_id,
              fullName: r.student_name,
              usn: r.student_usn || "",
              email: r.student_email || "",
              department: r.student_department || "",
              semester: r.student_semester ?? null,
              phone: r.student_phone || "",
            }
          : r.student_id,
        event: r.event_name
          ? {
              _id: r.event_id,
              id: r.event_id,
              eventName: r.event_name,
              category: r.event_category || "",
              eventDate: r.event_date,
              eventTime: r.event_time || "",
              venue: r.event_venue || "",
              registrationFee: Number(r.registration_fee || 0),
              status: r.event_status || "",
              participationType: r.event_participation_type || "Both",
              soloAllowed: r.event_solo_allowed !== undefined ? Boolean(r.event_solo_allowed) : (r.event_participation_type || "Both") !== "Team",
              teamAllowed: r.event_team_allowed !== undefined ? Boolean(r.event_team_allowed) : (r.event_participation_type || "Both") !== "Solo",
              minTeamMembers: Number(r.event_min_team_members || 2),
              maxTeamMembers: Number(r.event_max_team_members || 5),
              teamFeeMode: r.event_team_fee_mode || "per_team",
              collegeName: r.college_name || "",
            }
          : r.event_id,
      };

export const mapPayment = (p) =>
  !p
    ? null
    : {
        _id: p.id,
        id: p.id,
        collegeId: p.college_id || 1,
        paymentType: p.payment_type || "event",
        razorpayOrderId: p.razorpay_order_id,
        razorpayPaymentId: p.razorpay_payment_id || "",
        utrNumber: p.utr_number || "",
        paidToPhone: p.paid_to_phone || "",
        verificationSource: p.verification_source || "",
        failureReason: p.failure_reason || "",
        aiRiskScore: Number(p.ai_risk_score || 0),
        aiRiskLevel: p.ai_risk_level || "Low",
        aiDecision: p.ai_decision || "Safe",
        aiFlags: safeParseJsonArray(p.ai_flags),
        aiSummary: p.ai_summary || "",
        proofImageUrl: p.proof_image_url || "",
        upiQrDataUrl: p.upi_qr_data_url || "",
        upiIntentUri: p.upi_intent_uri || "",
        amount: Number(p.amount || 0),
        currency: p.currency || "INR",
        paymentStatus: p.payment_status,
        paymentMethod: p.payment_method || "Razorpay",
        paymentDate: p.payment_date || p.created_at,
        verifiedAt: p.verified_at || null,
        refundedAt: p.refunded_at || null,
        createdAt: p.created_at,
        student: p.student_name
          ? {
              _id: p.student_id,
              fullName: p.student_name,
              usn: p.student_usn || "",
              email: p.student_email || "",
              phone: p.student_phone || "",
              department: p.student_department || "",
            }
          : p.student_id,
        event: p.event_name
          ? {
              _id: p.event_id,
              eventName: p.event_name,
              category: p.event_category || "",
              eventDate: p.event_date,
              venue: p.event_venue || "",
            }
          : p.event_id,
        registration: p.registration_code
          ? {
              _id: p.registration_id,
              registrationId: p.registration_code,
              registrationStatus: p.registration_status || "",
              qrCodeDataUrl: p.reg_qr_code_data_url || "",
            }
          : p.registration_id,
      };

export const mapNotification = (n) =>
  !n
    ? null
    : {
        _id: n.id,
        id: n.id,
        recipient: n.recipient_id,
        collegeId: n.college_id || 1,
        title: n.title,
        message: n.message,
        type: n.type,
        relatedEvent: n.event_name
          ? { _id: n.related_event_id, eventName: n.event_name, eventDate: n.event_date, venue: n.event_venue }
          : n.related_event_id,
        isRead: Boolean(n.is_read),
        createdAt: n.created_at,
      };

export const mapSportsScore = (s) =>
  !s
    ? null
    : {
        _id: s.id,
        id: s.id,
        collegeId: s.college_id || 1,
        sportType: s.sport_type,
        matchTitle: s.match_title,
        teamA: s.team_a,
        teamB: s.team_b,
        scoreA: s.score_a,
        scoreB: s.score_b,
        periodLabel: s.period_label,
        matchStatus: s.match_status,
        summary: s.summary || "",
        winner: s.winner || "",
        updatedAt: s.updated_at,
        event: s.event_name
          ? { _id: s.event_id, eventName: s.event_name, venue: s.event_venue, eventDate: s.event_date }
          : null,
      };
