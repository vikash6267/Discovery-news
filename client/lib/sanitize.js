import sanitizeHtml from "sanitize-html";
import { isDeadImg } from "./news";
import { ytId } from "./youtube";

// Article HTML is written by reporters/writers in the admin editor, so it is always cleaned
// before it reaches readers (no scripts, no inline event handlers, YouTube-only iframes).
export function cleanArticleHtml(html = "") {
  return embedYouTube(sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "iframe", "h1", "h2", "h3", "figure", "figcaption", "u", "span"],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      iframe: ["src", "width", "height", "allowfullscreen", "frameborder", "title"],
      "*": ["style"],
    },
    allowedStyles: { "*": { "text-align": [/^(left|right|center|justify)$/] } },
    allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com"],
    transformTags: {
      a: (tag, attribs) => ({ tagName: "a", attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" } }),
      img: (tag, attribs) => ({ tagName: "img", attribs: { ...attribs, src: (attribs.src || "").replace(/^http:\/\//, "https://"), loading: "lazy" } }),
    },
    exclusiveFilter: (frame) => frame.tag === "img" && isDeadImg(frame.attribs.src),
  }));
}

// A paragraph that contains only a YouTube link (typed or linked) becomes an embedded player.
// The player HTML is built from the 11-character video id only, after sanitising, so nothing else can be injected.
function embedYouTube(html) {
  return html.replace(/<p>\s*(?:<a [^>]*href="([^"]+)"[^>]*>[^<]*<\/a>|(https?:\/\/[^\s<]+))\s*<\/p>/gi, (m, href, text) => {
    const url = href || text;
    const id = ytId(url);
    if (!id) return m;
    const short = /\/shorts\//i.test(url);
    const box = short ? "margin:1rem auto;max-width:24rem;aspect-ratio:9/16" : "margin:1rem 0;aspect-ratio:16/9";
    return `<div style="${box};width:100%;border-radius:.75rem;overflow:hidden;background:#000"><iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0" title="वीडियो" loading="lazy" allowfullscreen style="width:100%;height:100%;border:0;margin:0" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share"></iframe></div>`;
  });
}

