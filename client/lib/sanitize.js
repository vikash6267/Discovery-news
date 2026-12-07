import sanitizeHtml from "sanitize-html";
import { isDeadImg } from "./news";
import { ytId } from "./youtube";

// Article HTML is written by reporters/writers in the admin editor, so it is always cleaned
// before it reaches readers (no scripts, no inline event handlers, safe video & social embeds).
export function cleanArticleHtml(html = "") {
  const cleaned = sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      "img", "iframe", "video", "source", "h1", "h2", "h3", "h4", "figure", "figcaption", "u", "s", "span",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      iframe: ["src", "width", "height", "allowfullscreen", "frameborder", "title", "scrolling", "allow"],
      video: ["src", "controls", "playsinline", "preload", "poster", "width", "height"],
      source: ["src", "type"],
      figure: ["class"],
      div: ["class"],
      blockquote: ["class", "data-instgrm-permalink", "data-instgrm-version", "data-instgrm-captioned", "data-lang", "data-theme"],
      "*": ["style"],
    },
    allowedClasses: {
      figure: ["img-center", "img-left", "img-right"],
      div: ["ql-social-embed"],
      blockquote: ["twitter-tweet", "twitter-video", "instagram-media"],
    },
    allowedStyles: {
      figure: { "--w": [/^\d{1,3}%$/] }, // photo width chosen in the editor
      video: { width: [/^\d+(%|px)$/], "max-height": [/^\d+px$/], "border-radius": [/^\d+px$/], margin: [/.*/], background: [/.*/] },
      blockquote: { margin: [/.*/], "max-width": [/.*/], width: [/.*/] },
      iframe: { border: [/.*/], overflow: [/.*/], "max-width": [/.*/], margin: [/.*/], display: [/.*/], width: [/.*/], height: [/.*/] },
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
        color: [/^#[0-9a-f]{3,6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i],
        "background-color": [/^#[0-9a-f]{3,6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i],
      },
    },
    allowedIframeHostnames: [
      "www.youtube.com",
      "www.youtube-nocookie.com",
      "player.vimeo.com",
      "www.instagram.com",
      "platform.twitter.com",
      "www.facebook.com",
      "web.facebook.com",
    ],
    transformTags: {
      a: (tag, attribs) => ({ tagName: "a", attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" } }),
      img: (tag, attribs) => ({ tagName: "img", attribs: { ...attribs, src: (attribs.src || "").replace(/^http:\/\//, "https://"), loading: "lazy" } }),
      video: (tag, attribs) => ({ tagName: "video", attribs: { ...attribs, controls: "controls", playsinline: "playsinline", preload: attribs.preload || "metadata" } }),
    },
    exclusiveFilter: (frame) => frame.tag === "img" && isDeadImg(frame.attribs.src),
  });
  return embedSocialAndVideo(cleaned);
}

const player = (id, short) => {
  const box = short ? "margin:1rem auto;max-width:24rem;aspect-ratio:9/16" : "margin:1rem 0;aspect-ratio:16/9";
  return `<div style="${box};width:100%;border-radius:.75rem;overflow:hidden;background:#000"><iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0" title="वीडियो" loading="lazy" allowfullscreen style="width:100%;height:100%;border:0;margin:0;aspect-ratio:auto" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share"></iframe></div>`;
};

// Standalone paragraphs containing a YouTube, Twitter/X, Instagram or Facebook URL become embedded players/cards.
function embedSocialAndVideo(html) {
  html = html.replace(/<iframe[^>]*src="https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})([^"]*)"[^>]*><\/iframe>/gi, (m, id, rest) => player(id, /vertical=1/.test(rest)));

  // Quill splits a pasted tweet embed into two adjacent <blockquote>s (body + author/date link): merge them into one twitter-tweet.
  html = html.replace(
    /<blockquote>([\s\S]*?)<\/blockquote>\s*<blockquote>(\s*—[\s\S]*?<a[^>]*href="https?:\/\/(?:www\.|mobile\.)?(?:twitter\.com|x\.com)\/[^"]+\/status\/\d+[^"]*"[\s\S]*?)<\/blockquote>/gi,
    '<blockquote class="twitter-tweet"><p>$1</p>$2</blockquote>'
  );

  // If a single blockquote has a twitter.com/x.com status link without the twitter-tweet class, add it so widgets.js renders it.
  html = html.replace(/<blockquote(?![^>]*twitter-tweet)([^>]*)>([\s\S]*?<a[^>]*href="https?:\/\/(?:www\.|mobile\.)?(?:twitter\.com|x\.com)\/[^"]+\/status\/\d+[^"]*"[\s\S]*?)<\/blockquote>/gi, '<blockquote class="twitter-tweet"$1>$2</blockquote>');

  // Normalize x.com -> twitter.com inside twitter-tweet blockquotes so platform.twitter.com/widgets.js always hydrates them.
  html = html.replace(/(<blockquote[^>]*twitter-tweet[^>]*>[\s\S]*?href=")https?:\/\/(?:www\.|mobile\.)?x\.com(\/[^"]+\/status\/\d+)/gi, '$1https://twitter.com$2');

  return html.replace(/<p>\s*(?:<a [^>]*href="([^"]+)"[^>]*>[^<]*<\/a>|(https?:\/\/[^\s<]+))\s*<\/p>/gi, (m, href, text) => {
    const url = (href || text || "").trim();
    const id = ytId(url);
    if (id) return player(id, /\/shorts\//i.test(url));

    const tw = url.match(/^https?:\/\/(?:www\.|mobile\.)?(?:twitter\.com|x\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i);
    if (tw) {
      return `<blockquote class="twitter-tweet"><a href="https://twitter.com/${tw[1]}/status/${tw[2]}">https://twitter.com/${tw[1]}/status/${tw[2]}</a></blockquote>`;
    }

    const ig = url.match(/^https?:\/\/(?:www\.)?instagram\.com\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
    if (ig) {
      const kind = ig[1].toLowerCase() === "reels" ? "reel" : ig[1].toLowerCase();
      const permalink = `https://www.instagram.com/${kind}/${ig[2]}/`;
      return `<blockquote class="instagram-media" data-instgrm-permalink="${permalink}" data-instgrm-version="14" style="margin:1rem auto;max-width:540px;width:100%"><a href="${permalink}">${permalink}</a></blockquote>`;
    }

    if (/^https?:\/\/(?:www\.|web\.|m\.)?facebook\.com\/.+/i.test(url) || /^https?:\/\/fb\.watch\/.+/i.test(url)) {
      const isVid = /\/videos\/|\/reel\/|fb\.watch|watch\//i.test(url);
      const plugin = isVid ? "video.php" : "post.php";
      const src = `https://www.facebook.com/plugins/${plugin}?href=${encodeURIComponent(url)}&show_text=true&width=500`;
      return `<iframe src="${src}" width="500" height="480" style="border:none;overflow:hidden;max-width:100%;margin:1rem auto;display:block" scrolling="no" frameborder="0" allowfullscreen="true"></iframe>`;
    }

    return m;
  });
}

