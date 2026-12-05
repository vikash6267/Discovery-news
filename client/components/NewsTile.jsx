import Link from "next/link";
import { FaArrowRight } from "react-icons/fa";
import Img from "./Img";
import { imgOf, stockImg, truncate, fmtDate } from "@/lib/news";

/** Photo tile with a clean image and a readable story caption. */
export default function NewsTile({ news, heightClass = "h-32 sm:h-40" }) {
  if (!news) return null;
  return (
    <Link href={`/${news.slug}`} className="group flex h-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative shrink-0 overflow-hidden">
        <Img src={imgOf(news)} fallback={stockImg(news)} alt={news.title} className={`w-full ${heightClass} object-cover transition-transform duration-500 group-hover:scale-105`} />
        <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/25 to-transparent" />
      </div>
      <div className="flex flex-1 flex-col border-t-2 border-red-600 p-3 sm:p-4">
        <h3 className="line-clamp-3 text-sm font-extrabold leading-snug text-gray-900 transition-colors group-hover:text-red-700 sm:text-base">
          {truncate(news.title, 14)}
        </h3>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <p className="text-[11px] font-medium text-gray-500 sm:text-xs">{fmtDate(news.publish || news.createdAt)}</p>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-red-50 text-red-600 transition-colors group-hover:bg-red-600 group-hover:text-white">
            <FaArrowRight size={11} />
          </span>
        </div>
      </div>
    </Link>
  );
}
