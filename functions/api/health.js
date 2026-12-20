import { response } from "../_lib/jiotv.js";

export function onRequestGet() {
  return response({ success: true, service: "Dreamly5 JioTV EPG", platform: "Cloudflare Pages Functions", timezone: "Asia/Kolkata" });
}
