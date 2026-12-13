// Shared helpers for Facebook video / reel / post URLs and responsive embeds.

const FB_HOST_RE = /^https?:\/\/(?:(?:www|web|m|mbasic|touch)\.)?(?:facebook\.com|fb\.watch)\//i;
const FB_REEL_RE = /\/reels?\/|\/share\/r\//i;
const FB_VIDEO_RE = /\/videos\/|\/reels?\/|\/share\/[vr]\/|fb\.watch|\/watch(?:\?|\/|$)|video\.php/i;

export const FB_RATIOS = {
  wide: { label: "16:9 चौड़ा", width: 560, height: 315 },
  square: { label: "1:1 चौकोर", width: 440, height: 440 },
  portrait: { label: "4:5 पोर्ट्रेट", width: 420, height: 525 },
  reel: { label: "9:16 रील", width: 340, height: 605 },
};

export function isFacebookUrl(url = "") {
  return FB_HOST_RE.test(String(url).trim());
}

export function isFacebookReelUrl(url = "") {
  return FB_REEL_RE.test(String(url).trim());
}

export function isFacebookVideoUrl(url = "") {
  return FB_VIDEO_RE.test(String(url).trim());
}

export function escapeAttr(s = "") {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Extracts a valid Facebook URL from a plugins/video.php or plugins/post.php iframe src (or full HTML). */
export function extractFacebookHref(input = "") {
  const s = String(input).replace(/&amp;/g, "&");
  const srcMatch = s.match(/https?:\/\/(?:www|web|m)\.facebook\.com\/plugins\/(?:video|post)\.php\?([^"'\s>]+)/i);
  const query = srcMatch ? srcMatch[1] : s.includes("href=") ? s.split("?").slice(1).join("?") : "";
  if (query) {
    try {
      const href = new URLSearchParams(query).get("href") || "";
      if (isFacebookUrl(href)) return href;
    } catch {}
  }
  const dataHref = s.match(/data-href=["']([^"']+)["']/i);
  if (dataHref && isFacebookUrl(dataHref[1])) return dataHref[1];
  return "";
}

/** Builds a Facebook plugin <iframe> that preserves aspect ratio without cropping (used in editor + no-SDK fallback). */
export function buildFacebookIframeHtml(url, { ratio, width, height, isVideo } = {}) {
  const cleanUrl = String(url || "").trim();
  const vid = typeof isVideo === "boolean" ? isVideo : isFacebookVideoUrl(cleanUrl);
  const plugin = vid ? "video.php" : "post.php";

  const preset = ratio && FB_RATIOS[ratio]
    ? FB_RATIOS[ratio]
    : !vid
      ? { width: 500, height: 580 }
      : isFacebookReelUrl(cleanUrl)
        ? FB_RATIOS.reel
        : FB_RATIOS.portrait;

  const w = Math.max(220, Math.min(800, Number(width) || preset.width));
  const h = Math.max(180, Math.min(1200, Number(height) || preset.height));
  const showText = vid ? "false" : "true";
  const src = `https://www.facebook.com/plugins/${plugin}?href=${encodeURIComponent(cleanUrl)}&show_text=${showText}&width=${w}`;
  const style = `border:none;overflow:hidden;width:${w}px;max-width:100%;aspect-ratio:${w}/${h};height:auto;margin:0.5rem auto;display:block`;
  return `<iframe src="${escapeAttr(src)}" width="${w}" height="${h}" style="${style}" scrolling="no" frameborder="0" allowfullscreen="true" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"></iframe>`;
}

/** Normalizes a pasted Facebook <iframe> tag so its width/height/aspect-ratio never get cropped. */
export function normalizeFacebookIframeHtml(html = "") {
  const s = String(html);
  const href = extractFacebookHref(s);
  const isPost = /plugins\/post\.php/i.test(s);
  const wAttr = s.match(/\bwidth=["']?(\d{2,4})/i)?.[1] || s.match(/[?&]width=(\d{2,4})/i)?.[1];
  const hAttr = s.match(/\bheight=["']?(\d{2,4})/i)?.[1] || s.match(/[?&]height=(\d{2,4})/i)?.[1];
  const w = Number(wAttr) || 0;
  const h = Number(hAttr) || 0;
  // Detect our older broken 500x480 default with show_text=true and upgrade it cleanly
  const isLegacyDefault = !isPost && w === 500 && h === 480 && /show_text=true/i.test(s);
  if (href) {
    return buildFacebookIframeHtml(href, {
      isVideo: !isPost,
      ...(w && h && !isLegacyDefault ? { width: w, height: h } : {}),
    });
  }
  return s;
}

/** Builds Facebook's official XFBML embed markup so Facebook SDK auto-sizes the video/post to its exact aspect ratio. */
export function buildFacebookXfbmlHtml(url, { isVideo } = {}) {
  const cleanUrl = String(url || "").trim();
  const vid = typeof isVideo === "boolean" ? isVideo : isFacebookVideoUrl(cleanUrl);
  const reel = vid && isFacebookReelUrl(cleanUrl);
  const safe = escapeAttr(cleanUrl);
  const cls = vid ? "fb-video" : "fb-post";
  const extra = vid ? ' data-show-text="false" data-allowfullscreen="true"' : "";
  const label = vid ? "Facebook पर वीडियो देखें" : "Facebook पर पोस्ट देखें";
  return `<div class="mp-fb-embed${reel ? " mp-fb-reel" : ""}"><div class="${cls}" data-href="${safe}" data-width="auto"${extra}><blockquote cite="${safe}" class="fb-xfbml-parse-ignore"><a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a></blockquote></div></div>`;
}
