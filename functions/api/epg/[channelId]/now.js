import { getEpg, indiaDateString, response } from "../../../_lib/jiotv.js";

export async function onRequestGet({ params }) {
  try {
    const data = await getEpg(params.channelId, indiaDateString());
    const now = Date.now();
    const current = data.programmes.find(p => p.start != null && p.end != null && p.start <= now && now < p.end) || null;
    return response({ success: true, channel_id: data.channelId, timezone: "Asia/Kolkata", current });
  } catch (error) {
    return response({ success: false, error: error.message }, 502);
  }
}
