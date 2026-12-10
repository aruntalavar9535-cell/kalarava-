import { query } from "../config/db.js";
import { ApiError } from "../utils/validators.js";

const buildRuleBasedReply = (message, events, collegeName) => {
  const q = message.toLowerCase();

  if (/hello|hi\b|hey|namaste/.test(q)) {
    return `Hello! I'm the KALARAVA Smart Assistant for ${collegeName}. Ask me about upcoming events, registration steps, fees & payments, QR attendance, or PDF certificates!`;
  }

  if (/certificate|pdf|download/.test(q)) {
    return "Digital PDF Certificates are unlocked automatically once your QR attendance is scanned and marked 'Present' by the event admin. Go to Student Dashboard → My Certificates to download your PDF.";
  }

  if (/qr|attend|scan|pass/.test(q)) {
    return "Every event registration generates a unique QR Attendance Pass in 'My Events → My QR Codes'. Show your QR code at the event venue so the admin can scan and mark your attendance.";
  }

  if (/pay|fee|razorpay|upi|utr|price|cost/.test(q)) {
    const paid = events.filter((e) => Number(e.registration_fee) > 0);
    const feeList = paid.length
      ? paid.map((e) => `• ${e.event_name}: ₹${e.registration_fee}`).join("\n")
      : "All currently listed events are free!";
    return `For paid events, you can pay online via Razorpay Checkout OR transfer to the Admin Payment Number and submit your UPI/UTR Transaction ID on the Event Details page.\n\nCurrent paid events:\n${feeList}`;
  }

  if (/register|join|how to|rule|deadline/.test(q)) {
    return "To register: 1) Log in via Student Login (or Register with your USN & college). 2) Open Events and pick an event marked 'Registration Open'. 3) Click 'Join Event' before the deadline (one registration per student per event).";
  }

  // Match specific event by name or keyword
  const matched = events.find((e) =>
    q.includes(e.event_name.toLowerCase()) ||
    e.event_name.toLowerCase().split(/\s+/).some((w) => w.length > 3 && q.includes(w))
  );

  if (matched) {
    const d = new Date(matched.event_date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const seats = Math.max(0, Number(matched.max_participants) - Number(matched.registered_count));
    return `${matched.event_name} (${matched.category})\n• Date & Time: ${d} at ${matched.event_time}\n• Venue: ${matched.venue}\n• Fee: ${Number(matched.registration_fee) > 0 ? `₹${matched.registration_fee}` : "Free"}\n• Seats Left: ${seats}/${matched.max_participants}\n• Status: ${matched.status}`;
  }

  if (/upcoming|event|when|where|venue|date|time|schedule|list/.test(q)) {
    if (!events.length) return "There are no upcoming events published yet.";
    const lines = events.slice(0, 5).map((e) => {
      const d = new Date(e.event_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      return `• ${e.event_name} — ${d}, ${e.event_time} @ ${e.venue} (${Number(e.registration_fee) > 0 ? `₹${e.registration_fee}` : "Free"})`;
    });
    return `Here are upcoming events:\n${lines.join("\n")}`;
  }

  return "I can help with: upcoming events, event dates/venues, registration steps, payment & UPI info, QR attendance passes, and downloading certificates. Try asking: 'What events are upcoming?' or 'How do I get my certificate?'";
};

export const askChatbot = async (req, res, next) => {
  try {
    const message = String(req.body?.message || "").trim();
    if (!message) throw new ApiError(400, "Please enter a question.");

    const collegeId = req.user?.collegeId || 1;
    const events = await query(
      `SELECT e.event_name, e.category, e.event_date, e.event_time, e.venue,
              e.registration_fee, e.max_participants, e.registered_count, e.registration_deadline, e.status,
              c.college_name
       FROM events e
       LEFT JOIN colleges c ON c.id = e.college_id
       WHERE e.college_id = ? AND e.status != 'Cancelled'
       ORDER BY e.event_date ASC LIMIT 12`,
      [collegeId]
    );

    const collegeName = events[0]?.college_name || "Government Engineering College, Ramanagara";
    const eventContext = events
      .map(
        (e) =>
          `${e.event_name} (${e.category}): date ${String(e.event_date).slice(0, 10)}, time ${e.event_time}, venue ${e.venue}, fee INR ${e.registration_fee}, status ${e.status}, seats ${e.max_participants - e.registered_count}/${e.max_participants}`
      )
      .join("; ");

    const systemPrompt = `You are KALARAVA AI Assistant for ${collegeName}. Answer concisely (under 120 words) using ONLY these live campus events and standard KALARAVA rules (QR code attendance in My Events, PDF certificate unlocked after Present attendance, Razorpay/Admin UPI payment, one registration per event). Live events: ${eventContext || "None yet"}.`;

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openAiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemPrompt}\n\nStudent question: ${message}` }] }],
            }),
          }
        );
        if (resp.ok) {
          const json = await resp.json();
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return res.json({ reply: text.trim(), source: "gemini" });
        }
      } catch {
        // fallback cleanly
      }
    } else if (openAiKey) {
      try {
        const resp = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openAiKey}`,
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: message },
            ],
            max_tokens: 220,
          }),
        });
        if (resp.ok) {
          const json = await resp.json();
          const text = json?.choices?.[0]?.message?.content;
          if (text) return res.json({ reply: text.trim(), source: "openai" });
        }
      } catch {
        // fallback cleanly
      }
    }

    const reply = buildRuleBasedReply(message, events, collegeName);
    res.json({ reply, source: "smart-fallback" });
  } catch (err) {
    next(err);
  }
};
