// dz-common.jsx — shared palette + components for Doxa Zero figures.
// Same design language as the Doxa litepaper figure set:
// Geist / Geist Mono, paper #FBFAF6, amber (phase-1 / guardian) and
// green (phase-2 / proof) tones, ActorBox + RoutedArrow on SVG tracks.

const DZ = {
  paper: '#FBFAF6',
  ink:   '#0B1220',
  ink2:  '#1E293B',
  body:  '#334155',
  muted: '#64748B',
  faint: '#94A3B8',
  line:  '#CBD5E1',
  hair:  '#E2E8F0',
  white: '#FFFFFF',

  p1:    '#A85B0F', p1Tint: '#FCF3E6', p1Edge: '#E8C997',   // amber — guardian / phase 1
  p2:    '#0F6E4F', p2Tint: '#E8F4EE', p2Edge: '#9BC9B5',   // green — proof / phase 2
};

const DZmono = "'Geist Mono', monospace";
const DZsans = "'Geist', system-ui, sans-serif";

/* Header chrome — figure number, title, dek */
function DZHeader({ num, title, dek, marginX = 64 }) {
  return (
    <div style={{ position: 'absolute', left: marginX, right: marginX, top: 44 }}>
      <div style={{ fontFamily: DZmono, fontSize: 11, color: DZ.muted, letterSpacing: '0.22em', textTransform: 'uppercase' }}>
        Figure {num}
      </div>
      <div style={{ marginTop: 10, fontSize: 30, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1, color: DZ.ink }}>
        {title}
      </div>
      <div style={{ marginTop: 8, fontSize: 13.5, color: DZ.body, maxWidth: 880, lineHeight: 1.55 }}>
        {dek}
      </div>
    </div>
  );
}

/* Footer chrome — caption left, doc mark right */
function DZFooter({ num, caption, marginX = 64 }) {
  return (
    <div style={{
      position: 'absolute', left: marginX, right: marginX, bottom: 28,
      display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 32,
    }}>
      <div style={{ fontSize: 12, color: DZ.body, lineHeight: 1.55, maxWidth: 940 }}>
        <span style={{ fontWeight: 600, color: DZ.ink }}>Figure {num}.</span>{' '}{caption}
      </div>
      <div style={{ fontFamily: DZmono, fontSize: 10.5, color: DZ.faint, letterSpacing: '0.18em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
        Doxa Zero
      </div>
    </div>
  );
}

/* Frame + box-geometry helper */
function dzBox(cx, cy, w, h) {
  return {
    cx, cy, w, h,
    x: cx - w / 2, y: cy - h / 2,
    left: cx - w / 2, right: cx + w / 2,
    top: cy - h / 2, bottom: cy + h / 2,
  };
}

/* Actor box — index chip, title, mono sub, body line. tone: undefined|'p1'|'p2' tints the chip. */
function DZActorBox({ box, index, title, sub, line, strong, tone }) {
  const edge = strong ? DZ.ink : DZ.ink2;
  const chipBg = tone === 'p1' ? DZ.p1Tint : tone === 'p2' ? DZ.p2Tint : DZ.paper;
  const chipEdge = tone === 'p1' ? DZ.p1 : tone === 'p2' ? DZ.p2 : edge;
  return (
    <div style={{
      position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h,
      background: DZ.white, border: `${strong ? 1.5 : 1.25}px solid ${edge}`,
      padding: '11px 13px', display: 'flex', flexDirection: 'column', gap: 5, boxSizing: 'border-box',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{
          width: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: chipBg, border: `1px solid ${chipEdge}`,
          fontFamily: DZmono, fontSize: 10, fontWeight: 600, color: DZ.ink,
        }}>{index}</span>
        <span style={{ fontSize: 14, fontWeight: 600, letterSpacing: '-0.01em', color: DZ.ink, whiteSpace: 'nowrap' }}>{title}</span>
      </div>
      <div style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.muted, letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{sub}</div>
      <div style={{ marginTop: 4, fontSize: 11.5, color: DZ.body, lineHeight: 1.45 }}>{line}</div>
    </div>
  );
}

/* Tinted row inside a contract box — PHASE 1 / PHASE 2 style */
function DZPhaseRow({ tone, tag, title, fns, state }) {
  const fg = tone === 'p1' ? DZ.p1 : DZ.p2;
  const bg = tone === 'p1' ? DZ.p1Tint : DZ.p2Tint;
  const edge = tone === 'p1' ? DZ.p1Edge : DZ.p2Edge;
  return (
    <div style={{ background: bg, border: `1px solid ${edge}`, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, whiteSpace: 'nowrap' }}>
        <span style={{ fontFamily: DZmono, fontSize: 9.5, color: fg, fontWeight: 700, letterSpacing: '0.16em' }}>{tag}</span>
        <span style={{ fontFamily: DZsans, fontSize: 10.5, color: fg, fontStyle: 'italic' }}>{title}</span>
      </div>
      {(fns || []).map((fn) => (
        <div key={fn} style={{ fontFamily: DZmono, fontSize: 11, color: DZ.ink, fontWeight: 500, whiteSpace: 'nowrap' }}>
          {fn}<span style={{ color: DZ.faint }}>()</span>
        </div>
      ))}
      <div style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.muted, fontStyle: 'italic' }}>{state}</div>
    </div>
  );
}

/* SVG arrow-marker defs — include once per figure inside the <svg> */
function DZMarkers() {
  return (
    <defs>
      {[['ink', DZ.ink], ['p1', DZ.p1], ['p2', DZ.p2], ['mut', DZ.muted]].map(([id, color]) => (
        <marker key={id} id={`dzm-${id}`} viewBox="0 0 10 10" refX="9" refY="5"
          markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
        </marker>
      ))}
    </defs>
  );
}

/* Routed orthogonal arrow with index + label + optional italic sub */
function DZArrow({ path, tone = 'ink', dashed, thin, index, label, sub, labelAt }) {
  const palette = { ink: DZ.ink, p1: DZ.p1, p2: DZ.p2, mut: DZ.muted };
  const color = palette[tone];
  const d = path.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');

  const seg = (labelAt && labelAt.segment) || 0;
  const t   = (labelAt && labelAt.t) != null ? labelAt.t : 0.5;
  const dx  = (labelAt && labelAt.dx) || 0;
  const dy  = (labelAt && labelAt.dy) || 0;
  const anchor = (labelAt && labelAt.anchor) || 'middle';

  const a = path[seg] || path[0];
  const b = path[seg + 1] || path[path.length - 1];
  const lx = a[0] + (b[0] - a[0]) * t + dx;
  const ly = a[1] + (b[1] - a[1]) * t + dy;

  const stroke = thin ? 1.2 : (dashed ? 1.6 : 1.8);
  const lines = Array.isArray(label) ? label : (label ? [label] : []);

  return (
    <g>
      <path d={d} stroke={color} strokeWidth={stroke}
        strokeDasharray={dashed ? '7 5' : undefined}
        strokeLinejoin="round" strokeLinecap="round" fill="none"
        markerEnd={`url(#dzm-${tone})`} />
      {(label || index) && (
        <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="alphabetic"
          fill={color} fontFamily={DZmono} fontSize="12.5" fontWeight={600} letterSpacing="0.02em">
          {index && <tspan fontWeight={700}>{index}</tspan>}
          {lines.map((ln, i) => (
            <tspan key={i} x={i === 0 ? undefined : lx} dx={i === 0 && index ? 8 : undefined} dy={i === 0 ? 0 : 14}>{ln}</tspan>
          ))}
        </text>
      )}
      {sub && (
        <text x={lx} y={ly + 14 + Math.max(0, lines.length - 1) * 14}
          textAnchor={anchor} dominantBaseline="hanging"
          fill={DZ.muted} fontFamily={DZsans} fontSize="10.5" fontStyle="italic" letterSpacing="0.01em">
          {sub}
        </text>
      )}
    </g>
  );
}

/* Dashed vertical zone divider with mono labels either side */
function DZDivider({ x, top, bottom, labelY, leftLabel, rightLabel }) {
  return (
    <g>
      <line x1={x} y1={top} x2={x} y2={bottom}
        stroke={DZ.ink2} strokeWidth={1.6} strokeDasharray="6 4" strokeOpacity={0.85} />
      <text x={x - 10} y={labelY} textAnchor="end" fill={DZ.muted}
        fontFamily={DZmono} fontSize="10.5" letterSpacing="0.18em">{leftLabel}</text>
      <text x={x + 10} y={labelY} textAnchor="start" fill={DZ.muted}
        fontFamily={DZmono} fontSize="10.5" letterSpacing="0.18em">{rightLabel}</text>
    </g>
  );
}

/* State-machine node */
function DZState({ box, title, sub, tone, terminal }) {
  const edge = terminal ? DZ.p2 : tone === 'bad' ? DZ.p1 : DZ.ink2;
  const bg = terminal ? DZ.p2Tint : tone === 'bad' ? DZ.p1Tint : DZ.white;
  return (
    <div style={{
      position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h,
      background: bg, border: `${terminal ? 1.6 : 1.25}px solid ${edge}`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 4, padding: '8px 10px', boxSizing: 'border-box', textAlign: 'center',
    }}>
      <div style={{ fontFamily: DZmono, fontSize: 12.5, fontWeight: 700, letterSpacing: '0.08em', color: DZ.ink }}>{title}</div>
      {sub && <div style={{ fontFamily: DZsans, fontSize: 10, color: DZ.muted, lineHeight: 1.35 }}>{sub}</div>}
    </div>
  );
}

/* Small note card (plain, not post-it) */
function DZNote({ x, y, w, title, lines, tone }) {
  const fg = tone === 'p1' ? DZ.p1 : tone === 'p2' ? DZ.p2 : DZ.ink;
  return (
    <div style={{
      position: 'absolute', left: x, top: y, width: w,
      borderTop: `2px solid ${fg}`, paddingTop: 8,
    }}>
      {title && <div style={{ fontFamily: DZmono, fontSize: 10, fontWeight: 700, color: fg, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 5 }}>{title}</div>}
      {(lines || []).map((ln, i) => (
        <div key={i} style={{ fontFamily: DZsans, fontSize: 11, color: DZ.body, lineHeight: 1.5 }}>{ln}</div>
      ))}
    </div>
  );
}

Object.assign(window, { DZ, DZmono, DZsans, dzBox, DZHeader, DZFooter, DZActorBox, DZPhaseRow, DZMarkers, DZArrow, DZDivider, DZState, DZNote });
