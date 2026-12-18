// controllers/newsController.js
const News = require('../models/newsModel')
const Category = require('../models/category');
const SubCategory = require('../models/subCategory');
const Notification = require("../models/notification")
const User = require("../models/authModel")
const { PUBLIC_NEWS } = require("../utills/newsFilter")

const EDITORIAL = ["SuperAdmin", "Admin", "Editor"];

// SEO block from the admin form: trims, strips HTML, limits lengths, keeps only real http(s) links.
const parseSeo = (raw) => {
  let s = raw;
  if (typeof s === "string") { try { s = JSON.parse(s); } catch { s = {}; } }
  s = s || {};
  const str = (v, n) => String(v || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, n);
  const url = (v) => (/^https?:\/\//i.test(String(v || "").trim()) ? str(v, 500) : "");
  const kw = (Array.isArray(s.keywords) ? s.keywords : String(s.keywords || "").split(","))
    .map((k) => str(k, 60)).filter(Boolean);
  return {
    title: str(s.title, 70),
    description: str(s.description, 200),
    focusKeyword: str(s.focusKeyword, 60),
    keywords: [...new Set(kw)].slice(0, 15),
    canonical: url(s.canonical),
    ogImage: url(s.ogImage),
    noindex: !!s.noindex,
  };
};
// Draft = "save for later": needs only a title + category, everything else gets a harmless default.
const prepareDraft = (b) => {
  b.slug = b.slug || `draft-${Date.now().toString(36)}`;
  b.location = b.location || "-";
  b.language = b.language || "Hindi";
  b.type = b.type || "recent-news";
  b.description = b.description || "<p></p>";
  b.images = b.images || "[]";
  b.tag = b.tag || JSON.stringify(["draft"]);
  if (JSON.parse(b.tag).length === 0) b.tag = JSON.stringify(["draft"]);
};
const parsePublishAt = (v) => {
  const d = v ? new Date(v) : null;
  return d && !isNaN(d.getTime()) ? d : null;
};

// Clean link text; if another story already uses it, add -2, -3 ... (so saving never fails on a duplicate).
const uniqueSlug = async (raw, excludeId) => {
  let base = String(raw || "").trim().replace(/\s+/g, "-").replace(/[\/?#%&"'<>\\]+/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "news";
  let candidate = base;
  for (let i = 2; i < 200; i++) {
    const clash = await News.exists({ slug: candidate, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (!clash) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${Date.now().toString(36)}`;
};

// Photos: keep only the known fields (caption / alt are trimmed, size kept when known).
const cleanImages = (raw) => {
  const list = typeof raw === "string" ? JSON.parse(raw || "[]") : raw || [];
  return (Array.isArray(list) ? list : [])
    .filter((im) => im && typeof im.url === "string" && /^https?:\/\//.test(im.url))
    .slice(0, 40)
    .map((im) => ({
      url: im.url,
      public_id: String(im.public_id || ""),
      caption: String(im.caption || "").trim().slice(0, 300),
      alt: String(im.alt || "").trim().slice(0, 200),
      ...(Number(im.width) > 0 ? { width: Number(im.width), height: Number(im.height) || undefined } : {}),
    }));
};

// Function to validate category ID
const validateCategory = async (categoryId) => {
  return await Category.exists({ _id: categoryId });
};

// Function to validate subcategory ID
const validateSubCategory = async (subcategoryId) => {
  return await SubCategory.exists({ _id: subcategoryId });
};

// Function to check if all required fields are present
const validateRequiredFields = (req) => {
  const {
    title,
    // subtitle,
    location,
    category,
    type,
    description,
    language,
    images,

    slug

  } = req.body;

  console.log(req.body)


  if (!type || !title || !language || !location || !category || !description || !images || !slug) {
    return false;
  }
  return true;
};

// Create a new news article
const createNews = async (req, res) => {
  if (!req.body.slug && req.body.title) req.body.slug = "news";
  const isDraft = req.body.saveAs === "draft";
  if (isDraft) {
    if (!req.body.title || !req.body.category) {
      return res.status(400).json({ success: false, message: 'ड्राफ्ट के लिए कम से कम शीर्षक और कैटेगरी चाहिए' });
    }
    prepareDraft(req.body);
  }
  if (!validateRequiredFields(req)) {
    return res.status(400).json({ success: false, message: 'All fields are required' });
  }

  const {
    title,
    subtitle,
    language,
    location,
    category,
    subcategory,
    type,
    description,
    images,
    youtubeurl,
    notificationSend,
    tag: _tag,
    seo: _seo,
    slug
  } = req.body;

  const userId = req.user.id


  const authDetails = await User.findById(userId)

  const tag = JSON.parse(_tag);


  if (!Array.isArray(tag) || !tag.length) {
    return res.status(400).json({ error: 'Tags must be a non-empty array' });
  }


  // Parse images array from JSON string to JavaScript object
  const imagesArray = cleanImages(images);

  try {
    // Validate category ID
    const isValidCategory = await validateCategory(category);
    if (!isValidCategory) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }

    if (subcategory) {
      const isValidSubCategory = await validateSubCategory(subcategory);
      if (!isValidSubCategory) {
        return res.status(400).json({ success: false, message: 'Invalid subcategory ID' });
      }
    }
    // Validate subcategory ID


    // Writers / district reporters never publish directly: their story waits for an editor.
    const canPublish = EDITORIAL.includes(authDetails.role);
    const status = isDraft ? "draft" : canPublish ? "approved" : "pending";
    const active = true;
    const publishAt = canPublish ? parsePublishAt(req.body.publishAt) : null; // editors may schedule a future time
    let extraCategories = [];
    if (req.body.extraCategories) {
      const raw = typeof req.body.extraCategories === "string" ? JSON.parse(req.body.extraCategories) : req.body.extraCategories;
      if (Array.isArray(raw)) extraCategories = [...new Set(raw.map(String))].filter((id) => id && id !== String(category) && mongoose.Types.ObjectId.isValid(id));
    }
    const finalSlug = await uniqueSlug(slug);
    const newNews = new News({
      title,
      subtitle,
      location,
      category,
      extraCategories,
      subcategory: subcategory || null,
      language,
      type,
      active: active,
      status,
      submittedBy: authDetails._id,
      approvedBy: status === "approved" ? authDetails._id : undefined,
      approvedAt: status === "approved" ? new Date() : undefined,
      ...(publishAt ? { publish: publishAt } : {}),
      tag,
      slug: finalSlug,
      seo: parseSeo(_seo),
      author: authDetails._id,
      // expire: new Date(expire), // Convert expire to Date format
      description,
      images: imagesArray, // Assign parsed images array
      youtubeurl: youtubeurl || null, // Set youtubeurl to null if not provided
    });

    await newNews.save();

    const categoryDetails2 = await Category.findByIdAndUpdate(
      { _id: category },
      {
        $push: {
          news: newNews._id,
        },
      },
      { new: true }
    )

    if (subcategory) {
      const categoryDetails3 = await SubCategory.findByIdAndUpdate(
        { _id: subcategory },
        {
          $push: {
            news: newNews._id,
          },
        },
        { new: true }
      )
    }



    if (notificationSend) {
      const notification = new Notification({ news: newNews._id });
      await notification.save();
    }


    res.status(201).json({ success: true, message: 'News article created successfully', news: newNews });
  } catch (error) {
    console.log(error)
    res.status(500).json({ success: false, message: error.message });
  }
};

// Update news article by ID
const updateNewsById = async (req, res) => {
  const newsId = req.body.id;

  if (!req.body.slug && req.body.title) req.body.slug = "news";
  const isDraft = req.body.saveAs === "draft";
  if (isDraft) {
    if (!req.body.title || !req.body.category) {
      return res.status(400).json({ success: false, message: 'ड्राफ्ट के लिए कम से कम शीर्षक और कैटेगरी चाहिए' });
    }
    prepareDraft(req.body);
  }
  if (!validateRequiredFields(req)) {
    return res.status(400).json({ success: false, message: 'All fields are required' });
  }

  const {
    title,
    subtitle,
    location,
    category,
    subcategory,
    // expire,
    tag: _tag,
    seo: _seoUpd,
    slug,
    type,
    description,
    images,
    youtubeurl
  } = req.body;

  // Parse images array from JSON string to JavaScript object
  const imagesArray = cleanImages(images);
  const tag = JSON.parse(_tag)
  console.log("tag", tag)

  try {
    // Validate category ID
    const isValidCategory = await validateCategory(category);
    if (!isValidCategory) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }

    // Validate subcategory ID (optional)
    if (subcategory) {
      const isValidSubCategory = await validateSubCategory(subcategory);
      if (!isValidSubCategory) {
        return res.status(400).json({ success: false, message: 'Invalid subcategory ID' });
      }
    }

    const existing = await News.findById(newsId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'News article not found' });
    }
    const me = req.account;
    const canPublish = EDITORIAL.includes(me.role);
    const isOwner = String(existing.submittedBy || existing.author) === String(me._id);
    if (!canPublish && !isOwner) {
      return res.status(403).json({ success: false, message: 'You can edit only your own stories' });
    }
    if (existing.status === "draft" && !isOwner) {
      return res.status(403).json({ success: false, message: 'ड्राफ्ट सिर्फ लिखने वाला ही बदल सकता है' });
    }
    if (isDraft && existing.status && existing.status !== "draft") {
      return res.status(400).json({ success: false, message: 'प्रकाशित / समीक्षा वाली खबर को ड्राफ्ट नहीं बनाया जा सकता' });
    }

    let extraCategories = existing.extraCategories || [];
    if (req.body.extraCategories !== undefined) {
      const raw = typeof req.body.extraCategories === "string" ? JSON.parse(req.body.extraCategories) : req.body.extraCategories;
      extraCategories = Array.isArray(raw)
        ? [...new Set(raw.map(String))].filter((id) => id && id !== String(category) && mongoose.Types.ObjectId.isValid(id))
        : [];
    }

    const updatedFields = {
      title,
      subtitle,
      location,
      category,
      extraCategories,
      subcategory: subcategory || null,
      tag,
      slug: await uniqueSlug(slug, newsId),
      // expire: new Date(expire), // Convert expire to Date format
      description,
      type,
      images: imagesArray, // Assign parsed images array
      youtubeurl: youtubeurl || null, // Set youtubeurl to null if not provided
    };
    if (_seoUpd !== undefined) updatedFields.seo = parseSeo(_seoUpd);
    const publishAt = canPublish ? parsePublishAt(req.body.publishAt) : null;
    if (isDraft) {
      updatedFields.status = "draft";
      updatedFields.publish = publishAt || new Date();
    } else if (existing.status === "draft") {
      // the draft is finished: editors publish it (or schedule it), writers send it to the editor
      updatedFields.status = canPublish ? "approved" : "pending";
      updatedFields.rejectReason = undefined;
      if (canPublish) {
        updatedFields.approvedBy = me._id;
        updatedFields.approvedAt = new Date();
        updatedFields.publish = publishAt || new Date();
      }
    } else if (!canPublish) {
      // A writer's edit sends the story back to the editor.
      updatedFields.status = "pending";
      updatedFields.rejectReason = undefined;
    } else if (existing.status !== "approved") {
      // Publishing a pending or rejected story sets its publish date/time to now unless scheduled
      updatedFields.status = "approved";
      updatedFields.rejectReason = undefined;
      updatedFields.approvedBy = me._id;
      updatedFields.approvedAt = new Date();
      updatedFields.publish = publishAt || new Date();
    } else if (publishAt) {
      updatedFields.publish = publishAt;
    }

    const updatedNews = await News.findByIdAndUpdate(newsId, updatedFields, { new: true });

    if (!updatedNews) {
      return res.status(404).json({ success: false, message: 'News article not found' });
    }

    res.json({ success: true, message: 'News article updated successfully', news: updatedNews });
  } catch (error) {
    console.log(error)
    res.status(500).json({ success: false, message: error.message });
  }
};



const getAllNews = async (req, res) => {
  try {
    const news = await News.find(PUBLIC_NEWS)
      .populate('category', 'name') // Populate category with categoryName field
      .populate('subcategory', 'name')
      .populate("comments.author")
      .sort({ createdAt: -1 })        // Sort by publish field in descending order (newest first)
      .sort({ publish: -1 })        // Sort by publish field in descending order (newest first)
      .limit(100)   // Populate subcategory with subcategoryName field
      .exec();

    res.json({ success: true, news });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Function to delete a news article by ID
const deleteNewsById = async (req, res) => {
  const newsId = req.body.id;

  try {
    const deletedNews = await News.findByIdAndDelete(newsId);

    console.log(deletedNews)
    if (!deletedNews) {
      return res.status(404).json({ success: false, message: 'News article not found' });
    }


    // Remove news article ID from Category
    await Category.findByIdAndUpdate(
      { _id: deletedNews.category },
      {
        $pull: {
          news: deletedNews._id,
        },
      }
    );

    // Remove news article ID from SubCategory
    if (deletedNews.subcategory) {
      await SubCategory.findByIdAndUpdate(
        { _id: deletedNews.subcategory },
        {
          $pull: {
            news: deletedNews._id,
          },
        }
      );
    }



    return res.status(200).json({ success: true, message: 'News article deleted successfully' });
  } catch (error) {
    console.log(error)
    res.status(500).json({ success: false, message: error.message });
  }
};

const getNewsById = async (req, res) => {
  const newsId = req.params.newsId;



  try {
    const news = await News.findOne({ slug: newsId, ...PUBLIC_NEWS })
      .populate({
        path: 'subcategory',
        populate: { path: 'news', match: PUBLIC_NEWS, select: 'title slug images createdAt publish' }
      })
      .populate({
        path: 'category',
        populate: { path: 'news', match: PUBLIC_NEWS, select: 'title slug images createdAt publish' }

      }).populate("comments.author")
      .populate("author")
      .exec();

    if (!news) {
      return res.status(404).json({ success: false, message: 'News article not found' });
    }
    news.view += 1;
    await news.save()

    res.json({ success: true, news });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const toggleActive = async (req, res) => {
  const { newsId, activeStatus } = req.body;


  try {
    const news = await News.findByIdAndUpdate(newsId, { active: activeStatus }, { new: true });
    if (!news) {
      return res.status(404).json({ success: false, message: 'news not found' });
    }
    res.json({ success: true, message: 'news activated successfully', news });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


const getAllNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find()
      .populate('news') // Ensure 'news' is correctly referenced and populated
      .exec();

    res.json({
      success: true,
      notifications
    });
  } catch (err) {
    console.error('Error fetching notifications:', err);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch notifications'
    });
  }
};











// Like a community post
const likePost = async (req, res) => {
  try {
    const { id } = req.body;
    const userId = req.user.id; // Assuming req.user contains the authenticated user's information

    // Find the post by ID
    const post = await News.findById(id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    // Check if the user has already liked the post
    if (post.likedBy.includes(userId)) {
      return res.status(400).json({ message: "You have already liked this post" });
    }

    // Increment the likes and add the user to the likedBy array
    post.likes += 1;
    post.likedBy.push(userId);
    await post.save();

    res.status(200).json(post);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// Comment on a community post
const removelikePost = async (req, res) => {
  try {
    const { id } = req.body;
    const userId = req.user.id; // Assuming req.user contains the authenticated user's information

    // Find the post by ID
    const post = await News.findById(id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    // Check if the user has liked the post
    const likeIndex = post.likedBy.indexOf(userId);
    if (likeIndex === -1) {
      return res.status(400).json({ message: "You have not liked this post" });
    }

    // Decrement the likes and remove the user from the likedBy array
    post.likes -= 1;
    post.likedBy.splice(likeIndex, 1); // Remove the user from the likedBy array
    await post.save();

    res.status(200).json(post);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const commentOnPost = async (req, res) => {
  try {

    const { content, id } = req.body;
    const author = req.user.id;
    const post = await News.findById(id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }
    post.comments.push({ author, content });
    await post.save();


    const news = await News.findById(id)
      .populate({
        path: 'subcategory',
        populate: { path: 'news' } // Populate subcategory and include all news
      })
      .populate({
        path: 'category',
        populate: { path: 'news' } // Populate subcategories and include all news

      }).populate("comments.author")
      .exec();


    res.status(201).json({
      post,
      news,
      success: true
    });
  } catch (error) {
    res.status(500).json({
      success: false
      ,
      message: error.message
    });
  }
};




module.exports = {
  createNews,
  updateNewsById,
  toggleActive,
  getAllNews,
  deleteNewsById,
  getNewsById,
  getAllNotifications,

  likePost,
  removelikePost,
  commentOnPost
};
