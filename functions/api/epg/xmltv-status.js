import { getXmltvCacheStatus, response } from "../../_lib/jiotv.js";

export async function onRequestGet({ env }) {
  try {
    const status = await getXmltvCacheStatus(env);
    return response({ success: true, ...status });
  } catch (error) {
    return response({ success: false, error: error.message }, 500);
  }
}
