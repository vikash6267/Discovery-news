import { permanentRedirect } from "next/navigation";

// old address – kept so existing links and search results continue to work
export default function OldContact() {
  permanentRedirect("/contact-us");
}
