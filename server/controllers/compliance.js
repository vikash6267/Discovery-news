const { SitePage, SiteSettings, Counter, Grievance, ComplianceReport, GRIEVANCE_STATUSES } = require("../models/compliance");
const { clean, ipHash } = require("../utills/spamGuard");
const { sendAcknowledgement, sendDecision } = require("../utills/notify");

const SITE_URL = () => (process.env.SITE_URL || "https://www.mpupdate.com").replace(/\/$/, "");
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

// pages the admin can write; nothing is public until published
exports.PAGES = [
  ["about-us", "About Us"],
  ["editorial-policy", "Editorial Policy"],
  ["grievance-redressal-policy", "Grievance Redressal Policy"],
  ["terms-and-conditions", "Terms & Conditions"],
  ["copyright-policy", "Copyright Policy"],
  ["correction-retraction-policy", "Correction & Retraction Policy"],
  ["advertise-with-us", "Advertise With Us"],
];
const PAGE_SLUGS = exports.PAGES.map((p) => p[0]);
const TYPES = ["content", "copyright", "privacy", "correction", "other"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const settings = async () => (await SiteSettings.findOne({ key: "main" })) || (await SiteSettings.create({ key: "main" }));

/* ============================ PUBLIC ============================ */

// POST /public/grievances
exports.submitGrievance = async (req, res) => {
  try {
    const b = req.body || {};
    const name = clean(b.name, 120);
    const email = clean(b.email, 160).toLowerCase();
    const subject = clean(b.subject, 200);
    const description = clean(b.description, 5000);
    const phone = clean(b.phone, 20);
    const contentUrl = clean(b.contentUrl, 500);
    const type = TYPES.includes(b.type) ? b.type : "other";

    if (!name || !EMAIL.test(email) || !subject || description.length < 20) {
      return res.status(400).json({ success: false, message: "कृपया नाम, सही ईमेल, विषय और कम से कम 20 अक्षरों का विवरण भरें।" });
    }
    if (contentUrl && !/^https?:\/\//i.test(contentUrl)) {
      return res.status(400).json({ success: false, message: "खबर का लिंक http:// या https:// से शुरू होना चाहिए।" });
    }

    const year = new Date().getFullYear();
    const c = await Counter.findOneAndUpdate({ _id: `grievance-${year}` }, { $inc: { seq: 1 } }, { new: true, upsert: true });
    const reference = `MPU-GR-${year}-${String(c.seq).padStart(6, "0")}`;
    const now = new Date();

    const g = await Grievance.create({
      reference, name, email, phone, type, contentUrl, subject, description,
      status: "acknowledged",
      acknowledgedAt: now, // automatic acknowledgement (well within the 24-hour limit)
      ackDueAt: new Date(now.getTime() + 24 * HOUR),
      decisionDueAt: new Date(now.getTime() + 15 * DAY),
      history: [{ status: "acknowledged", publicNote: "आपकी शिकायत प्राप्त हो गई है और दर्ज कर ली गई है।", at: now }],
      ipHash: ipHash(req),
    });

    sendAcknowledgement(g, SITE_URL()).catch(() => {}); // e-mail is a bonus, never blocks the response
    res.status(201).json({
      success: true,
      reference: g.reference,
      receivedAt: g.createdAt,
      acknowledgedAt: g.acknowledgedAt,
      decisionDueAt: g.decisionDueAt,
      message: "आपकी शिकायत दर्ज हो गई है।",
    });
  } catch (e) {
    console.error("grievance submit:", e.message);
    res.status(500).json({ success: false, message: "शिकायत दर्ज नहीं हो पाई। कृपया दोबारा प्रयास करें।" });
  }
};

// POST /public/grievances/track  { reference, email }
exports.trackGrievance = async (req, res) => {
  const reference = clean(req.body?.reference, 40).toUpperCase();
  const email = clean(req.body?.email, 160).toLowerCase();
  const g = reference && email ? await Grievance.findOne({ reference, email }).lean() : null;
  if (!g) return res.status(404).json({ success: false, message: "इस संदर्भ संख्या और ईमेल से कोई शिकायत नहीं मिली।" });
  res.json({
    success: true,
    grievance: {
      reference: g.reference,
      subject: g.subject,
      type: g.type,
      status: g.status,
      receivedAt: g.createdAt,
      acknowledgedAt: g.acknowledgedAt,
      decisionDueAt: g.decisionDueAt,
      closedAt: g.closedAt,
      decision: g.decision,
      timeline: (g.history || []).filter((h) => h.publicNote).map((h) => ({ status: h.status, note: h.publicNote, at: h.at })),
    },
  });
};

// GET /public/pages/:slug  (published pages only)
exports.getPage = async (req, res) => {
  const p = await SitePage.findOne({ slug: req.params.slug, published: true }).select("slug title body updatedAt").lean();
  if (!p) return res.status(404).json({ success: false, message: "Page not available" });
  res.json({ success: true, page: p });
};

// GET /public/compliance  -> only VERIFIED blocks are returned
exports.getPublicCompliance = async (req, res) => {
  const s = (await settings()).toObject();
  const keep = (o) => (o && o.verified ? o : null);
  res.json({
    success: true,
    officer: keep(s.grievanceOfficer),
    srb: keep(s.srb),
    contact: keep(s.contactInfo),
  });
};

exports.listPublicReports = async (req, res) => {
  const reports = await ComplianceReport.find({ published: true }).sort({ month: -1 }).select("month title stats narrative publishedAt").lean();
  res.json({ success: true, reports });
};
exports.getPublicReport = async (req, res) => {
  const r = await ComplianceReport.findOne({ month: req.params.month, published: true }).lean();
  if (!r) return res.status(404).json({ success: false, message: "Report not available" });
  res.json({ success: true, report: r });
};

/* ============================ STAFF (Admin / SuperAdmin) ============================ */

const flags = (g) => {
  const now = Date.now();
  const open = !g.closedAt;
  return {
    decisionOverdue: open && now > new Date(g.decisionDueAt).getTime(),
    dueInHours: open ? Math.round((new Date(g.decisionDueAt).getTime() - now) / HOUR) : null,
  };
};

// GET /staff/grievances?status=open|all|<status>&q=&page=&limit=
exports.listGrievances = async (req, res) => {
  const { status = "open", q = "", page = 1, limit = 20 } = req.query;
  const f = {};
  if (status === "open") f.closedAt = { $exists: false };
  else if (status === "overdue") { f.closedAt = { $exists: false }; f.decisionDueAt = { $lt: new Date() }; }
  else if (status !== "all") f.status = status;
  if (q) {
    const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    f.$or = [{ reference: rx }, { name: rx }, { email: rx }, { subject: rx }];
  }
  const lim = Math.min(parseInt(limit) || 20, 100);
  const [items, total] = await Promise.all([
    Grievance.find(f).select("-ipHash -history").sort({ createdAt: -1 }).skip((Math.max(parseInt(page), 1) - 1) * lim).limit(lim).lean(),
    Grievance.countDocuments(f),
  ]);
  res.json({ success: true, total, grievances: items.map((g) => ({ ...g, ...flags(g) })) });
};

exports.grievanceStats = async (req, res) => {
  const now = new Date();
  const [total, open, overdue, resolved] = await Promise.all([
    Grievance.countDocuments(),
    Grievance.countDocuments({ closedAt: { $exists: false } }),
    Grievance.countDocuments({ closedAt: { $exists: false }, decisionDueAt: { $lt: now } }),
    Grievance.countDocuments({ status: "resolved" }),
  ]);
  res.json({ success: true, stats: { total, open, overdue, resolved } });
};

exports.getGrievance = async (req, res) => {
  const g = await Grievance.findById(req.params.id).select("-ipHash").populate("history.by", "name role").lean();
  if (!g) return res.status(404).json({ success: false, message: "Not found" });
  res.json({ success: true, grievance: { ...g, ...flags(g) } });
};

// PUT /staff/grievances/:id  { status, note, publicNote, decision }
exports.updateGrievance = async (req, res) => {
  const g = await Grievance.findById(req.params.id);
  if (!g) return res.status(404).json({ success: false, message: "Not found" });
  const { status, note = "", publicNote = "", decision } = req.body || {};
  if (status && !GRIEVANCE_STATUSES.includes(status)) return res.status(400).json({ success: false, message: "Invalid status" });

  const closing = status && ["resolved", "rejected"].includes(status) && !g.closedAt;
  if (status) g.status = status;
  if (typeof decision === "string") g.decision = clean(decision, 3000);
  if (closing) {
    if (!g.decision) return res.status(400).json({ success: false, message: "निस्तारण / अस्वीकृति का निर्णय (शिकायतकर्ता को दिखने वाला) लिखना ज़रूरी है।" });
    g.closedAt = new Date();
  }
  if (status && !["resolved", "rejected"].includes(status)) g.closedAt = undefined; // re-opened
  g.history.push({ status: g.status, note: clean(note, 2000), publicNote: clean(publicNote, 2000), by: req.account._id, at: new Date() });
  await g.save();
  if (closing) sendDecision(g, SITE_URL()).catch(() => {});
  res.json({ success: true, grievance: { ...g.toObject(), ipHash: undefined, ...flags(g) } });
};

// ---- pages
exports.listPages = async (req, res) => {
  const saved = await SitePage.find({ slug: { $in: PAGE_SLUGS } }).lean();
  res.json({ success: true, pages: exports.PAGES.map(([slug, title]) => saved.find((p) => p.slug === slug) || { slug, title, body: "", published: false }) });
};
exports.savePage = async (req, res) => {
  const slug = req.params.slug;
  if (!PAGE_SLUGS.includes(slug)) return res.status(404).json({ success: false, message: "Unknown page" });
  const { title, body = "", published = false } = req.body || {};
  if (published && !String(body).replace(/<[^>]*>/g, "").trim()) {
    return res.status(400).json({ success: false, message: "खाली पेज प्रकाशित नहीं हो सकता।" });
  }
  const p = await SitePage.findOneAndUpdate(
    { slug },
    { slug, title: clean(title, 120) || exports.PAGES.find((x) => x[0] === slug)[1], body: String(body).slice(0, 200000), published: !!published, updatedBy: req.account._id },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.json({ success: true, page: p });
};

// ---- settings (officer / SRB / contact)
exports.getSettings = async (req, res) => res.json({ success: true, settings: await settings() });
exports.saveSettings = async (req, res) => {
  const s = await settings();
  const b = req.body || {};
  const blocks = {
    grievanceOfficer: ["name", "designation", "email", "phone", "address"],
    srb: ["name", "contact", "website", "appealDetails", "membershipRef"],
    contactInfo: ["name", "designation", "organization", "email", "phone", "address"],
  };
  for (const [block, fields] of Object.entries(blocks)) {
    if (!b[block]) continue;
    for (const f of fields) if (typeof b[block][f] === "string") s[block][f] = clean(b[block][f], 500);
    if (typeof b[block].verified === "boolean") {
      if (b[block].verified) {
        // refuse to publish an empty / half-filled block
        const need = block === "grievanceOfficer" ? ["name", "designation", "email"] : block === "srb" ? ["name", "contact", "membershipRef"] : ["email"];
        const missing = need.filter((f) => !String(s[block][f] || "").trim());
        if (missing.length) return res.status(400).json({ success: false, message: `प्रकाशित करने से पहले ये भरें: ${missing.join(", ")}` });
      }
      s[block].verified = b[block].verified;
    }
  }
  s.updatedBy = req.account._id;
  await s.save();
  res.json({ success: true, settings: s });
};

// ---- monthly compliance reports
const monthRange = (month) => {
  const [y, m] = month.split("-").map(Number);
  return [new Date(Date.UTC(y, m - 1, 1)), new Date(Date.UTC(y, m, 1))];
};
async function computeStats(month) {
  const [from, to] = monthRange(month);
  const list = await Grievance.find({ createdAt: { $gte: from, $lt: to } }).lean();
  const byType = {};
  let ackOk = 0, days = 0, closedN = 0;
  for (const g of list) {
    byType[g.type] = (byType[g.type] || 0) + 1;
    if (g.acknowledgedAt && g.acknowledgedAt <= g.ackDueAt) ackOk++;
    if (g.closedAt) { closedN++; days += (g.closedAt - g.createdAt) / DAY; }
  }
  return {
    received: list.length,
    acknowledgedInTime: ackOk,
    resolved: list.filter((g) => g.status === "resolved").length,
    rejected: list.filter((g) => g.status === "rejected").length,
    escalated: list.filter((g) => g.status === "escalated").length,
    pending: list.filter((g) => !g.closedAt).length,
    avgResolutionDays: closedN ? Math.round((days / closedN) * 10) / 10 : 0,
    byType,
  };
}
exports.listReports = async (req, res) => res.json({ success: true, reports: await ComplianceReport.find().sort({ month: -1 }).lean() });
exports.generateReport = async (req, res) => {
  const month = String(req.body?.month || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ success: false, message: "month format: YYYY-MM" });
  const stats = await computeStats(month);
  const r = await ComplianceReport.findOneAndUpdate(
    { month },
    { $set: { stats, updatedBy: req.account._id }, $setOnInsert: { month, title: `Monthly Compliance Report – ${month}` } },
    { upsert: true, new: true }
  );
  res.json({ success: true, report: r });
};
exports.saveReport = async (req, res) => {
  const { title, narrative, published } = req.body || {};
  const r = await ComplianceReport.findOne({ month: req.params.month });
  if (!r) return res.status(404).json({ success: false, message: "पहले इस महीने की रिपोर्ट generate करें।" });
  if (typeof title === "string") r.title = clean(title, 160);
  if (typeof narrative === "string") r.narrative = String(narrative).slice(0, 20000);
  if (typeof published === "boolean") {
    r.stats = await computeStats(r.month); // numbers are refreshed at the moment of publishing
    r.published = published;
    r.publishedAt = published ? new Date() : undefined;
  }
  r.updatedBy = req.account._id;
  await r.save();
  res.json({ success: true, report: r });
};

// Express 4 does not catch errors thrown inside async handlers – without this one bad request could crash the API.
for (const key of Object.keys(exports)) {
  const fn = exports[key];
  if (typeof fn !== "function") continue;
  exports[key] = (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch((e) => {
      if (e && e.name === "CastError") return res.status(404).json({ success: false, message: "Not found" });
      console.error(`[compliance:${key}]`, e && e.message);
      if (!res.headersSent) res.status(500).json({ success: false, message: "Server error" });
    });
}
