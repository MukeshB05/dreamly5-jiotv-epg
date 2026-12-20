const SOURCE_URL = "https://avkb.short.gy/jioepg.xml.gz";
const OBJECT_KEY = "epg/jioepg.xml.gz";
const META_KEY = "epg/metadata.json";

async function refresh(env) {
  const response = await fetch(env.EPG_SOURCE_URL || SOURCE_URL, {
    headers: { "accept": "application/gzip, application/octet-stream, */*", "user-agent": "Dreamly5-EPG-Updater/1.0" },
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`EPG source returned HTTP ${response.status}`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 100) throw new Error("EPG source returned an unexpectedly small file");
  const view = new Uint8Array(bytes);
  const gzip = view[0] === 0x1f && view[1] === 0x8b;
  const textStart = new TextDecoder().decode(view.slice(0, Math.min(view.length, 256))).trimStart();
  if (!gzip && !textStart.startsWith("<?xml") && !textStart.startsWith("<tv")) {
    throw new Error("Downloaded file is not a valid XMLTV or gzip payload");
  }
  await env.EPG_BUCKET.put(OBJECT_KEY, bytes, {
    httpMetadata: { contentType: gzip ? "application/gzip" : "application/xml", cacheControl: "public, max-age=3600" },
    customMetadata: { source: env.EPG_SOURCE_URL || SOURCE_URL, updatedAt: new Date().toISOString() },
  });
  const metadata = {
    updatedAt: new Date().toISOString(),
    source: env.EPG_SOURCE_URL || SOURCE_URL,
    bytes: bytes.byteLength,
    format: gzip ? "gzip" : "xml",
    status: "success",
  };
  await env.EPG_BUCKET.put(META_KEY, JSON.stringify(metadata), { httpMetadata: { contentType: "application/json" } });
  return metadata;
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(refresh(env).catch(async (error) => {
      const failure = { updatedAt: new Date().toISOString(), source: env.EPG_SOURCE_URL || SOURCE_URL, status: "error", error: error.message };
      await env.EPG_BUCKET.put(META_KEY, JSON.stringify(failure), { httpMetadata: { contentType: "application/json" } });
    }));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return Response.json({ ok: true, service: "Dreamly5 EPG daily updater" });
    if (url.pathname === "/refresh" && request.method === "POST") {
      if (!env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${env.CRON_SECRET}`) {
        return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }
      try { return Response.json({ success: true, ...(await refresh(env)) }); }
      catch (error) { return Response.json({ success: false, error: error.message }, { status: 502 }); }
    }
    return new Response("Not found", { status: 404 });
  },
};
