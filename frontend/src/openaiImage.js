export async function readQuestions({ image, slots }) {
  const response = await fetch("/api/openai-questions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image, slots }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    throw new Error(payload.error || "Could not write questions from that photo.");
  }
  return payload;
}

export async function readLayout(image) {
  const response = await fetch("/api/openai-layout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    throw new Error(payload.error || "Could not read a layout from that photo.");
  }
  return payload.layout;
}

export async function generateImage({ prompt, prompts, images = [] }) {
  if (!import.meta.env.DEV) {
    const { callRemodel } = await import("./api");
    return callRemodel({ action: "image", prompt, prompts, images });
  }
  const response = await fetch("/api/openai-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, prompts, images }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    const missing = response.status === 404
      ? "The live site has no image server. The key in .env only runs on the local dev server."
      : "";
    throw new Error(payload.error || missing || `OpenAI could not generate that image (${response.status}).`);
  }
  return payload;
}
