import { getEpg, indiaDateString, response } from "../../../_lib/jiotv.js";

export async function onRequestGet({ params }) {
  try {
    const data = await getEpg(params.channelId, indiaDateString());
    const now = Date.now();
    const next = data.programmes.find(p => p.start != null && p.start > now) || null;
    return response({ success: true, channel_id: data.channelId, timezone: "Asia/Kolkata", next });
  } catch (error) {
    return response({ success: false, error: error.message }, 502);
  }
}
