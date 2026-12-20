const CHANNELS_URL = "https://jiotv.data.cdn.jio.com/apis/v3.0/getMobileChannelList/get/?os=android&devicetype=phone&usertype=tvYR7NSNn7rymo3F";
const EPG_URL = "https://jiotv.data.cdn.jio.com/apis/v1.3/getepg/get/";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*"
    }
  });
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      "accept": "application/json, text/plain, */*",
      "user-agent": "Mozilla/5.0 Dreamly5-EPG/1.1"
    }
  });
  if (!response.ok) throw new Error(`JioTV upstream returned HTTP ${response.status}`);
  const raw = await response.text();
  try { return JSON.parse(raw); }
  catch { throw new Error("JioTV returned a non-JSON response"); }
}

function asArray(payload) {
  if (Array.isArray(payload)) return payload;
  for (const key of ["channels", "channelList", "result", "data", "list"]) {
    if (Array.isArray(payload?.[key])) return payload[key];
  }
  return [];
}

export function normalizeChannel(item) {
  const id = item.id ?? item.channel_id ?? item.channelId ?? item.channelID;
  const name = item.name ?? item.channel_name ?? item.channelName ?? item.title;
  const logo = item.logo ?? item.logoUrl ?? item.logo_url ?? item.image ?? item.channel_logo ?? "";
  return {
    id: id == null ? "" : String(id),
    name: name == null ? `Channel ${id ?? ""}` : String(name),
    logo: typeof logo === "string" ? logo : "",
    language: item.language ?? item.lang ?? "",
    genre: item.genre ?? item.category ?? item.channelCategory ?? ""
  };
}

function firstDefined(obj, keys) {
  for (const key of keys) if (obj?.[key] != null) return obj[key];
  return null;
}

function toEpoch(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
  const numeric = Number(value);
  if (Number.isFinite(numeric) && String(value).trim() !== "") return numeric < 1e12 ? numeric * 1000 : numeric;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function normalizeProgramme(item, index) {
  const start = toEpoch(firstDefined(item, ["starttime", "startTime", "start_time", "start", "begin", "startDate"]));
  const end = toEpoch(firstDefined(item, ["endtime", "endTime", "end_time", "end", "stop", "endDate"]));
  return {
    id: String(item.id ?? item.program_id ?? `${start ?? "na"}-${index}`),
    title: String(firstDefined(item, ["showname", "showName", "title", "program", "programme", "name", "event_name"]) ?? "Programme information unavailable"),
    description: String(firstDefined(item, ["description", "desc", "synopsis", "summary"]) ?? ""),
    category: String(firstDefined(item, ["genre", "category", "program_type"]) ?? ""),
    image: String(firstDefined(item, ["image", "poster", "thumbnail", "showImage", "imageUrl"]) ?? ""),
    start,
    end
  };
}

function extractProgrammes(payload) {
  let list = Array.isArray(payload) ? payload : [];
  if (!list.length && payload && typeof payload === "object") {
    for (const key of ["epg", "programs", "programmes", "events", "data", "result", "schedule"]) {
      if (Array.isArray(payload[key])) { list = payload[key]; break; }
    }
  }
  if (!list.length && payload && typeof payload === "object") {
    const candidate = Object.values(payload).find(Array.isArray);
    if (candidate) list = candidate;
  }
  return list.map(normalizeProgramme).filter(p => p.start != null || p.end != null)
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
}

export function indiaDateString(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(date);
}

export function getOffset(dateString) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) throw new Error("date must use YYYY-MM-DD");
  const selected = new Date(`${dateString}T00:00:00Z`);
  if (Number.isNaN(selected.getTime()) || selected.toISOString().slice(0, 10) !== dateString) {
    throw new Error("Invalid date");
  }
  const today = new Date(`${indiaDateString()}T00:00:00Z`);
  return Math.round((selected.getTime() - today.getTime()) / 86400000);
}

export async function getChannels() {
  const payload = await fetchJson(CHANNELS_URL);
  const channels = asArray(payload).map(normalizeChannel).filter(c => c.id);
  if (!channels.length) {
    throw new Error("No channels found. JioTV channel-list response may have changed or access may be restricted.");
  }
  return channels;
}

export async function getEpg(channelId, date) {
  const offset = getOffset(date);
  const url = new URL(EPG_URL);
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("channel_id", String(channelId));
  const payload = await fetchJson(url);
  return {
    channelId: String(channelId),
    date,
    offset,
    programmes: extractProgrammes(payload)
  };
}

export function response(data, status = 200) {
  return json(data, status);
}


function decodeXml(value = "") {
  return String(value)
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function xmltvTime(value) {
  const match = String(value || "").match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
  if (!match) return null;
  const [, y, mo, d, h, mi, se, zone = "+0000"] = match;
  const sign = zone[0] === "-" ? -1 : 1;
  const offset = sign * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3, 5)));
  return Date.UTC(+y, +mo - 1, +d, +h, +mi, +se) - offset * 60000;
}

function xmlAttr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return tag.match(new RegExp(`\\b${escaped}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1] || "";
}

function xmlTag(block, name) {
  const match = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, "").trim()) : "";
}

function istDayBounds(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("date must use YYYY-MM-DD");
  const [y, m, d] = date.split("-").map(Number);
  const start = Date.UTC(y, m - 1, d) - 330 * 60000;
  return { start, end: start + 86400000 };
}

export async function getCachedXmltvEpg(env, channelId, date) {
  if (!env?.EPG_BUCKET) return null;
  const object = await env.EPG_BUCKET.get("epg/jioepg.xml.gz");
  if (!object) return null;
  const bytes = await object.arrayBuffer();
  let xml;
  const view = new Uint8Array(bytes);
  if (view.length >= 2 && view[0] === 0x1f && view[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    xml = await new Response(stream).text();
  } else {
    xml = new TextDecoder().decode(bytes);
  }
  if (!xml.includes("<tv") || !xml.includes("<programme")) throw new Error("Cached XMLTV file is invalid or empty");

  const id = String(channelId).toLowerCase();
  const programmeBlocks = xml.match(/<programme\b[^>]*>[\s\S]*?<\/programme>/gi) || [];
  const { start: dayStart, end: dayEnd } = istDayBounds(date);
  const programmes = [];
  let index = 0;
  for (const block of programmeBlocks) {
    const opening = block.match(/^<programme\b[^>]*>/i)?.[0] || "";
    const xmlId = xmlAttr(opening, "channel").toLowerCase();
    const numericSuffix = xmlId.match(/(?:^|[^\d])(\d+)$/)?.[1];
    if (xmlId !== id && numericSuffix !== id) continue;
    const start = xmltvTime(xmlAttr(opening, "start"));
    const end = xmltvTime(xmlAttr(opening, "stop"));
    if (start == null || end == null || end <= dayStart || start >= dayEnd) continue;
    const title = xmlTag(block, "title") || "Programme information unavailable";
    const description = xmlTag(block, "desc");
    const category = xmlTag(block, "category");
    const icon = block.match(/<icon\b[^>]*>/i)?.[0] || "";
    programmes.push({ id: `${xmlId}-${start}-${index++}`, title, description, category, image: xmlAttr(icon, "src"), start, end });
  }
  programmes.sort((a, b) => a.start - b.start);
  if (!programmes.length) return null;
  return { channelId: String(channelId), date, offset: null, programmes, source: "xmltv-cache" };
}

export async function getXmltvCacheStatus(env) {
  if (!env?.EPG_BUCKET) return { configured: false, updatedAt: null, source: null };
  const object = await env.EPG_BUCKET.get("epg/metadata.json");
  if (!object) return { configured: true, updatedAt: null, source: null };
  try { return { configured: true, ...(await object.json()) }; }
  catch { return { configured: true, updatedAt: null, source: null }; }
}
