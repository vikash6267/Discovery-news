import { ytId } from "@/lib/youtube";

/**
 * Plays a YouTube video right inside the story (no "watch video" link to click).
 * Shorts are shown upright (9:16), normal videos 16:9. Non-YouTube links fall back to a clear button.
 */
export default function VideoEmbed({ url, title = "वीडियो", className = "" }) {
  const id = ytId(url);
  if (!id) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 font-bold text-white hover:bg-black ${className}`}>
        ▶ वीडियो देखें
      </a>
    );
  }
  const isShort = /\/shorts\//i.test(String(url));
  return (
    <div className={`${isShort ? "mx-auto aspect-[9/16] w-full max-w-sm" : "aspect-video w-full"} overflow-hidden rounded-xl bg-black shadow-md ${className}`}>
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}?rel=0`}
        title={title}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="h-full w-full"
      />
    </div>
  );
}
