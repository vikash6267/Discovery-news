const express = require("express")
const { createContactCtrl } = require("../controllers/contactCtrl")
const router = express.Router()
const { spamGuard, limiter } = require("../utills/spamGuard")


router.post("/create", limiter(10), spamGuard, createContactCtrl)



module.exports = router