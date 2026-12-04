// Media library API (WordPress-style): list / search / filter by month, edit details, see where a photo is used, delete.
// The library shows every photo uploaded through the admin panel PLUS every photo already used in a story
// (older stories were saved before the library existed), so nothing has to be imported by hand.
const Media = require("../models/media");
const News = require("../models/newsModel");
const { deleteImage } = require("../config/imageUploader");

const EDITORIAL = ["SuperAdmin", "Admin", "Editor"];
const MANAGE = ["SuperAdmin", "Admin"];
const DEAD = /res\.cloudinary\.com\/dsvotvxhq\//; // the old, switched-off image host
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clean = (v, n) => String(v || "").trim().slice(0, n);
const monthOf = (d) => new Date(d).toISOString().slice(0, 7);
const baseName = (url) => decodeURIComponent(String(url).split("?")[0].split("/").pop() || "photo").replace(/\.[a-z0-9]+$/i, "");

// photos that so far exist only inside stories
async function storyPhotos() {
  const rows = await News.aggregate([
    { $match: { "images.0": { $exists: true } } },
    { $project: { images: 1, title: 1, createdAt: 1, publish: 1, submittedBy: 1, author: 1 } },
    { $unwind: "$images" },
    { $sort: { createdAt: 1 } },
    {
      $group: {
        _id: "$images.url",
        title: { $first: "$title" },
        alt: { $first: "$images.alt" },
        caption: { $first: "$images.caption" },
        width: { $first: "$images.width" },
        height: { $first: "$images.height" },
        key: { $first: "$images.public_id" },
        createdAt: { $first: { $ifNull: ["$createdAt", "$publish"] } },
        uploadedBy: { $first: { $ifNull: ["$submittedBy", "$author"] } },
      },
    },
  ]);
  return rows
    .filter((r) => r._id && /^https?:\/\//.test(r._id) && !DEAD.test(r._id))
    .map((r) => ({
      url: r._id,
      key: r.key && r.key !== "external" ? r.key : "",
      title: r.title || baseName(r._id),
      alt: r.alt || "",
      caption: r.caption || "",
      description: "",
      width: r.width,
      height: r.height,
      createdAt: r.createdAt,
      uploadedBy: r.uploadedBy,
      fromStory: true,
    }));
}

// GET /staff/media?q=&month=YYYY-MM&mine=1&page=1&limit=60
exports.list = async (req, res) => {
  try {
    const { q = "", month = "", mine = "", page = 1, limit = 60 } = req.query;
    const [saved, fromStories] = await Promise.all([Media.find({}).lean(), storyPhotos()]);
    const known = new Set(saved.map((m) => m.url));
    let all = [...saved.map((m) => ({ ...m, id: String(m._id) })), ...fromStories.filter((s) => !known.has(s.url))];
    all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const months = [...new Set(all.filter((m) => m.createdAt).map((m) => monthOf(m.createdAt)))];
    if (mine) all = all.filter((m) => String(m.uploadedBy) === String(req.account._id));
    if (month) all = all.filter((m) => m.createdAt && monthOf(m.createdAt) === month);
    if (q) {
      const rx = new RegExp(esc(q), "i");
      all = all.filter((m) => rx.test(m.title) || rx.test(m.alt) || rx.test(m.caption) || rx.test(m.description) || rx.test(m.url));
    }
    const lim = Math.min(parseInt(limit) || 60, 200);
    const p = Math.max(parseInt(page) || 1, 1);
    res.json({ success: true, total: all.length, months, items: all.slice((p - 1) * lim, p * lim) });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

// called by the upload route: every new upload gets a library record
exports.record = (img, file, account) =>
  Media.create({
    url: img.url,
    key: img.public_id,
    title: baseName(file?.name || img.url).slice(0, 150),
    width: img.width,
    height: img.height,
    bytes: img.bytes,
    mime: img.mime,
    uploadedBy: account?._id,
  }).catch(() => null); // never fail an upload because of the library

const canEdit = (me, item) => EDITORIAL.includes(me.role) || String(item?.uploadedBy || "") === String(me._id);

// PUT /staff/media  { url, title, alt, caption, description }  (creates the record for photos that came from stories)
exports.save = async (req, res) => {
  try {
    const url = clean(req.body.url, 1000);
    if (!/^https?:\/\//.test(url)) return res.status(400).json({ success: false, message: "Photo link missing" });
    let item = await Media.findOne({ url });
    if (!item) {
      const story = (await storyPhotos()).find((s) => s.url === url);
      if (!story) return res.status(404).json({ success: false, message: "Photo not found" });
      item = new Media({ url, key: story.key, width: story.width, height: story.height, uploadedBy: story.uploadedBy, title: story.title });
      item.createdAt = story.createdAt;
    }
    if (!canEdit(req.account, item)) return res.status(403).json({ success: false, message: "आप सिर्फ अपनी अपलोड की हुई फोटो बदल सकते हैं" });
    for (const [k, n] of [["title", 150], ["alt", 200], ["caption", 300], ["description", 1000]]) {
      if (req.body[k] !== undefined) item[k] = clean(req.body[k], n);
    }
    await item.save();
    res.json({ success: true, item: { ...item.toObject(), id: String(item._id) } });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

// stories that use the photo (as story photo or inside the text)
const usage = (url) =>
  News.find({ $or: [{ "images.url": url }, { description: { $regex: esc(url) } }] })
    .select("title slug status publish")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

// GET /staff/media/usage?url=
exports.usage = async (req, res) => {
  try {
    res.json({ success: true, stories: await usage(String(req.query.url || "")) });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

// DELETE /staff/media?url=   (only when no story uses it; admins, or the person who uploaded it)
exports.remove = async (req, res) => {
  try {
    const url = String(req.query.url || "");
    const item = await Media.findOne({ url });
    const me = req.account;
    if (!item && !MANAGE.includes(me.role)) return res.status(403).json({ success: false, message: "Not allowed" });
    if (item && !MANAGE.includes(me.role) && String(item.uploadedBy) !== String(me._id)) {
      return res.status(403).json({ success: false, message: "आप सिर्फ अपनी अपलोड की हुई फोटो हटा सकते हैं" });
    }
    const used = await usage(url);
    if (used.length) {
      return res.status(409).json({ success: false, message: `यह फोटो ${used.length} खबर(ों) में लगी है – पहले वहाँ से हटाएँ`, stories: used });
    }
    if (item?.key) await deleteImage(item.key).catch(() => null);
    if (item) await Media.deleteOne({ _id: item._id });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

// GET /staff/tags/popular -> most used tags (for "सबसे ज़्यादा इस्तेमाल हुए टैग")
exports.popularTags = async (req, res) => {
  try {
    const rows = await News.aggregate([
      { $match: { "tag.0": { $exists: true } } },
      { $unwind: "$tag" },
      { $match: { tag: { $nin: ["", "demo", "draft"] } } },
      { $group: { _id: "$tag", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 60 },
    ]);
    res.json({ success: true, tags: rows.map((r) => ({ tag: r._id, count: r.n })) });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};
