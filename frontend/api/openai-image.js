const IMAGE_MODELS = ["gpt-image-2.6-sunburst", "gpt-image-2.6-flare"];

export const maxDuration = 60;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "POST only" });
    return;
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error: "OPENAI_API_KEY is not set on the live host. Add it as a server variable, without a VITE_ prefix, then redeploy.",
    });
    return;
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const prompts = (Array.isArray(body.prompts) ? body.prompts : [body.prompt])
      .map((item) => String(item || ""))
      .filter(Boolean)
      .slice(0, 3);
    if (!prompts.length) throw new Error("A prompt is required.");
    const images = await Promise.all(prompts.map(async (prompt, index) => {
      if (index) await new Promise((resolve) => setTimeout(resolve, index * 600));
      try {
        return await oneImage(apiKey, prompt, body.images || []);
      } catch (error) {
        return { error: error.message };
      }
    }));
    const urls = images.map((item) => (typeof item === "string" ? item : ""));
    if (!urls.some(Boolean)) {
      res.status(502).json({ error: images.find((item) => item?.error)?.error || "OpenAI could not generate that image." });
      return;
    }
    res.status(200).json({
      image: urls.find(Boolean),
      images: urls,
      error: images.find((item) => item?.error)?.error || "",
    });
  } catch (error) {
    res.status(500).json({ error: error.message || "OpenAI image request failed." });
  }
}

async function oneImage(apiKey, prompt, images) {
  let lastError = "OpenAI could not generate that image.";
  for (const model of IMAGE_MODELS) {
    try {
      return await openaiImage(apiKey, model, prompt, images);
    } catch (error) {
      lastError = error.message;
      if (error.status && error.status !== 400 && error.status !== 404) break;
    }
  }
  throw new Error(lastError);
}

async function openaiImage(apiKey, model, prompt, images) {
  const editing = Array.isArray(images) && images.length > 0;
  const payload = {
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
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `OpenAI image request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const item = data.data?.[0];
  if (item?.b64_json) return `data:image/jpeg;base64,${item.b64_json}`;
  if (item?.url) return item.url;
  throw new Error("OpenAI returned no image.");
}
