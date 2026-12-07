"use client";
import { useEffect, useRef } from "react";

function loadScript(id, src, onload) {
  if (document.getElementById(id)) {
    onload?.();
    return;
  }
  const s = document.createElement("script");
  s.id = id;
  s.src = src;
  s.async = true;
  s.onload = () => onload?.();
  document.body.appendChild(s);
}

/**
 * Renders sanitized article HTML and activates official Twitter/X and Instagram embeds
 * (so tweets, reels, and embedded social videos render as rich cards instead of plain text).
 */
export default function ArticleBody({ html }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    if (html.includes("twitter-tweet") || html.includes("twitter-video")) {
      loadScript("twitter-wjs", "https://platform.twitter.com/widgets.js", () => {
        window.twttr?.widgets?.load(ref.current);
      });
    }
    if (html.includes("instagram-media")) {
      loadScript("instagram-embed-js", "https://www.instagram.com/embed.js", () => {
        window.instgrm?.Embeds?.process();
      });
    }
  }, [html]);

  return <div ref={ref} className="article-body mt-6" dangerouslySetInnerHTML={{ __html: html }} />;
}
