const contactModel = require("../models/contactModel")
const { clean } = require("../utills/spamGuard")

const createContactCtrl = async (req, res) => {
    try {
        const name = clean(req.body.name, 120), email = clean(req.body.email, 160), location = clean(req.body.location, 120);
        const message = clean(req.body.message, 4000), phone = clean(req.body.phone, 20);
        const topic = req.body.topic === "advertise" ? "advertise" : "contact";
        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !location || !message) {
            return res.status(400).json({
                success: false,
                message: "Please Provide all fields"
            })
        }
        const contact = await contactModel.create({ name, email, location, message, phone, topic });
        return res.status(201).json({
            success: true,
            message: "Contact created successfully!"
        })

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Error in creating contact "
        })
    }
}

module.exports = { createContactCtrl }