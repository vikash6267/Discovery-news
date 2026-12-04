// Media library (like WordPress "Media"): one record per uploaded photo with its title, alt text, caption and description.
// Stored in the existing shared collection (see models/compliance.js – the Atlas cluster is at its collection limit).
const mongoose = require("mongoose");
const { scoped } = require("./compliance");

const mediaSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    key: { type: String, default: "" }, // S3 object key (empty for outside links)
    title: { type: String, default: "", trim: true },
    alt: { type: String, default: "", trim: true },
    caption: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },
    width: Number,
    height: Number,
    bytes: Number,
    mime: String,
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "auth" },
  },
  { timestamps: true }
);

module.exports = scoped("Media", mediaSchema, "media", ["url"]);
