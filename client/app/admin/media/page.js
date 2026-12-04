"use client";
import MediaLibrary from "@/components/admin/MediaLibrary";
import { PageTitle } from "@/components/admin/ui";

// "मीडिया लाइब्रेरी" – like WordPress Media: every photo of the site, upload, search, edit Title / Alt / Caption, delete.
export default function MediaPage() {
  return (
    <div className="flex h-[calc(100vh-110px)] min-h-[560px] flex-col">
      <PageTitle>मीडिया लाइब्रेरी</PageTitle>
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border bg-white shadow-sm">
        <MediaLibrary mode="manage" />
      </div>
    </div>
  );
}
