import { getChannels, response } from "../../_lib/jiotv.js";

export async function onRequestGet() {
  try {
    const channels = await getChannels();
    return response({ success: true, total: channels.length, channels });
  } catch (error) {
    return response({ success: false, error: error.message }, 502);
  }
}
