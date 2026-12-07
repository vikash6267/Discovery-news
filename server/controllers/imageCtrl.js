const { uploadImage, uploadVideo } = require("../config/imageUploader");
const { record } = require("./media");

// Single image: field name "thumbnail"
exports.imageUpload = async (req, res) => {
  try {
    const thumbnail = req.files && req.files.thumbnail;
    if (!thumbnail || Array.isArray(thumbnail)) {
      return res.status(400).json({ success: false, message: "Send one image in the field 'thumbnail'" });
    }
    const thumbnailImage = await uploadImage(thumbnail);
    await record(thumbnailImage, thumbnail, req.account); // add to the media library
    res.status(200).json({ success: true, message: "Image upload successfully", thumbnailImage });
  } catch (error) {
    console.error("Image upload error:", error.message);
    res.status(500).json({ success: false, message: error.message || "Image upload failed" });
  }
};

// One or many videos: field name "video" (or "file" / "thumbnail")
exports.videoUpload = async (req, res) => {
  try {
    const raw = req.files && (req.files.video || req.files.file || req.files.thumbnail);
    if (!raw) return res.status(400).json({ success: false, message: "No video file was uploaded." });
    const files = Array.isArray(raw) ? raw : [raw];
    const videos = [];
    for (const file of files) {
      videos.push(await uploadVideo(file));
    }
    res.status(200).json({ success: true, message: "Videos uploaded successfully", videos, video: videos[0] });
  } catch (error) {
    console.error("Video upload error:", error.message);
    res.status(500).json({ success: false, message: error.message || "Video upload failed" });
  }
};

// One or many images: field name "thumbnail" (repeat the field for several files)
exports.uploadImages = async (req, res) => {
  try {
    if (!req.files || !req.files.thumbnail) {
      return res.status(400).json({ success: false, message: "No files were uploaded." });
    }
    const files = Array.isArray(req.files.thumbnail) ? req.files.thumbnail : [req.files.thumbnail];
    const images = [];
    for (const file of files) {
      const img = await uploadImage(file);
      await record(img, file, req.account); // add to the media library
      images.push(img);
    }
    res.status(200).json({ success: true, message: "Images uploaded successfully", images });
  } catch (error) {
    console.error("Image upload error:", error.message);
    res.status(500).json({ success: false, message: error.message || "Image upload failed" });
  }
};

// One or many videos: field name "video" (or "file" / "thumbnail")
exports.videoUpload = async (req, res) => {
  try {
    const raw = req.files && (req.files.video || req.files.file || req.files.thumbnail);
    if (!raw) return res.status(400).json({ success: false, message: "No video file was uploaded." });
    const files = Array.isArray(raw) ? raw : [raw];
    const videos = [];
    for (const file of files) {
      videos.push(await uploadVideo(file));
    }
    res.status(200).json({ success: true, message: "Videos uploaded successfully", videos, video: videos[0] });
  } catch (error) {
    console.error("Video upload error:", error.message);
    res.status(500).json({ success: false, message: error.message || "Video upload failed" });
  }
};
