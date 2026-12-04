// News visible to the public: approved ones, plus legacy documents (no `status` field)
// that were never switched off.
// A story whose publish time is still in the future (scheduled) is hidden until that moment.
// 2 minutes of slack: the API server's clock can be a little ahead of the database clock, and a story
// published "now" must never be hidden for those few seconds.
const PUBLIC_NEWS = {
  $or: [{ status: "approved" }, { status: { $exists: false }, active: { $ne: false } }],
  $expr: { $lte: [{ $ifNull: ["$publish", new Date(0)] }, { $add: ["$$NOW", 120000] }] },
};

module.exports = { PUBLIC_NEWS };
