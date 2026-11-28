const KINDS = [
  { test: /toilet|\bwc\b|water closet/, label: "Toilet", kind: "wc" },
  { test: /shower/, label: "Shower", kind: "shower" },
  { test: /tub|\bbath\b/, label: "Bathtub", kind: "tub" },
  { test: /vanity/, label: "Vanity", kind: "vanity" },
  { test: /sink|basin/, label: "Sink", kind: "sink" },
  { test: /hob|stove|cooktop|range|burner/, label: "Hob", kind: "hob" },
  { test: /oven/, label: "Oven", kind: "oven" },
  { test: /fridge|refrigerator/, label: "Fridge", kind: "fridge" },
  { test: /island/, label: "Island", kind: "island" },
  { test: /wardrobe|closet|dresser|bookshelf/, label: "Wardrobe", kind: "wardrobe" },
  { test: /desk/, label: "Desk", kind: "desk" },
  { test: /crib|bunk|\bbed\b/, label: "Bed", kind: "bed" },
  { test: /sofa|couch|sectional|loveseat|armchair/, label: "Sofa", kind: "sofa" },
  { test: /dining|table|console/, label: "Table", kind: "table" },
  { test: /counter|cabinet/, label: "Counter", kind: "counter" },
];

export function normalizePlanPiece(label) {
  const name = String(label || "").toLowerCase();
  const match = KINDS.find((item) => item.test.test(name));
  return match ? { label: match.label, kind: match.kind } : null;
}
