import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";
import { normalizePlanPiece } from "./src/planPieces.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMAGE_MODELS = ["gpt-image-2.6-sunburst", "gpt-image-2.6-flare"];
const LAYOUT_MODELS = ["gpt-4.1", "gpt-4.1-mini"];
const VISION_PROMPT = `Inspect these remodel photos of one room. Return a single JSON object and nothing else.
Schema:
{"room_type":"bathroom or kitchen or unknown","fixtures":["short names of visible fixtures"],"visible":{"tub":false,"shower":false,"vanity":false,"tile":false,"cabinets":false,"countertop":false,"appliances":false},"condition":"one sentence","length_ft":null,"width_ft":null,"height_ft":null,"length_low_ft":null,"length_high_ft":null,"width_low_ft":null,"width_high_ft":null,"height_low_ft":null,"height_high_ft":null,"confidence":"low or medium or high","notes":"the size cue, or why the size is unknown"}
Rules:
- length and width are the floor footprint in feet. height is the ceiling.
- Use null for any dimension you cannot support from the photo. Never invent a precise measurement.
- confidence is high only when a clear reference and most of the floor are visible.
- fixtures must be visible. A bathtub is not a shower. Cabinets are not a countertop. Tile means tile you can see.`;
const LAYOUT_PROMPT = `You are drawing an architect's floor plan of this one room, the way a property map shows a room from above. Match the photo. Do not invent a different room.

Return JSON only:
{"note":"one sentence about the furniture that belongs on a plan","door":"south","walkway":{"x":0.5,"y":0.45,"label":"Open floor"},"pieces":[{"label":"Bed","x":0.1,"y":0.08,"w":0.42,"h":0.34,"tone":"wood","clear":true}]}

Coordinates are fractions of the room, 0 to 1. x,y is the top-left of a piece. w and h are its floor footprint.
x runs left to right as seen in the photo. y = 0 is the far wall. y = 1 is the near edge, closest to the camera.
A counter or cooktop that fills the bottom foreground of the photo is an island close to the camera: y around 0.62 to 0.82. Do not move that cooktop onto the far wall.
A faucet, sink, or backsplash against the far wall stays on the back counter: y around 0 to 0.16.
Appliances stacked on the right side of the photo sit on the right wall, x around 0.72 to 0.9.

A floor plan is a map. It shows only built-in fixtures and large furniture:
Bed, Sofa, Table, Desk, Wardrobe, Counter, Island, Sink, Hob, Oven, Fridge, Vanity, Toilet, Bathtub, Shower.
The label must be exactly one of those words.

Leave out everything else. Never include toys, stuffed animals, a giraffe or any animal, plants, flowers, art, rugs, lamps, curtains, pillows, towels, mirrors, baskets, or decoration. If a child's room has a toy in the middle of the floor, that floor stays empty on the plan.
Do not add a fridge, table, tub, or shower unless it is in the frame. If you see an island, label it Island and put the hob on that island, not on the back counter.
Use 2 to 6 pieces. If no door is visible, set door to south. Put the walkway on the open floor, not on top of a piece.
tone is water, steel, wood, tile, or stone.
Set clear to true only when that object is large and unmistakable. Set clear to false when it is small, far away, or tucked in an alcove.`;

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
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
  if (editing) {
    payload.images = images.slice(0, 3).map((imageUrl) => ({ image_url: imageUrl }));
  }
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

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function cleanLayout(data) {
  const tones = new Set(["water", "steel", "wood", "tile", "stone"]);
  const pieces = (Array.isArray(data.pieces) ? data.pieces : []).slice(0, 8).flatMap((piece) => {
    const named = normalizePlanPiece(piece?.label);
    if (!named) return [];
    return [{
      label: named.label,
      kind: named.kind,
      x: clamp(piece.x, 0, 0.9, 0.1),
      y: clamp(piece.y, 0, 0.9, 0.1),
      w: clamp(piece.w, 0.08, 0.85, 0.2),
      h: clamp(piece.h, 0.06, 0.6, 0.14),
      tone: tones.has(piece.tone) ? piece.tone : "stone",
      clear: piece.clear !== false && !(/toilet|wc|shower|tub|bath/i.test(named.label) && Number(piece.y) < 0.3),
    }];
  });
  if (!pieces.length) throw new Error("This picture did not show furniture a floor plan can draw.");
  const door = ["north", "south", "east", "west"].includes(data.door) ? data.door : "south";
  const walk = data.walkway && typeof data.walkway === "object" ? data.walkway : {};
  return {
    note: String(data.note || "Pieces sit where they appear in the photo.").replace(/\s+/g, " ").trim().slice(0, 220),
    door,
    walkway: {
      x: clamp(walk.x, 0.15, 0.85, 0.5),
      y: clamp(walk.y, 0.15, 0.85, 0.5),
      label: String(walk.label || "Clear walkway").replace(/\s+/g, " ").trim().slice(0, 24) || "Clear walkway",
    },
    pieces,
  };
}

const QUESTION_PROMPT = `You are an interior designer standing in this room on a first visit. Look at the photograph and write the opening plus one spoken question for every id you are given.

Return JSON only:
{"opening":"two sentences about this exact photo","questions":[{"id":"scope","prompt":"one or two sentences, asked out loud"}]}

Rules:
- Mention only fixtures you can actually see in the photo.
- Do not ask the client to keep a tub, shower, cabinet, counter, or tile unless that choice is in the list for that id.
- Do not add ids. Do not paste the option list into the prompt.
- Sound like a designer talking, not a form.
- One prompt per id.`;

function cleanQuestions(data, ids) {
  const allowed = new Set(ids);
  const prompts = {};
  for (const item of Array.isArray(data.questions) ? data.questions : []) {
    const id = String(item?.id || "");
    const prompt = String(item?.prompt || "").replace(/\s+/g, " ").trim().slice(0, 420);
    if (allowed.has(id) && prompt) prompts[id] = prompt;
  }
  if (Object.keys(prompts).length < Math.min(3, ids.length)) {
    throw new Error("OpenAI did not write the questions from that photo.");
  }
  return {
    opening: String(data.opening || "").replace(/\s+/g, " ").trim().slice(0, 500),
    prompts,
  };
}

async function openaiQuestions(apiKey, model, image, slots) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [{
        role: "user",
        content: [
          { type: "text", text: `${QUESTION_PROMPT}\n\nDecisions:\n${JSON.stringify(slots)}` },
          { type: "image_url", image_url: { url: image } },
        ],
      }],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `OpenAI question request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const text = data.choices?.[0]?.message?.content || "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("OpenAI did not return questions.");
  return cleanQuestions(JSON.parse(text.slice(start, end + 1)), slots.map((item) => item.id));
}

async function openaiLayout(apiKey, model, image) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [{
        role: "user",
        content: [
          { type: "text", text: LAYOUT_PROMPT },
          { type: "image_url", image_url: { url: image } },
        ],
      }],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `OpenAI layout request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const text = data.choices?.[0]?.message?.content || "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("OpenAI did not return a layout.");
  return cleanLayout(JSON.parse(text.slice(start, end + 1)));
}

function openaiImagePlugin(apiKey) {
  return {
    name: "openai-image",
    configureServer(server) {
      server.middlewares.use("/api/openai-image", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "POST only" }));
          return;
        }
        try {
          if (!apiKey) {
            throw new Error("Add OPENAI_API_KEY to the project .env, then restart the dev server.");
          }
          const body = await readJson(req);
          const prompts = (Array.isArray(body.prompts) ? body.prompts : [body.prompt])
            .map((item) => String(item || ""))
            .filter(Boolean)
            .slice(0, 3);
          if (!prompts.length) throw new Error("A prompt is required.");
          async function one(prompt) {
            let lastError = "OpenAI could not generate that image.";
            for (const model of IMAGE_MODELS) {
              try {
                return await openaiImage(apiKey, model, prompt, body.images || []);
              } catch (error) {
                lastError = error.message;
                if (error.status && error.status !== 400 && error.status !== 404) break;
              }
            }
            throw new Error(lastError);
          }
          const images = await Promise.all(prompts.map(async (prompt, index) => {
            if (index) await new Promise((resolve) => setTimeout(resolve, index * 600));
            try {
              return await one(prompt);
            } catch (error) {
              return { error: error.message };
            }
          }));
          const urls = images.map((item) => (typeof item === "string" ? item : ""));
          if (!urls.some(Boolean)) {
            res.statusCode = 502;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: images.find((item) => item?.error)?.error || "OpenAI could not generate that image." }));
            return;
          }
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({
            image: urls.find(Boolean),
            images: urls,
            error: images.find((item) => item?.error)?.error || "",
          }));
        } catch (error) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: error.message || "OpenAI image request failed." }));
        }
      });
      server.middlewares.use("/api/openai-analyze", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "POST only" }));
          return;
        }
        try {
          if (!apiKey) throw new Error("Add OPENAI_API_KEY to the project .env, then restart the dev server.");
          const body = await readJson(req);
          const images = Array.isArray(body.images) ? body.images.slice(0, 3) : [];
          if (!images.length) throw new Error("Upload a photo first.");
          let lastError = "The vision model did not return usable JSON.";
          for (const model of LAYOUT_MODELS) {
            try {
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
                      ...images.map((url) => ({ type: "image_url", image_url: { url } })),
                    ],
                  }],
                }),
              });
              const data = await response.json().catch(() => ({}));
              if (!response.ok) throw new Error(data?.error?.message || `OpenAI vision request failed (${response.status}).`);
              const text = data.choices?.[0]?.message?.content || "";
              const start = text.indexOf("{");
              const end = text.lastIndexOf("}");
              if (start < 0 || end < start) throw new Error("The vision model did not return JSON.");
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ vision: JSON.parse(text.slice(start, end + 1)) }));
              return;
            } catch (error) {
              lastError = error.message;
            }
          }
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: lastError }));
        } catch (error) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: error.message || "OpenAI vision request failed." }));
        }
      });
      server.middlewares.use("/api/openai-questions", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "POST only" }));
          return;
        }
        try {
          if (!apiKey) throw new Error("Add OPENAI_API_KEY to the project .env, then restart the dev server.");
          const body = await readJson(req);
          const image = String(body.image || "");
          const slots = Array.isArray(body.slots) ? body.slots.slice(0, 12) : [];
          if (!image.startsWith("data:image/")) throw new Error("A photo is required before questions can be written.");
          if (!slots.length) throw new Error("No decisions were sent for this photo.");
          let lastError = "OpenAI could not write questions from that photo.";
          for (const model of LAYOUT_MODELS) {
            try {
              const questions = await openaiQuestions(apiKey, model, image, slots);
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ ...questions, model }));
              return;
            } catch (error) {
              lastError = error.message;
              if (error.status && error.status !== 400 && error.status !== 404) break;
            }
          }
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: lastError }));
        } catch (error) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: error.message || "OpenAI question request failed." }));
        }
      });
      server.middlewares.use("/api/openai-layout", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "POST only" }));
          return;
        }
        try {
          if (!apiKey) throw new Error("Add OPENAI_API_KEY to the project .env, then restart the dev server.");
          const body = await readJson(req);
          const image = String(body.image || "");
          if (!image.startsWith("data:image/")) throw new Error("A photo is required before the layout can be drawn.");
          let lastError = "OpenAI could not read a layout from that photo.";
          for (const model of LAYOUT_MODELS) {
            try {
              const layout = await openaiLayout(apiKey, model, image);
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ layout, model }));
              return;
            } catch (error) {
              lastError = error.message;
              if (error.status && error.status !== 400 && error.status !== 404) break;
            }
          }
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: lastError }));
        } catch (error) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: error.message || "OpenAI layout request failed." }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, "");
  return {
    plugins: [react(), openaiImagePlugin(env.OPENAI_API_KEY)],
    envDir: "..",
    server: { port: 5173 },
  };
});
