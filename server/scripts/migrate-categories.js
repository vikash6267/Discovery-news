/**
 * Idempotent category migration:
 *  1. Ensures "मध्यप्रदेश" (state-wide MP category) exists and is active.
 *  2. Moves any news from "इंटरनेशनल खबर" into "विदेश" and removes "इंटरनेशनल खबर".
 *  3. Ensures "सरकारी नौकरी" category exists and is active.
 *
 *   cd server && node scripts/migrate-categories.js
 */
require("dotenv").config();
const mongoose = require("mongoose");
const Category = require("../models/category");
const News = require("../models/newsModel");

(async () => {
  if (!process.env.MONGODB_URL) throw new Error("MONGODB_URL missing in .env");
  await mongoose.connect(process.env.MONGODB_URL);
  console.log("DB:", mongoose.connection.name);

  // 1. Ensure मध्यप्रदेश
  let mp = await Category.findOne({ name: { $in: ["मध्यप्रदेश", "मध्य प्रदेश"] } });
  if (!mp) {
    mp = await Category.create({ name: "मध्यप्रदेश", description: "मध्यप्रदेश की प्रदेश स्तरीय खबरें", kind: "topic", active: true });
    console.log("Created category: मध्यप्रदेश", mp._id);
  } else {
    mp.active = true;
    await mp.save();
    console.log("Verified category:", mp.name, mp._id);
  }

  // 2. Merge इंटरनेशनल खबर -> विदेश and remove इंटरनेशनल खबर
  const videsh = await Category.findOne({ name: "विदेश" });
  const intl = await Category.findOne({ name: "इंटरनेशनल खबर" });
  if (intl) {
    if (videsh) {
      const moved = await News.updateMany({ category: intl._id }, { $set: { category: videsh._id } });
      await News.updateMany({ extraCategories: intl._id }, { $pull: { extraCategories: intl._id } });
      if (intl.news?.length) {
        await Category.updateOne({ _id: videsh._id }, { $addToSet: { news: { $each: intl.news } } });
      }
      console.log(`Moved ${moved.modifiedCount} stories from इंटरनेशनल खबर -> विदेश`);
    }
    await Category.deleteOne({ _id: intl._id });
    console.log("Deleted category: इंटरनेशनल खबर");
  } else {
    console.log("इंटरनेशनल खबर already removed");
  }

  // 3. Ensure सरकारी नौकरी
  let naukri = await Category.findOne({ name: "सरकारी नौकरी" });
  if (!naukri) {
    naukri = await Category.create({ name: "सरकारी नौकरी", description: "सरकारी नौकरी, भर्ती और परीक्षा से जुड़ी खबरें", kind: "topic", active: true });
    console.log("Created category: सरकारी नौकरी", naukri._id);
  } else {
    naukri.active = true;
    await naukri.save();
    console.log("Verified category: सरकारी नौकरी", naukri._id);
  }

  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
