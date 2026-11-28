import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export async function callRemodel(body) {
  if (import.meta.env.DEV) {
    const path = body?.action === "analyze" ? "/api/openai-analyze" : "/api/openai-image";
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body?.action === "analyze" ? { images: body.images } : body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) throw new Error(payload.error || "The local remodel request failed.");
    return payload;
  }
  if (!supabase) {
    throw new Error("Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the project .env, then rebuild the live site.");
  }
  const { data, error } = await supabase.functions.invoke("remodel", { body });
  if (data?.error) throw new Error(data.error);
  if (error) {
    let detail = typeof error === "string" ? error : error.message;
    if (error.context && typeof error.context.json === "function") {
      const failed = await error.context.json().catch(() => ({}));
      if (failed?.error) detail = failed.error;
    }
    throw new Error(detail || "The remodel function failed.");
  }
  return data;
}
