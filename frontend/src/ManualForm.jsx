import { useMemo, useRef, useState } from "react";
import { generateImage } from "./openaiImage";
import { Estimate, Generating, Lightbox } from "./PhotoFlow";
import { BATH_PRESETS, BATH_ROOMS, HOME_PRESETS, HOME_ROOMS, ROOM_FORM_CHOICES, layoutPlanPrompt, manualEstimate, manualPlanFixtures, manualPrompt, parseBudget } from "./logic";

const MANUAL_BUDGETS = ["Under $1,000", "$1,000 - $5,000", "$5,000 - $10,000", "$10,000 - $20,000", "$20,000+"];
const MANUAL_BUDGET_VALUE = {
  "Under $1,000": 1000,
  "$1,000 - $5,000": 3000,
  "$5,000 - $10,000": 7500,
  "$10,000 - $20,000": 15000,
  "$20,000+": 25000,
};
const GREETING = "Hi. I'm your designer for this room. We'll go one question at a time, the way I would on a first visit. Are we shaping a home room, or a bathroom?";

function talkFor(roomType, category = "home") {
  const choices = ROOM_FORM_CHOICES[roomType]
    || ROOM_FORM_CHOICES[category === "bath" ? "Guest Bathroom" : "Living Room"];
  const questions = [
    {
      id: "style",
      prompt: `If I were dressing this ${roomType}, which mood should I design toward?`,
      options: choices.styles,
    },
    {
      id: "palette",
      prompt: "When you walk in, what colors should greet you? I'll keep the rest of the room quiet around that palette.",
      options: choices.palettes,
    },
  ];
  if (choices.layouts?.length) {
    questions.push({
      id: "layout",
      prompt: "How does the room sit? Long and narrow, or more open? That changes where I place the pieces.",
      options: choices.layouts,
    });
  }
  questions.push(
    {
      id: "feature",
      prompt: "If I could only get one thing right, what should be the hero of the room?",
      options: choices.features,
    },
    {
      id: "budget",
      prompt: "Let's be honest about budget before I draw. Which range should I design inside? This stays a planning range, not a contractor quote.",
      options: [...MANUAL_BUDGETS, "Custom"],
    },
    {
      id: "notes",
      prompt: "Anything I must not miss? A material, a fixture, or a color you love. Or tell me nothing specific.",
      options: ["Nothing specific"],
      freeText: true,
    },
  );
  return questions;
}

export default function ManualForm() {
  const [category, setCategory] = useState("home");
  const [roomType, setRoomType] = useState(HOME_ROOMS[0]);
  const [phase, setPhase] = useState("category");
  const [questions, setQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [messages, setMessages] = useState([{ role: "assistant", content: GREETING }]);
  const [typed, setTyped] = useState("");
  const [customBudget, setCustomBudget] = useState(5000);
  const [awaitingBudget, setAwaitingBudget] = useState(false);
  const [size, setSize] = useState("Small");
  const [preset, setPreset] = useState(HOME_PRESETS.Small[0].join("x"));
  const [custom, setCustom] = useState({ length: 16, width: 14, height: 9 });
  const [sizeReady, setSizeReady] = useState(false);
  const [planImage, setPlanImage] = useState("");
  const [planOpen, setPlanOpen] = useState(false);
  const [planStatus, setPlanStatus] = useState("");
  const [images, setImages] = useState(["", "", ""]);
  const [picked, setPicked] = useState(0);
  const [variationNote, setVariationNote] = useState("");
  const layoutToken = useRef(0);
  const [imageUrl, setImageUrl] = useState("");
  const [fullView, setFullView] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  const rooms = category === "home" ? HOME_ROOMS : BATH_ROOMS;
  const activeRoom = roomType || rooms[0];
  const presets = category === "home" ? HOME_PRESETS : BATH_PRESETS;
  const safe = useMemo(
    () => ROOM_FORM_CHOICES[activeRoom] || ROOM_FORM_CHOICES[category === "bath" ? "Guest Bathroom" : "Living Room"],
    [activeRoom, category],
  );
  const [length, width] = size === "Custom Range"
    ? [Number(custom.length), Number(custom.width)]
    : String(preset).split("x").map(Number);
  const height = Number(custom.height) || (category === "home" ? 9 : 8);
  const budgetOption = answers.budget || "$1,000 - $5,000";
  const budget = budgetOption === "Custom" ? Number(customBudget) : (MANUAL_BUDGET_VALUE[budgetOption] ?? parseBudget(budgetOption));
  const styleValue = answers.style || safe.styles[0];
  const paletteValue = answers.palette || safe.palettes[0];
  const featureValue = answers.feature || safe.features[0];
  const layoutValue = answers.layout || safe.layouts?.[0] || "";
  const question = phase === "talk" ? questions[index] : null;
  const estimate = sizeReady && length > 0 && width > 0
    ? manualEstimate({
      category,
      roomType: activeRoom,
      length,
      width,
      height,
      feature: featureValue,
      palette: paletteValue,
      budget,
    })
    : null;

  function resetConversation() {
    requestId.current += 1;
    setCategory("home");
    setRoomType(HOME_ROOMS[0]);
    setPhase("category");
    setQuestions([]);
    setIndex(0);
    setAnswers({});
    setMessages([{ role: "assistant", content: GREETING }]);
    setTyped("");
    setCustomBudget(5000);
    setAwaitingBudget(false);
    setSize("Small");
    setPreset(HOME_PRESETS.Small[0].join("x"));
    setCustom({ length: 16, width: 14, height: 9 });
    setSizeReady(false);
    setPlanImage("");
    setPlanOpen(false);
    setPlanStatus("");
    setImages(["", "", ""]);
    setPicked(0);
    setVariationNote("");
    layoutToken.current += 1;
    setImageUrl("");
    setFullView(false);
    setError("");
    setBusy(false);
  }

  function chooseCategory(next) {
    const nextRooms = next === "home" ? HOME_ROOMS : BATH_ROOMS;
    const label = next === "home" ? "A home room" : "A bathroom";
    setCategory(next);
    setRoomType(nextRooms[0]);
    setSize("Small");
    setPreset((next === "home" ? HOME_PRESETS : BATH_PRESETS).Small[0].join("x"));
    setCustom(next === "home" ? { length: 16, width: 14, height: 9 } : { length: 8, width: 6, height: 8 });
    setPhase("room");
    setMessages([
      ...messages,
      { role: "user", content: label },
      { role: "assistant", content: next === "home"
        ? "Good. Which room am I designing? I'll keep every later choice specific to that space."
        : "Good. Which bathroom am I designing? A powder room and a primary bath are very different jobs." },
    ]);
    setTyped("");
  }

  function chooseRoom(room, nextCategory = category) {
    const nextQuestions = talkFor(room, nextCategory);
    if (nextCategory !== category) {
      setCategory(nextCategory);
      setSize("Small");
      setPreset((nextCategory === "home" ? HOME_PRESETS : BATH_PRESETS).Small[0].join("x"));
      setCustom(nextCategory === "home" ? { length: 16, width: 14, height: 9 } : { length: 8, width: 6, height: 8 });
    }
    setRoomType(room);
    setQuestions(nextQuestions);
    setIndex(0);
    setPhase("talk");
    setMessages([
      ...messages,
      { role: "user", content: room },
      { role: "assistant", content: nextQuestions[0].prompt },
    ]);
    setTyped("");
  }

  function recordAnswer(text) {
    const answer = text.trim();
    if (!answer || !question) return;
    if (question.id === "budget" && answer === "Custom") {
      setAwaitingBudget(true);
      return;
    }
    const nextAnswers = { ...answers, [question.id]: answer };
    const nextIndex = index + 1;
    const nextMessages = [...messages, { role: "user", content: answer }];
    if (nextIndex < questions.length) {
      nextMessages.push({ role: "assistant", content: questions[nextIndex].prompt });
      setPhase("talk");
    } else {
      nextMessages.push({ role: "assistant", content: "That's the design. One practical thing before I draw: which size is closest? You don't need a tape measure." });
      setPhase("size");
    }
    setAnswers(nextAnswers);
    setIndex(nextIndex);
    setMessages(nextMessages);
    setTyped("");
    setAwaitingBudget(false);
  }

  function confirmBudget(event) {
    event.preventDefault();
    const amount = Number(customBudget);
    if (!amount || !question) return;
    const nextAnswers = { ...answers, budget: "Custom" };
    const nextIndex = index + 1;
    const nextMessages = [...messages, { role: "user", content: `$${amount.toLocaleString()}` }];
    if (nextIndex < questions.length) {
      nextMessages.push({ role: "assistant", content: questions[nextIndex].prompt });
      setPhase("talk");
    } else {
      nextMessages.push({ role: "assistant", content: "That's the design. One practical thing before I draw: which size is closest? You don't need a tape measure." });
      setPhase("size");
    }
    setAnswers(nextAnswers);
    setIndex(nextIndex);
    setMessages(nextMessages);
    setAwaitingBudget(false);
  }

  function clearDesign() {
    requestId.current += 1;
    layoutToken.current += 1;
    setSizeReady(false);
    setPlanImage("");
    setPlanOpen(false);
    setPlanStatus("");
    setImages(["", "", ""]);
    setPicked(0);
    setVariationNote("");
    setImageUrl("");
  }

  async function drawPlan() {
    const token = ++layoutToken.current;
    setPlanImage("");
    setPlanOpen(false);
    setPlanStatus("Drawing the floor plan...");
    try {
      const prompt = layoutPlanPrompt({
        roomType: activeRoom,
        style: styleValue,
        palette: paletteValue,
        fixtures: manualPlanFixtures({
          category,
          roomType: activeRoom,
          feature: featureValue,
          layout: category === "bath" ? layoutValue : "",
          notes: answers.notes,
        }),
        length,
        width,
      });
      const result = await generateImage({ prompt });
      if (token !== layoutToken.current) return;
      if (!result.image) throw new Error("Could not draw the floor plan.");
      setPlanImage(result.image);
      setPlanStatus("");
    } catch (err) {
      if (token !== layoutToken.current) return;
      setPlanStatus(err.message);
    }
  }

  function confirmSize() {
    if (length <= 0 || width <= 0) return;
    setSizeReady(true);
    setImages(["", "", ""]);
    setPicked(0);
    setVariationNote("");
    setImageUrl("");
    setError("");
    drawPlan();
  }

  async function generate() {
    const id = ++requestId.current;
    setBusy(true);
    setError("");
    setImageUrl("");
    setImages(["", "", ""]);
    setPicked(0);
    setVariationNote("");
    const spoken = Object.entries(answers)
      .filter(([, value]) => String(value || "").trim() && value !== "Nothing specific")
      .map(([key, value]) => `${key}: ${value}`)
      .join(". ");
    const prompt = `${manualPrompt(
      category, activeRoom, styleValue, length, width, height,
      category === "home" ? paletteValue : layoutValue,
      featureValue, budget, answers.notes === "Nothing specific" ? "" : answers.notes, category === "home" ? "" : paletteValue,
    )} The client said, in their own words: ${spoken}. Wide view of the whole room so the main fixtures are easy to recognize.`;
    const notes = [
      "Variation 1. Follow the client's words closely.",
      "Variation 2. Keep the same room and pieces, with a different material and color mix.",
      "Variation 3. Keep the same room and pieces, with a third realistic finish.",
    ];
    try {
      const result = await generateImage({ prompts: notes.map((note) => `${prompt} ${note}`), images: [] });
      if (id !== requestId.current) return;
      const ready = [0, 1, 2].map((item) => result.images?.[item] || (item === 0 ? result.image : "") || "");
      setImages(ready);
      const firstIndex = ready.findIndex(Boolean);
      if (firstIndex < 0) throw new Error(result.error || "Could not generate the three variations. Try again.");
      setPicked(firstIndex);
      setImageUrl(ready[firstIndex]);
      const count = ready.filter(Boolean).length;
      if (count < 3) setVariationNote(`${count} of 3 variations came back. ${result.error || "Try update to fetch the missing ones."}`);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err.message);
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }

  return (
    <div className="panel">
      <div className="split">
        <div>
          <div className="panel-head">
            <div>
              <h2>Design without a photo</h2>
              <p className="muted">I'll ask like a designer on a first visit. After the size, I draw a floor plan from your choices, then the pictures.</p>
            </div>
            <button type="button" className="btn ghost" onClick={resetConversation}>Start over</button>
          </div>
          {messages.map((message, messageIndex) => (
            <p key={messageIndex} className={`bubble ${message.role}`}>{message.content}</p>
          ))}
          {phase === "category" && (
            <div className="ask">
              <p className="muted">Choose one, or type your own. Your words go into the design.</p>
              <div className="chip-grid">
                <button type="button" className="chip" onClick={() => chooseCategory("home")}>A home room</button>
                <button type="button" className="chip" onClick={() => chooseCategory("bath")}>A bathroom</button>
              </div>
              <form onSubmit={(event) => { event.preventDefault(); const value = typed.trim(); if (!value) return; const bath = /bath|washroom|toilet|powder|shower/i.test(value); const next = bath ? "bath" : "home"; if (/^(a )?(home( room)?|bathroom|bath)$/i.test(value)) chooseCategory(next); else chooseRoom(value, next); }}>
                <input value={typed} placeholder="Type your own answer" onChange={(event) => setTyped(event.target.value)} />
                <button className="btn ghost" type="submit">Send</button>
              </form>
            </div>
          )}
          {phase === "room" && (
            <div className="ask">
              <p className="muted">Choose one, or type your own. Your words go into the design.</p>
              <div className="room-grid">
                {rooms.map((room) => (
                  <button type="button" key={room} className="tile" onClick={() => chooseRoom(room)}>{room}</button>
                ))}
              </div>
              <form onSubmit={(event) => { event.preventDefault(); const value = typed.trim(); if (!value) return; chooseRoom(value); setTyped(""); }}>
                <input value={typed} placeholder="Type your own answer" onChange={(event) => setTyped(event.target.value)} />
                <button className="btn ghost" type="submit">Send</button>
              </form>
            </div>
          )}
          {question && !awaitingBudget && (
            <div className="ask">
              <p className="muted">Choose one, or type your own. Your words go into the design.</p>
              <div className="chip-grid">
                {question.options.map((option) => (
                  <button type="button" key={option} className="chip" onClick={() => recordAnswer(option)}>{option}</button>
                ))}
              </div>
              <form onSubmit={(event) => { event.preventDefault(); recordAnswer(typed); }}>
                <input value={typed} placeholder="Type your own answer" onChange={(event) => setTyped(event.target.value)} />
                <button className="btn ghost" type="submit">Send</button>
              </form>
            </div>
          )}
          {awaitingBudget && (
            <div className="ask">
              <p className="muted">What number should I design to?</p>
              <form onSubmit={confirmBudget}>
                <input type="number" min="500" step="100" value={customBudget} onChange={(event) => setCustomBudget(event.target.value)} />
                <button className="btn ghost" type="submit">Use this budget</button>
              </form>
            </div>
          )}
          {phase === "size" && (
            <div>
              <h3>The size I'd plan around</h3>
              <p className="muted">Pick the closest typical size. I'll draw the floor plan from these choices, then the pictures.</p>
              <div className="chip-grid">
                {Object.keys(presets).concat("Custom Range").map((item) => (
                  <button type="button" key={item} className={size === item ? "chip on" : "chip"} onClick={() => { setSize(item); if (presets[item]) setPreset(presets[item][0].join("x")); clearDesign(); }}>{item}</button>
                ))}
              </div>
              {size !== "Custom Range" ? (
                <div className="chip-grid">
                  {presets[size].map(([itemLength, itemWidth]) => {
                    const value = `${itemLength}x${itemWidth}`;
                    return <button type="button" key={value} className={preset === value ? "chip on" : "chip"} onClick={() => { setPreset(value); clearDesign(); }}>{itemLength} x {itemWidth} ft</button>;
                  })}
                </div>
              ) : (
                <div className="dims">
                  <label className="dim"><span>Length (ft)</span><input type="number" value={custom.length} onChange={(event) => { setCustom({ ...custom, length: event.target.value }); clearDesign(); }} /></label>
                  <label className="dim"><span>Width (ft)</span><input type="number" value={custom.width} onChange={(event) => { setCustom({ ...custom, width: event.target.value }); clearDesign(); }} /></label>
                </div>
              )}
              <label className="field" style={{ display: "block", marginTop: 12 }}>
                Ceiling height (ft)
                <input type="number" value={custom.height} onChange={(event) => setCustom({ ...custom, height: event.target.value })} />
              </label>
              {!sizeReady && (
                <button type="button" className="btn clay" style={{ marginTop: 14 }} onClick={confirmSize}>This size is right</button>
              )}
            </div>
          )}
          {sizeReady && planStatus && <p className="muted" style={{ marginTop: 12 }}>{planStatus}</p>}
          {sizeReady && planImage && (
            <figure className="room-plan">
              <img src={planImage} alt={`${activeRoom} 2D floor plan`} />
              <button type="button" className="btn ghost" style={{ marginTop: 10 }} onClick={() => setPlanOpen(true)}>View full plan</button>
            </figure>
          )}
          {sizeReady && !planStatus.startsWith("Drawing") && (
            <button type="button" className="btn clay" style={{ marginTop: 16 }} disabled={busy} onClick={generate}>
              {busy ? "Generating 3 variations..." : images.some(Boolean) ? "Update 3 variations" : "Generate 3 variations"}
            </button>
          )}
          {error && <p className="error">{error}</p>}
          {(busy || images.some(Boolean)) && (
            <>
              <div className="variation-row" aria-label="Variations">
                {[0, 1, 2].map((item) => (
                  <button
                    type="button"
                    key={item}
                    className={picked === item && images[item] ? "variation on" : "variation"}
                    disabled={!images[item]}
                    onClick={() => {
                      if (!images[item]) return;
                      setPicked(item);
                      setImageUrl(images[item]);
                      setFullView(false);
                    }}
                  >
                    {images[item] ? <img src={images[item]} alt="" /> : <span className="variation-wait" />}
                    <em>{item + 1}</em>
                  </button>
                ))}
              </div>
              {imageUrl ? (
                <>
                  <img src={imageUrl} alt={`Generated design, variation ${picked + 1}`} style={{ width: "100%", height: 460, objectFit: "cover", borderRadius: 24, marginTop: 12 }} />
                  <button type="button" className="btn ghost" style={{ marginTop: 10 }} onClick={() => setFullView(true)}>View full image</button>
                  {variationNote && <p className="warn">{variationNote}</p>}
                </>
              ) : (
                <Generating title="Making 3 variations" detail="All three looks are generated together, then shown in the row above." />
              )}
            </>
          )}
          {planOpen && planImage && <Lightbox src={planImage} alt="2D floor plan" onClose={() => setPlanOpen(false)} />}
          {fullView && imageUrl && <Lightbox src={imageUrl} alt="Generated design" onClose={() => setFullView(false)} />}
          {estimate && (
            <Estimate
              estimate={estimate}
              onRaiseBudget={(option) => setAnswers({ ...answers, budget: option })}
              higherBudgets={MANUAL_BUDGETS.filter((option) => MANUAL_BUDGET_VALUE[option] > budget)}
            />
          )}
        </div>
        <aside className="mood">
          <p className="kicker">Your brief</p>
          <h3>{phase === "category" ? "Not chosen yet" : activeRoom}</h3>
          {answers.style && <p>{answers.style}</p>}
          {answers.palette && <p>{answers.palette}</p>}
          {answers.feature && <p>{answers.feature}</p>}
          {sizeReady && <p>{size === "Custom Range" ? `${custom.length} x ${custom.width} ft` : preset.replace("x", " x ") + " ft"}</p>}
        </aside>
      </div>
    </div>
  );
}