"use client";
import { useEffect, useState } from "react";
import { FaRegCalendarAlt, FaRegClock } from "react-icons/fa";

/** Live date + clock for the red top bar (rendered in the visitor's own time zone). */
export default function Today() {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const date = now ? now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(/,/g, "") : "";
  const time = now ? now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";

  return (
    <div className="flex min-w-0 items-center gap-2 text-[11px] font-semibold text-white sm:gap-3 sm:text-base" suppressHydrationWarning>
      <span className="flex items-center gap-1 truncate sm:gap-2"><FaRegCalendarAlt className="shrink-0" />{date}</span>
      <span className="h-3.5 w-px shrink-0 bg-white/60 sm:h-4" />
      <span className="flex shrink-0 items-center gap-1 sm:gap-2"><FaRegClock className="shrink-0" />{time}</span>
    </div>
  );
}
