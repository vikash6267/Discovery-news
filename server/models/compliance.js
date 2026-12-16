// Models for the legal / compliance area: policy pages, publisher settings, grievances, monthly reports.
const mongoose = require("mongoose");
const { Schema } = mongoose;

// WHERE THE DATA LIVES
// The shared MongoDB Atlas cluster is at its hard limit of 500 collections, so MongoDB refuses to create new ones
// ("cannot create a new collection -- already using 500 collections of 500").  All compliance data therefore lives
// inside one EXISTING collection (default: "contacts") and every document carries a `docType` so the models never
// see each other's documents.  When the project moves to a cluster without that limit, set COMPLIANCE_COLLECTION
// (or give each model its own collection) – no other code changes are needed.
const COLLECTION = process.env.COMPLIANCE_COLLECTION || "contacts";

function scoped(name, schema, docType, uniqueIndexes = []) {
  schema.add({ docType: { type: String, default: docType, index: true } });
  for (const field of uniqueIndexes) schema.index({ [field]: 1 }, { unique: true, partialFilterExpression: { docType } });
  for (const hook of ["find", "findOne", "findOneAndUpdate", "findOneAndDelete", "countDocuments", "updateOne", "updateMany", "deleteOne", "deleteMany"]) {
    schema.pre(hook, function () { this.where({ docType }); });
  }
  schema.pre("aggregate", function () { this.pipeline().unshift({ $match: { docType } }); });
  return mongoose.model(name, schema, COLLECTION);
}

// ---- policy / about pages (content is written + published from the admin panel) -----------------
const sitePageSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, default: "" }, // HTML from the editor
    published: { type: Boolean, default: false }, // nothing is public until an admin publishes it
    updatedBy: { type: Schema.Types.ObjectId, ref: "auth" },
  },
  { timestamps: true }
);

// ---- publisher settings: Grievance Officer, SRB, contact info (singleton) -------------------------
// Every block carries its own `verified` flag. Nothing is shown on the website until it is verified.
const settingsSchema = new Schema(
  {
    key: { type: String, default: "main" },
    grievanceOfficer: {
      name: { type: String, default: "" },
      designation: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
      address: { type: String, default: "" },
      verified: { type: Boolean, default: false },
    },
    srb: {
      name: { type: String, default: "" },
      contact: { type: String, default: "" },
      website: { type: String, default: "" },
      appealDetails: { type: String, default: "" },
      membershipRef: { type: String, default: "" },
      verified: { type: Boolean, default: false },
    },
    contactInfo: {
      name: { type: String, default: "" },
      designation: { type: String, default: "" },
      organization: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
      address: { type: String, default: "" },
      verified: { type: Boolean, default: false },
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: "auth" },
  },
  { timestamps: true }
);

// ---- running number for grievance references -------------------------------------------------------
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

// ---- grievances ----------------------------------------------------------------------------------
const STATUSES = ["acknowledged", "in_review", "resolved", "rejected", "escalated"];
const grievanceSchema = new Schema(
  {
    reference: { type: String }, // MPU-GR-2026-000123
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 20 },
    type: { type: String, default: "other", maxlength: 40 }, // content / copyright / privacy / correction / other
    contentUrl: { type: String, trim: true, maxlength: 500 }, // link of the story the complaint is about
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },

    status: { type: String, enum: STATUSES, default: "acknowledged" },
    acknowledgedAt: Date, // set automatically when the complaint is received
    ackDueAt: Date, // received + 24 hours
    decisionDueAt: Date, // received + 15 days
    closedAt: Date,
    decision: { type: String, default: "" }, // text shown to the complainant when closed

    history: [
      {
        status: String,
        note: String, // internal note
        publicNote: String, // visible to the complainant on the tracking page
        by: { type: Schema.Types.ObjectId, ref: "auth" },
        at: { type: Date, default: Date.now },
      },
    ],
    ipHash: String, // only a hash of the IP is kept (abuse control), never the address itself
  },
  { timestamps: true }
);

// ---- monthly compliance reports ------------------------------------------------------------------
const reportSchema = new Schema(
  {
    month: { type: String, required: true }, // "2026-11"
    title: { type: String, default: "" },
    stats: {
      received: { type: Number, default: 0 },
      acknowledgedInTime: { type: Number, default: 0 },
      resolved: { type: Number, default: 0 },
      rejected: { type: Number, default: 0 },
      escalated: { type: Number, default: 0 },
      pending: { type: Number, default: 0 },
      avgResolutionDays: { type: Number, default: 0 },
      byType: { type: Map, of: Number, default: {} },
    },
    narrative: { type: String, default: "" }, // editable summary written by the compliance team
    published: { type: Boolean, default: false },
    publishedAt: Date,
    updatedBy: { type: Schema.Types.ObjectId, ref: "auth" },
  },
  { timestamps: true }
);

module.exports = {
  scoped, // also used by models/media.js
  SitePage: scoped("SitePage", sitePageSchema, "page", ["slug"]),
  SiteSettings: scoped("SiteSettings", settingsSchema, "settings", ["key"]),
  Counter: scoped("Counter", counterSchema, "counter"),
  Grievance: scoped("Grievance", grievanceSchema, "grievance", ["reference"]),
  ComplianceReport: scoped("ComplianceReport", reportSchema, "report", ["month"]),
  GRIEVANCE_STATUSES: STATUSES,
};
