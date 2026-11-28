const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VISION_MODELS = ["gpt-4.1", "gpt-4.1-mini"];
const IMAGE_MODELS = ["gpt-image-2.6-sunburst", "gpt-image-2.6-flare"];

const VISION_PROMPT = `Inspect these remodel photos of one room. Return a single JSON object and nothing else.
{"room_type":"bathroom or kitchen or unknown","fixtures":["short names of visible fixtures"],"visible":{"tub":false,"shower":false,"vanity":false,"tile":false,"cabinets":false,"countertop":false,"appliances":false},"condition":"one sentence","length_ft":null,"width_ft":null,"height_ft":null,"length_low_ft":null,"length_high_ft":null,"width_low_ft":null,"width_high_ft":null,"height_low_ft":null,"height_high_ft":null,"confidence":"low or medium or high","notes":"the size cue, or why the size is unknown"}
Use null when a measurement is not visible. Never invent a precise size. List only fixtures you can see. A bathtub is not a shower. Cabinets are not a countertop.`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

async function analyze(apiKey: string, images: string[]) {
  if (!images.length) throw new Error("Upload a photo first.");
  let lastError = "The vision model did not return usable JSON.";
  for (const model of VISION_MODELS) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [{
          role: "user",
          content: [
            { type: "text", text: VISION_PROMPT },
            ...images.slice(0, 3).map((url) => ({ type: "image_url", image_url: { url } })),
          ],
        }],
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      lastError = data?.error?.message || `OpenAI vision request failed (${response.status}).`;
      continue;
    }
    const text = data.choices?.[0]?.message?.content || "";
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end < start) {
      lastError = "The vision model did not return JSON.";
      continue;
    }
    return { vision: JSON.parse(text.slice(start, end + 1)) };
  }
  throw new Error(lastError);
}

async function draw(apiKey: string, model: string, prompt: string, images: string[]) {
  const editing = images.length > 0;
  const payload: Record<string, unknown> = {
    model,
    prompt,
    size: "1536x1024",
    quality: "medium",
    output_format: "jpeg",
  };
  if (editing) payload.images = images.slice(0, 3).map((imageUrl) => ({ image_url: imageUrl }));
  const response = await fetch(editing
    ? "https://api.openai.com/v1/images/edits"
    : "https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `OpenAI image request failed (${response.status}).`);
    (error as { status?: number }).status = response.status;
    throw error;
  }
  const item = data.data?.[0];
  if (item?.b64_json) return `data:image/jpeg;base64,${item.b64_json}`;
  if (item?.url) return item.url;
  throw new Error("OpenAI returned no image.");
}

async function imagesFor(apiKey: string, body: { prompt?: string; prompts?: string[]; images?: string[] }) {
  const prompts = (Array.isArray(body.prompts) ? body.prompts : [body.prompt])
    .map((item) => String(item || ""))
    .filter(Boolean)
    .slice(0, 3);
  if (!prompts.length) throw new Error("A prompt is required.");
  const made = await Promise.all(prompts.map(async (prompt, index) => {
    if (index) await new Promise((resolve) => setTimeout(resolve, index * 600));
    let lastError = "OpenAI could not generate that image.";
    for (const model of IMAGE_MODELS) {
      try {
        return await draw(apiKey, model, prompt, body.images || []);
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        const status = (error as { status?: number }).status;
        if (status && status !== 400 && status !== 404) break;
      }
    }
    return { error: lastError };
  }));
  const urls = made.map((item) => (typeof item === "string" ? item : ""));
  if (!urls.some(Boolean)) {
    return { error: made.find((item) => typeof item !== "string")?.error || "OpenAI could not generate that image.", status: 502 };
  }
  return {
    image: urls.find(Boolean),
    images: urls,
    error: made.find((item) => typeof item !== "string")?.error || "",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return json({ error: "Set OPENAI_API_KEY with supabase secrets set, then redeploy the remodel function." }, 500);
  try {
    const body = await req.json();
    if (body.action === "analyze") return json(await analyze(apiKey, body.images || []));
    if (body.action === "image") {
      const drawn = await imagesFor(apiKey, body);
      if (drawn.status) return json({ error: drawn.error }, drawn.status);
      return json(drawn);
    }
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
