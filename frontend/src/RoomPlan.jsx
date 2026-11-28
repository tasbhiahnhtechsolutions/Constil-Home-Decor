import { normalizePlanPiece } from "./planPieces";

const INK = "#1c1915";
const FLOOR = "#f6f3ed";
const LINE = "#2a261f";

export default function RoomPlan({ length, width, layout, title }) {
  const pieces = (Array.isArray(layout?.pieces) ? layout.pieces : []).flatMap((piece) => {
    const named = normalizePlanPiece(piece.label);
    if (!named) return [];
    return [{ ...piece, label: named.label, kind: named.kind }];
  });
  if (!pieces.length) return null;
  const depth = Math.max(4, Number(length) || 10);
  const span = Math.max(4, Number(width) || 8);
  const board = { w: 720, h: 520, margin: 78 };
  const wall = 0.45;
  const scale = Math.min((board.w - board.margin * 2) / span, (board.h - board.margin * 2) / depth);
  const originX = (board.w - span * scale) / 2;
  const originY = (board.h - depth * scale) / 2;
  const X = (feet) => originX + feet * scale;
  const Y = (feet) => originY + feet * scale;
  const S = (feet) => feet * scale;
  const caption = title
    ? `Variation ${title} · read from that picture`
    : "Read from the photo you uploaded";

  return (
    <section className="room-plan">
      <div className="plan-sheet-head">
        <p>Floor plan</p>
        <strong>{title ? `Variation ${title}` : "Existing room"}</strong>
      </div>
      <svg viewBox={`0 0 ${board.w} ${board.h}`} role="img" aria-label={`${caption}, ${span} by ${depth} feet`}>
        <rect width={board.w} height={board.h} fill="#ffffff" />
        <Wall x={X(0)} y={Y(0)} w={S(span)} h={S(depth)} thickness={S(wall)} />
        <Dimension x1={X(0)} x2={X(span)} y={Y(0) - 30} label={feetLabel(span)} />
        <Dimension x1={Y(0)} x2={Y(depth)} y={X(0) - 30} label={feetLabel(depth)} vertical />
        {pieces.map((piece, index) => (
          <Fixture
            key={`${piece.label}-${index}`}
            piece={piece}
            x={X(wall + piece.x * (span - wall * 2))}
            y={Y(wall + piece.y * (depth - wall * 2))}
            w={Math.max(22, S(piece.w * (span - wall * 2)))}
            h={Math.max(18, S(piece.h * (depth - wall * 2)))}
          />
        ))}
        <Door wall={layout.door} X={X} Y={Y} S={S} span={span} depth={depth} wallFt={wall} />
        <text x={board.w - board.margin} y={board.h - 22} textAnchor="end" fill="#8a847c" fontSize="11" letterSpacing="1.4" fontFamily="Inter, sans-serif">
          {`${feetLabel(span)}  ×  ${feetLabel(depth)}   ·   NOT TO SCALE`}
        </text>
      </svg>
      <p className="muted">{caption}. Furniture and fixtures only. Not a construction drawing.</p>
    </section>
  );
}

function feetLabel(feet) {
  const whole = Math.round(Number(feet) || 0);
  return `${whole}'-0"`;
}

function Fixture({ piece, x, y, w, h }) {
  const kind = piece.kind;
  return (
    <g>
      {kind === "wc" && <Wc x={x} y={y} w={w} h={h} />}
      {kind === "tub" && <Tub x={x} y={y} w={w} h={h} />}
      {kind === "shower" && <Shower x={x} y={y} w={w} h={h} />}
      {kind === "vanity" && <Vanity x={x} y={y} w={w} h={h} />}
      {kind === "sink" && <SinkMark x={x} y={y} w={w} h={h} />}
      {kind === "hob" && <Hob x={x} y={y} w={w} h={h} />}
      {kind === "oven" && <Appliance x={x} y={y} w={w} h={h} />}
      {kind === "fridge" && <Appliance x={x} y={y} w={w} h={h} split={0.62} />}
      {kind === "island" && <Block x={x} y={y} w={w} h={h} />}
      {kind === "counter" && <Block x={x} y={y} w={w} h={h} />}
      {kind === "table" && <Table x={x} y={y} w={w} h={h} />}
      {kind === "bed" && <Bed x={x} y={y} w={w} h={h} />}
      {kind === "desk" && <Block x={x} y={y} w={w} h={h} />}
      {kind === "wardrobe" && <Wardrobe x={x} y={y} w={w} h={h} />}
      {kind === "sofa" && <Sofa x={x} y={y} w={w} h={h} />}
      {w > 46 && h > 28 && (
        <text x={x + w / 2} y={y + h / 2 + 3} textAnchor="middle" fill="#6e675e" fontSize="8" letterSpacing="1.2" fontFamily="Inter, sans-serif">
          {piece.label.toUpperCase()}
        </text>
      )}
    </g>
  );
}

function Wall({ x, y, w, h, thickness }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={INK} />
      <rect x={x + thickness} y={y + thickness} width={Math.max(0, w - thickness * 2)} height={Math.max(0, h - thickness * 2)} fill={FLOOR} />
    </g>
  );
}

function Block({ x, y, w, h }) {
  return <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={LINE} strokeWidth="1.3" />;
}
function Vanity({ x, y, w, h }) {
  const bowls = w > 100 ? 2 : 1;
  return (
    <g fill="none" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} fill="#fff" />
      {Array.from({ length: bowls }, (_, index) => (
        <ellipse key={index} cx={x + (w * (index + 1)) / (bowls + 1)} cy={y + h * 0.46} rx={Math.min(16, w / 7)} ry={Math.min(10, h / 5)} />
      ))}
    </g>
  );
}
function SinkMark({ x, y, w, h }) {
  return <ellipse cx={x + w / 2} cy={y + h / 2} rx={w * 0.34} ry={h * 0.3} fill="#fff" stroke={LINE} strokeWidth="1.3" />;
}
function Wc({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x + w * 0.2} y={y + 1} width={w * 0.6} height={h * 0.28} />
      <ellipse cx={x + w / 2} cy={y + h * 0.58} rx={w * 0.3} ry={h * 0.26} />
    </g>
  );
}
function Tub({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} rx="12" />
      <rect x={x + 5} y={y + 5} width={Math.max(8, w - 10)} height={Math.max(8, h - 10)} rx="9" />
    </g>
  );
}
function Shower({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} />
      <line x1={x} y1={y} x2={x + w} y2={y + h} />
      <line x1={x + w} y1={y} x2={x} y2={y + h} />
      <circle cx={x + w / 2} cy={y + h / 2} r="3.5" fill={FLOOR} />
    </g>
  );
}
function Hob({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} />
      {[0.32, 0.68].map((px) => [0.32, 0.68].map((py) => (
        <circle key={`${px}-${py}`} cx={x + w * px} cy={y + h * py} r={Math.min(7, w / 9, h / 9)} fill="none" />
      )))}
    </g>
  );
}
function Appliance({ x, y, w, h, split = 0 }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} />
      {split > 0 && <line x1={x} y1={y + h * split} x2={x + w} y2={y + h * split} />}
    </g>
  );
}
function Table({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} />
      <rect x={x + 7} y={y + 7} width={Math.max(8, w - 14)} height={Math.max(8, h - 14)} />
    </g>
  );
}
function Bed({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} />
      <rect x={x + 4} y={y + 4} width={Math.max(8, w - 8)} height={Math.min(18, h * 0.28)} />
      {w > 70 && <line x1={x + w / 2} y1={y + 4} x2={x + w / 2} y2={y + h - 4} />}
    </g>
  );
}
function Wardrobe({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} />
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} />
    </g>
  );
}
function Sofa({ x, y, w, h }) {
  return (
    <g fill="#fff" stroke={LINE} strokeWidth="1.2">
      <rect x={x} y={y} width={w} height={h} rx="3" />
      <rect x={x + 6} y={y + h * 0.32} width={Math.max(8, w - 12)} height={h * 0.55} />
    </g>
  );
}

function Dimension({ x1, x2, y, label, vertical = false }) {
  if (vertical) {
    const mid = (x1 + x2) / 2;
    return (
      <g stroke="#8a847c" fill="#8a847c" strokeWidth="0.8">
        <line x1={y} y1={x1} x2={y} y2={x2} />
        <line x1={y - 5} y1={x1 - 5} x2={y + 5} y2={x1 + 5} stroke={INK} />
        <line x1={y - 5} y1={x2 - 5} x2={y + 5} y2={x2 + 5} stroke={INK} />
        <text x={y - 14} y={mid} stroke="none" fill={INK} fontSize="12" fontFamily="Inter, sans-serif" textAnchor="middle" transform={`rotate(-90 ${y - 14} ${mid})`}>{label}</text>
      </g>
    );
  }
  const mid = (x1 + x2) / 2;
  return (
    <g stroke="#8a847c" fill="#8a847c" strokeWidth="0.8">
      <line x1={x1} y1={y} x2={x2} y2={y} />
      <line x1={x1 - 5} y1={y - 5} x2={x1 + 5} y2={y + 5} stroke={INK} />
      <line x1={x2 - 5} y1={y - 5} x2={x2 + 5} y2={y + 5} stroke={INK} />
      <text x={mid} y={y - 8} stroke="none" fill={INK} fontSize="12" fontFamily="Inter, sans-serif" textAnchor="middle">{label}</text>
    </g>
  );
}

function Door({ wall = "south", X, Y, S, span, depth, wallFt }) {
  const opening = Math.min(2.6, (wall === "east" || wall === "west" ? depth : span) * 0.26);
  const along = wall === "east" || wall === "west" ? depth : span;
  const start = Math.max(wallFt + 0.4, along * 0.62);
  if (wall === "north") return <DoorLeaf x={X(start)} y={Y(0)} width={S(opening)} thick={S(wallFt)} side="down" />;
  if (wall === "west") return <DoorLeaf x={X(0)} y={Y(start)} width={S(opening)} thick={S(wallFt)} side="right" />;
  if (wall === "east") return <DoorLeaf x={X(span)} y={Y(start)} width={S(opening)} thick={S(wallFt)} side="left" />;
  return <DoorLeaf x={X(start)} y={Y(depth)} width={S(opening)} thick={S(wallFt)} side="up" />;
}

function DoorLeaf({ x, y, width, thick, side }) {
  const radius = width;
  const gap = side === "up"
    ? <rect x={x} y={y - thick} width={width} height={thick + 1} fill={FLOOR} />
    : side === "down"
      ? <rect x={x} y={y} width={width} height={thick + 1} fill={FLOOR} />
      : side === "right"
        ? <rect x={x} y={y} width={thick + 1} height={width} fill={FLOOR} />
        : <rect x={x - thick} y={y} width={thick + 1} height={width} fill={FLOOR} />;
  const path = side === "up"
    ? `M ${x} ${y - thick} L ${x} ${y - thick - width} A ${radius} ${radius} 0 0 1 ${x + width} ${y - thick}`
    : side === "down"
      ? `M ${x} ${y + thick} L ${x} ${y + thick + width} A ${radius} ${radius} 0 0 0 ${x + width} ${y + thick}`
      : side === "right"
        ? `M ${x + thick} ${y} L ${x + thick + width} ${y} A ${radius} ${radius} 0 0 1 ${x + thick} ${y + width}`
        : `M ${x - thick} ${y} L ${x - thick - width} ${y} A ${radius} ${radius} 0 0 0 ${x - thick} ${y + width}`;
  return (
    <g fill="none" stroke={LINE} strokeWidth="1.1">
      {gap}
      <path d={path} />
    </g>
  );
}
