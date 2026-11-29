// Spam protection for public forms (contact, advertise, grievance) – no third-party service needed.
//   1. honeypot   : a hidden field that people never fill but bots do
//   2. time trap  : the form must have been open for a few seconds (bots submit instantly)
//   3. link limit : a message stuffed with links is spam
//   4. rate limit : only a few submissions per IP per hour
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");

const MIN_FILL_MS = 3000;
const MAX_FORM_AGE_MS = 6 * 60 * 60 * 1000;

const limiter = (max, windowMs = 60 * 60 * 1000) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skipFailedRequests: true, // rejected / invalid submissions do not use up the visitor's quota
    message: { success: false, message: "बहुत ज़्यादा अनुरोध। कृपया कुछ देर बाद पुनः प्रयास करें।" },
  });

const clean = (v, max) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);

/** Express middleware. Rejects bots with a generic message (never tells them which check failed). */
const spamGuard = (req, res, next) => {
  const b = req.body || {};
  const fail = () => res.status(400).json({ success: false, message: "अनुरोध जाँच में विफल रहा। कृपया पेज रीफ्रेश करके दोबारा भेजें।" });

  if (b.hp_field) return fail(); // honeypot filled
  const started = Number(b.startedAt);
  const age = Date.now() - started;
  if (!started || age < MIN_FILL_MS || age > MAX_FORM_AGE_MS) return fail();

  const text = `${b.description || ""} ${b.message || ""} ${b.subject || ""}`;
  const links = (text.match(/https?:\/\/|www\./gi) || []).length;
  if (links > 3) return fail();
  next();
};

const ipHash = (req) =>
  crypto.createHash("sha256").update(`${req.ip}|${process.env.JWT_SECRET || "mpupdate"}`).digest("hex").slice(0, 24);

module.exports = { spamGuard, limiter, clean, ipHash };
