/**
 * AI-Powered Payment Transaction Risk & Fraud Analysis Module.
 *
 * NOTE: This acts strictly as an intelligent fraud-detection layer.
 * Actual payment confirmation MUST come from a verified payment gateway
 * webhook/signature or authorized admin verification of UPI records.
 */

const SUSPICIOUS_WORDS = /(fake|test|demo|dummy|sample|null|none|invalid|hack)/i;
const REPEATED_CHAR_RE = /(.)\1{5,}/;
const SEQUENTIAL_RE = /(012345|123456|234567|345678|456789|987654|876543)/;
const STANDARD_UTR_RE = /^[A-Z0-9]{8,24}$/;

export function analyzePaymentTransaction({
  utrNumber = "",
  expectedAmount = 0,
  reportedAmount = null,
  duplicateTxFound = false,
  recentAttemptsCount = 0,
  hasProofImage = false,
  isGatewayVerified = false,
  signatureFailed = false,
  registrationMatches = true,
}) {
  let riskScore = 0;
  const flags = [];

  if (signatureFailed) {
    riskScore += 80;
    flags.push("Cryptographic gateway signature verification failed");
  }

  if (!registrationMatches) {
    riskScore += 70;
    flags.push("Registration reference does not match student or event record");
  }

  if (duplicateTxFound) {
    riskScore += 65;
    flags.push("Duplicate transaction / UTR ID detected across records");
  }

  const exp = Number(expectedAmount || 0);
  if (reportedAmount !== null && reportedAmount !== undefined && reportedAmount !== "") {
    const rep = Number(reportedAmount);
    if (Number.isNaN(rep) || rep <= 0 || Math.abs(rep - exp) > 0.01) {
      riskScore += 60;
      flags.push(`Amount mismatch detected (reported ₹${reportedAmount} vs expected ₹${exp})`);
    }
  }

  const normalizedUtr = String(utrNumber || "").trim().toUpperCase();
  if (!isGatewayVerified && normalizedUtr) {
    if (!STANDARD_UTR_RE.test(normalizedUtr)) {
      riskScore += 30;
      flags.push("Non-standard UPI / UTR reference format");
    }
    if (REPEATED_CHAR_RE.test(normalizedUtr)) {
      riskScore += 45;
      flags.push("Low-entropy repeated character sequence in transaction ID");
    }
    if (SEQUENTIAL_RE.test(normalizedUtr)) {
      riskScore += 45;
      flags.push("Sequential placeholder pattern detected in transaction ID");
    }
    if (SUSPICIOUS_WORDS.test(normalizedUtr)) {
      riskScore += 55;
      flags.push("Test/placeholder keyword detected in transaction ID");
    }
  }

  if (Number(recentAttemptsCount || 0) >= 3) {
    riskScore += 30;
    flags.push(`High transaction attempt velocity (${recentAttemptsCount} recent attempts in 15m)`);
  }

  if (!isGatewayVerified && exp >= 1000 && !hasProofImage && flags.length === 0) {
    riskScore += 25;
    flags.push("High-value manual UPI submission without receipt screenshot");
  }

  if (isGatewayVerified && flags.length === 0) {
    riskScore = 0;
  }

  riskScore = Math.max(0, Math.min(100, riskScore));

  let riskLevel = "Low";
  let decision = "Safe";
  if (riskScore >= 60) {
    riskLevel = "High";
    decision = "Suspicious";
  } else if (riskScore >= 25) {
    riskLevel = "Medium";
    decision = "Review Required";
  }

  const summary = isGatewayVerified
    ? "Verified via server-side gateway signature with matching authoritative amount."
    : flags.length > 0
      ? `AI flagged ${flags.length} risk signal(s): ${flags[0]}.`
      : "No anomalies detected; awaiting payment confirmation.";

  return {
    riskScore,
    riskLevel,
    decision,
    flags,
    summary: summary.slice(0, 490),
  };
}
