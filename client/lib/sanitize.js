import sanitizeHtml from "sanitize-html";
import { isDeadImg } from "./news";
import { ytId } from "./youtube";

// Article HTML is written by reporters/writers in the admin editor, so it is always cleaned
// before it reaches readers (no scripts, no inline event handlers, YouTube-only iframes).
export function cleanArticleHtml(html = "") {
  return embedYouTube(sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "iframe", "h1", "h2", "h3", "h4", "figure", "figcaption", "u", "s", "span"],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      iframe: ["src", "width", "height", "allowfullscreen", "frameborder", "title"],
      figure: ["class"],
      "*": ["style"],
    },
    allowedClasses: { figure: ["img-center", "img-left", "img-right"] },
    allowedStyles: {
      figure: { "--w": [/^\d{1,3}%$/] }, // photo width chosen in the editor
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
        color: [/^#[0-9a-f]{3,6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i],
        "background-color": [/^#[0-9a-f]{3,6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i],
      },
    },
    allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com"],
    transformTags: {
      a: (tag, attribs) => ({ tagName: "a", attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" } }),
      img: (tag, attribs) => ({ tagName: "img", attribs: { ...attribs, src: (attribs.src || "").replace(/^http:\/\//, "https://"), loading: "lazy" } }),
    },
    exclusiveFilter: (frame) => frame.tag === "img" && isDeadImg(frame.attribs.src),
  }));
}

const player = (id, short) => {
  const box = short ? "margin:1rem auto;max-width:24rem;aspect-ratio:9/16" : "margin:1rem 0;aspect-ratio:16/9";
  return `<div style="${box};width:100%;border-radius:.75rem;overflow:hidden;background:#000"><iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0" title="वीडियो" loading="lazy" allowfullscreen style="width:100%;height:100%;border:0;margin:0;aspect-ratio:auto" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share"></iframe></div>`;
};

// A paragraph that contains only a YouTube link (typed or linked) becomes an embedded player, and so does a
// video put in with the editor's video button. The player HTML is built from the 11-character video id only,
// after sanitising, so nothing else can be injected.
function embedYouTube(html) {
  html = html.replace(/<iframe[^>]*src="https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})([^"]*)"[^>]*><\/iframe>/gi, (m, id, rest) => player(id, /vertical=1/.test(rest)));
  return html.replace(/<p>\s*(?:<a [^>]*href="([^"]+)"[^>]*>[^<]*<\/a>|(https?:\/\/[^\s<]+))\s*<\/p>/gi, (m, href, text) => {
    const url = href || text;
    const id = ytId(url);
    if (!id) return m;
    return player(id, /\/shorts\//i.test(url));
  });
}

