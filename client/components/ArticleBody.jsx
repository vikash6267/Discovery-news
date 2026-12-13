"use client";
import { useEffect, useRef } from "react";
import { buildFacebookIframeHtml } from "@/lib/facebook";

function loadScript(id, src, onload, onerror) {
  const existing = document.getElementById(id);
  if (existing) {
    if (existing.dataset.loaded === "1") onload?.();
    else if (existing.dataset.error === "1") onerror?.();
    else {
      if (onload) existing.addEventListener("load", onload, { once: true });
      if (onerror) existing.addEventListener("error", onerror, { once: true });
    }
    return;
  }
  const s = document.createElement("script");
  s.id = id;
  s.src = src;
  s.async = true;
  s.defer = true;
  s.crossOrigin = "anonymous";
  s.onload = () => {
    s.dataset.loaded = "1";
    onload?.();
  };
  s.onerror = () => {
    s.dataset.error = "1";
    onerror?.();
  };
  document.body.appendChild(s);
}

function fallbackFacebookEmbeds(container) {
  if (!container) return;
  container.querySelectorAll(".fb-video, .fb-post").forEach((el) => {
    if (el.querySelector("iframe")) return;
    const href = el.getAttribute("data-href");
    if (!href) return;
    el.innerHTML = buildFacebookIframeHtml(href, { isVideo: el.classList.contains("fb-video") });
  });
}

/**
 * Renders sanitized article HTML and activates official Twitter/X, Instagram, and Facebook embeds
 * (so tweets, reels, and embedded social videos render at their true aspect ratio without cropping).
 */
export default function ArticleBody({ html }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (html.includes("twitter-tweet") || html.includes("twitter-video")) {
      loadScript("twitter-wjs", "https://platform.twitter.com/widgets.js", () => {
        window.twttr?.widgets?.load(el);
      });
    }
    if (html.includes("instagram-media")) {
      loadScript("instagram-embed-js", "https://www.instagram.com/embed.js", () => {
        window.instgrm?.Embeds?.process();
      });
    }
    if (html.includes("fb-video") || html.includes("fb-post")) {
      if (!document.getElementById("facebook-jssdk") && !window.fbAsyncInit) {
        window.fbAsyncInit = () => {
          window.FB?.init({ xfbml: false, version: "v21.0" });
        };
      }
      loadScript(
        "facebook-jssdk",
        "https://connect.facebook.net/en_US/sdk.js#xfbml=1&version=v21.0",
        () => {
          if (window.FB?.XFBML?.parse) window.FB.XFBML.parse(el);
          else fallbackFacebookEmbeds(el);
        },
        () => fallbackFacebookEmbeds(el)
      );
    }
  }, [html]);

  return <div ref={ref} className="article-body mt-6" dangerouslySetInnerHTML={{ __html: html }} />;
}
