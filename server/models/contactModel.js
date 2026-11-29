const mongoose = require("mongoose");

const contactSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },

        email: {
            type: String,
            required: true,
            trim: true,
        },

        location: {
            type: String,
            required: true,
            trim: true,
        },
        message: {
            type: String,
            required: true,
            trim: true,
        },
        phone: { type: String, trim: true },
        topic: { type: String, default: "contact" }, // contact | advertise

    },
    { timestamps: true }
);

module.exports = mongoose.model("Contact", contactSchema);