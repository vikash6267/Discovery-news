"use client";
import Link from "next/link";
import { FaBolt } from "react-icons/fa";

const hrefOf = (item) => (item.url || "").trim();

export default function BreakingTicker({ items }) {
  if (!items.length) return null;

  const renderItems = (copy) =>
    items.map((item, index) => {
      const href = hrefOf(item);
      const external = /^https?:\/\//.test(href);
      const className = "whitespace-nowrap text-sm font-bold leading-none text-white transition-colors hover:text-yellow-300 sm:text-base";
      const headline = !href ? (
        <span className={className}>{item.name}</span>
      ) : external ? (
        <a href={href} target="_blank" rel="noopener noreferrer" tabIndex={copy === "second" ? -1 : undefined} className={className}>
          {item.name}
        </a>
      ) : (
        <Link href={href} tabIndex={copy === "second" ? -1 : undefined} className={className}>
          {item.name}
        </Link>
      );

      return (
        <div key={`${copy}-${index}`} className="flex shrink-0 items-center gap-3">
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
          {headline}
        </div>
      );
    });

  return (
    <div id="breaking" className="border-y border-red-700/60 bg-gray-950 shadow-md">
      <div className="mx-auto flex max-w-7xl items-center">
        <div className="z-10 flex shrink-0 items-center gap-1.5 bg-red-600 px-2.5 py-3 text-[11px] font-extrabold text-white shadow-[4px_0_12px_rgba(0,0,0,0.3)] sm:gap-2 sm:px-5 sm:text-sm">
          <FaBolt className="text-yellow-300" />
          <span className="whitespace-nowrap">ब्रेकिंग न्यूज़</span>
        </div>

        <div className="breaking-marquee min-w-0 flex-1 overflow-hidden py-3" aria-label="ब्रेकिंग न्यूज़">
          <div className="breaking-marquee-track flex w-max items-center">
            <div className="flex shrink-0 items-center gap-8 pr-8">{renderItems("first")}</div>
            <div className="flex shrink-0 items-center gap-8 pr-8" aria-hidden="true">
              {renderItems("second")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
