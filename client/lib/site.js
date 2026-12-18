export const SITE_NAME = "MP Update";
export const SITE_TAGLINE = "सत्ता, सियासत और सरोकार";
export const SITE_DESCRIPTION =
  "MP Update – मध्य प्रदेश और देश-दुनिया की ताज़ा खबरें, राजनीति, खेल, मनोरंजन और वीडियो एक ही जगह।";
// In a production build the live addresses are the default, so canonical / Open Graph / sitemap links
// can never leak "localhost" even if the hosting dashboard has no environment variables set.
const PROD = process.env.NODE_ENV === "production";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (PROD ? "https://www.mpupdate.com" : "http://localhost:3000")).replace(/\/$/, "");
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || (PROD ? "https://api.mpupdate.com/api/v1" : "http://localhost:8080/api/v1")).replace(/\/$/, "");

export const TELEGRAM_URL = (process.env.NEXT_PUBLIC_TELEGRAM_URL || "").trim();

// Official MP Update accounts (shown in header, footer, social hub and QR codes)
export const SOCIAL = [
  { key: "instagram", label: "Instagram", url: "https://www.instagram.com/mpupdate.official/", color: "bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600" },
  { key: "facebook", label: "Facebook", url: "https://www.facebook.com/MPupdate.official/", color: "bg-blue-600" },
  { key: "youtube", label: "YouTube", url: "https://www.youtube.com/@MPupdate.official", color: "bg-red-600" },
  { key: "x", label: "X", url: "https://x.com/MPupdate_news", color: "bg-black" },
  // Telegram replaces the old "internet / globe" icon. The channel link is set in the hosting dashboard as
  // NEXT_PUBLIC_TELEGRAM_URL (e.g. https://t.me/yourchannel) – the icon appears as soon as it is set.
  ...(TELEGRAM_URL ? [{ key: "telegram", label: "Telegram", url: TELEGRAM_URL, color: "bg-sky-500" }] : []),
];

// WhatsApp number for "send us a story" / advertise (digits with country code, e.g. 919876543210).
export const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919300114006").replace(/\D/g, "");
export const ADVERTISE_PHONE = "9300114006";

// Official editorial contact details shown on /contact-us (mobile number intentionally omitted here)
export const OFFICIAL_CONTACT = {
  name: "Brijesh Jain",
  designation: "Chief Editor",
  organization: "MP Update Group",
  email: "brijesh.jain@mpupdate.com",
};

// "About & Policies" – shown in the footer and in the mobile / ⋮ menu
export const POLICY_LINKS = [
  { label: "About Us", href: "/about-us" },
  { label: "Contact Us", href: "/contact-us" },
  { label: "Editorial Policy", href: "/editorial-policy" },
  { label: "Grievance Redressal Policy", href: "/grievance-redressal-policy" },
  { label: "Grievance Officer", href: "/grievance-officer" },
  { label: "File a Complaint", href: "/file-a-complaint" },
  { label: "Track Your Complaint", href: "/track-complaint" },
  { label: "Terms & Conditions", href: "/terms-and-conditions" },
  { label: "Copyright Policy", href: "/copyright-policy" },
  { label: "Correction & Retraction Policy", href: "/correction-retraction-policy" },
  { label: "Monthly Compliance Reports", href: "/compliance-reports" },
  { label: "Advertise With Us", href: "/advertise-with-us" },
];
