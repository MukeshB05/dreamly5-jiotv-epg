import { getEpg, getCachedXmltvEpg, indiaDateString, response } from "../../_lib/jiotv.js";

export async function onRequestGet(context) {
  const { request, params } = context;
  try {
    const url = new URL(request.url);
    const date = url.searchParams.get("date") || indiaDateString();
    const data = await getCachedXmltvEpg(context.env, params.channelId, date) || await getEpg(params.channelId, date);
    const now = Date.now();
    const current = data.programmes.find(p => p.start != null && p.end != null && p.start <= now && now < p.end) || null;
    const upcoming = data.programmes.filter(p => p.start != null && p.start > now);
    return response({
      success: true,
      channel_id: data.channelId,
      date: data.date,
      timezone: "Asia/Kolkata",
      total: data.programmes.length,
      current,
      upcoming,
      programmes: data.programmes
    });
  } catch (error) {
    return response({ success: false, error: error.message }, 400);
  }
}
