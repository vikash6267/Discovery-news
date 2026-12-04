const express = require("express");
const router = express.Router();
const { auth, requireRole, ROLES } = require("../middleware/auth");
const c = require("../controllers/staff");
const k = require("../controllers/compliance");
const media = require("../controllers/media");
const { englishSlug } = require("../controllers/slug");

router.use(auth);

router.get("/me", requireRole(...ROLES.STAFF), c.me);
router.get("/stats", requireRole(...ROLES.STAFF), c.stats);

// news workflow
router.get("/news", requireRole(...ROLES.STAFF), c.listNews);
router.get("/news/:id", requireRole(...ROLES.STAFF), c.getNews);
router.put("/news/:id/approve", requireRole(...ROLES.EDITORIAL), c.approve);
router.put("/news/:id/reject", requireRole(...ROLES.EDITORIAL), c.reject);
router.put("/news/:id/unpublish", requireRole(...ROLES.EDITORIAL), c.unpublish);

// media library + tags (every staff role; edit / delete rules are inside the controller)
const S = requireRole(...ROLES.STAFF);
router.get("/media", S, media.list);
router.put("/media", S, media.save);
router.get("/media/usage", S, media.usage);
router.delete("/media", S, media.remove);
router.get("/tags/popular", S, media.popularTags);
router.get("/slug", S, englishSlug); // English link from a Hindi title

// staff accounts (master admin / sub admin)
router.get("/users", requireRole(...ROLES.MANAGE), c.listUsers);
router.post("/users", requireRole(...ROLES.MANAGE), c.createUser);
router.put("/users/:id", requireRole(...ROLES.MANAGE), c.updateUser);
router.delete("/users/:id", requireRole(...ROLES.MANAGE), c.deleteUser);

// compliance admin: grievances, policy pages, officer / SRB settings, monthly reports (master admin / sub admin)
const M = requireRole(...ROLES.MANAGE);
router.get("/grievances", M, k.listGrievances);
router.get("/grievance-stats", M, k.grievanceStats);
router.get("/grievances/:id", M, k.getGrievance);
router.put("/grievances/:id", M, k.updateGrievance);
router.get("/pages", M, k.listPages);
router.put("/pages/:slug", M, k.savePage);
router.get("/settings", M, k.getSettings);
router.put("/settings", M, k.saveSettings);
router.get("/reports", M, k.listReports);
router.post("/reports/generate", M, k.generateReport);
router.put("/reports/:month", M, k.saveReport);

module.exports = router;
