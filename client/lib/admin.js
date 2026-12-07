"use client";
// Client-side helpers for the /admin panel (token kept in localStorage, role checks, API wrapper).
import { API_URL } from "./site";

const KEY = "mp_admin_session";

export const ROLE_LABELS = {
  SuperAdmin: "मास्टर एडमिन",
  Admin: "सब एडमिन",
  Editor: "संपादक",
  Writer: "कंटेंट राइटर",
  Reporter: "जिला रिपोर्टर",
};

export const isEditorial = (role) => ["SuperAdmin", "Admin", "Editor"].includes(role);
export const isManager = (role) => ["SuperAdmin", "Admin"].includes(role);
export const isStaff = (role) => ["SuperAdmin", "Admin", "Editor", "Writer", "Reporter"].includes(role);

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export const setSession = (s) => localStorage.setItem(KEY, JSON.stringify(s));
export const clearSession = () => localStorage.removeItem(KEY);

/** JSON or FormData request with the bearer token. Throws Error(message) on failure. */
export async function api(path, { method = "GET", body, form } = {}) {
  const session = getSession();
  const headers = {};
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API_URL}${path}`, { method, headers, body: payload });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (res.status === 401 && session) {
    clearSession();
    if (typeof window !== "undefined") window.location.href = "/admin/login";
  }
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || data?.error || `Request failed (${res.status})`);
  }
  if (method !== "GET") refreshWebsite();
  return data;
}

// Tell the website to rebuild its pages now (instead of waiting for the 60-second cache), and once more a
// few seconds later in case the first rebuild raced with the save.
let refreshTimer = null;
export function refreshWebsite() {
  const session = getSession();
  if (!session?.token || typeof window === "undefined") return;
  const ping = () => fetch("/api/revalidate", { method: "POST", headers: { Authorization: `Bearer ${session.token}` } }).catch(() => {});
  ping();
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(ping, 8000);
}

/** Upload one or more image files through the API (S3). Returns [{ url, public_id, width, height }]. */
export async function uploadImages(files) {
  const form = new FormData();
  [...files].forEach((f) => form.append("thumbnail", f));
  const data = await api("/image/multi", { method: "POST", form });
  return (data.images || []).map((i) => ({ url: i.secure_url || i.url, public_id: i.public_id || "", ...(i.width ? { width: i.width, height: i.height } : {}) }));
}

/** Upload one or more video files through the API (S3). Returns [{ url, public_id, mime }]. */
export async function uploadVideos(files, onProgress) {
  const list = [...files].filter((f) => f.type.startsWith("video/"));
  const videos = [];
  const failed = [];
  for (let i = 0; i < list.length; i++) {
    onProgress?.(i, list.length);
    try {
      const form = new FormData();
      form.append("video", list[i]);
      const data = await api("/image/video", { method: "POST", form });
      if (data.video) videos.push({ url: data.video.secure_url || data.video.url, public_id: data.video.public_id || "", mime: data.video.mime || list[i].type });
    } catch (e) {
      failed.push(`${list[i].name}: ${e.message}`);
    }
    onProgress?.(i + 1, list.length);
  }
  return { videos, failed };
}

/** Uploads photos separately, 3 at a time (one bad photo does not stop the rest). onProgress(done, total). */
export async function uploadEach(files, onProgress) {
  const list = [...files].filter((f) => f.type.startsWith("image/"));
  const ok = [], failed = [];
  let done = 0, next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      try {
        ok[i] = (await uploadImages([list[i]]))[0];
      } catch (e) {
        failed.push(`${list[i].name}: ${e.message}`);
      }
      onProgress?.(++done, list.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { images: ok.filter(Boolean), failed };
}

/** Photos pasted into the editor as data: URLs are uploaded to S3 and replaced by their link before saving. */
export async function uploadInlineImages(html = "") {
  const found = [...new Set(html.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/g) || [])];
  for (const dataUrl of found) {
    const blob = await (await fetch(dataUrl)).blob();
    const ext = (blob.type.split("/")[1] || "png").replace("+xml", "");
    const [img] = await uploadImages([new File([blob], `editor-photo.${ext}`, { type: blob.type })]);
    html = html.split(dataUrl).join(img.url);
  }
  return html;
}

// ---- slug: Hindi (Devanagari) or English title -> short readable English link ----------------------------
// "भारत में नहीं आने देंगे" -> "bharat-mein-nahin-aane-dengay".  Uniqueness is guaranteed by the server
// (if the slug already exists a number like -2 is added), so saving never fails because of a duplicate.
const DEV_V = { अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e" };
const DEV_M = { "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e" };
const DEV_C = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh",
  स: "s", ह: "h", ळ: "l", क़: "q", ख़: "kh", ग़: "g", ज़: "z", ड़: "r", ढ़: "rh", फ़: "f",
};
const isDevLetter = (c) => c && (c in DEV_C || c in DEV_V || c in DEV_M || "्ंँः".includes(c));

export function transliterate(text = "") {
  const t = String(text).normalize("NFC");
  let out = "";
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c in DEV_C) {
      const n = t[i + 1];
      out += DEV_C[c];
      if (n === "्") i++; // virama: conjunct, no vowel
      else if (n && n in DEV_M) { out += DEV_M[n]; i++; }
      else if (isDevLetter(n)) out += "a"; // inherent vowel inside a word
      // word-final consonant: no trailing "a" (Hindi schwa deletion)
    } else if (c in DEV_V) out += DEV_V[c];
    else if (c === "ं" || c === "ँ") out += "n";
    else if (c === "ः") out += "h";
    else if (c === "।" || c === "्") out += " ";
    else out += c;
  }
  return out;
}

export const slugify = (title = "") =>
  transliterate(title)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 70)
    .replace(/-[^-]*$/, (m, off, str) => (str.length >= 70 ? "" : m)) // do not cut a word in half
    .replace(/^-+|-+$/g, "") || "news";
