// On-demand refresh: the admin panel calls this after every save, so a changed photo / headline / ad
// shows on the website immediately instead of after the 60-second page cache.
import { revalidatePath } from "next/cache";
import { API_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function POST(request) {
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return Response.json({ ok: false }, { status: 401 });

  // only a logged-in staff member may trigger it
  const me = await fetch(`${API_URL}/staff/me`, { headers: { Authorization: auth }, cache: "no-store" }).catch(() => null);
  if (!me || !me.ok) return Response.json({ ok: false }, { status: 401 });

  revalidatePath("/", "layout"); // every page of the site (home, stories, categories, sitemap ...)
  return Response.json({ ok: true, revalidated: true, at: new Date().toISOString() });
}
