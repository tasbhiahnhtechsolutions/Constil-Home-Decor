import { createClient } from "@insforge/sdk";

const baseUrl = import.meta.env.VITE_INSFORGE_URL;
const anonKey = import.meta.env.VITE_INSFORGE_ANON_KEY;

export const insforgeConfigured = Boolean(baseUrl && anonKey);

export const insforge = insforgeConfigured
  ? createClient({ baseUrl, anonKey })
  : null;

export async function callRemodel(body) {
  if (!insforge) {
    throw new Error("Add VITE_INSFORGE_URL and VITE_INSFORGE_ANON_KEY to the project .env, then restart the dev server.");
  }
  const { data, error } = await insforge.functions.invoke("remodel", { body });
  const payload = data?.data && !data.action ? data.data : data;
  if (payload?.error) throw new Error(payload.error);
  if (error) {
    const detail = typeof error === "string" ? error : error.message || error.error || error.details;
    throw new Error(detail || "The remodel function failed.");
  }
  return payload;
}
