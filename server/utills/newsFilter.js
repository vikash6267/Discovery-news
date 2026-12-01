// News visible to the public: approved ones, plus legacy documents (no `status` field)
// that were never switched off.
// A story whose publish time is still in the future (scheduled) is hidden until that moment.
const PUBLIC_NEWS = {
  $or: [{ status: "approved" }, { status: { $exists: false }, active: { $ne: false } }],
  $expr: { $lte: [{ $ifNull: ["$publish", new Date(0)] }, "$$NOW"] },
};

module.exports = { PUBLIC_NEWS };
