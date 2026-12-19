// Figure Z3 · Doxa Zero — Instruction & batch lifecycles (v2)
//
// Layout fixes from v1:
//   • labels above lines, subs just below (litepaper convention) — no strike-throughs
//   • CONFIRMED box inside the canvas; shortened subs so nothing crosses a box
//   • expiry branches routed clear of lane headings

function FigureZ3() {
  const W = 1280, H = 640, marginX = 64;

  // ── instruction lane ──
  const iy = 262, sw = 138, sh = 66, gap = 88;
  const ix0 = marginX + 10;
  const iBoxes = [0, 1, 2, 3].map((i) => dzBox(ix0 + sw / 2 + i * (sw + gap), iy, sw, sh));
  const confirmed = dzBox(1085, iy, 230, 84);
  const expired = dzBox(300, 392, 150, 54);

  // ── batch lane ──
  const by = 510, bw = 190, bh = 70, bgap = 150;
  const bx0 = marginX + 60;
  const bBoxes = [0, 1, 2].map((i) => dzBox(bx0 + bw / 2 + i * (bw + bgap), by, bw, bh));
  const expiredB = dzBox(755, 380, 250, 58);

  const edgeLabel = (x, lineY, main, sub, anchor = 'middle') => (
    <g>
      <text x={x} y={lineY - 12} textAnchor={anchor} fill={DZ.ink} fontFamily={DZmono} fontSize="10.5" fontWeight={600}>{main}</text>
      {sub && <text x={x} y={lineY + 6} textAnchor={anchor} dominantBaseline="hanging" fill={DZ.muted} fontFamily={DZsans} fontSize="10" fontStyle="italic">{sub}</text>}
    </g>
  );

  return (
    <div style={{
      position: 'relative', width: W, height: H, background: DZ.paper,
      fontFamily: DZsans, color: DZ.ink, overflow: 'hidden',
    }}>
      <DZHeader num="Z3" title="Instruction &amp; batch lifecycles"
        dek="Every instruction resolves to a proof-committed outcome. Every batch either confirms under a valid proof or expires and is rebuilt against current state." />

      <div style={{ position: 'absolute', left: marginX, top: iy - 84, fontFamily: DZmono, fontSize: 10.5, color: DZ.muted, letterSpacing: '0.18em' }}>INSTRUCTION</div>
      <div style={{ position: 'absolute', left: marginX, top: by - 84, fontFamily: DZmono, fontSize: 10.5, color: DZ.muted, letterSpacing: '0.18em' }}>BATCH</div>

      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        <DZMarkers />

        {/* instruction transitions */}
        {iBoxes.slice(0, 3).map((b, i) => (
          <DZArrow key={i} path={[[b.right + 3, iy], [iBoxes[i + 1].left - 3, iy]]} tone="ink" thin />
        ))}
        <DZArrow path={[[iBoxes[3].right + 3, iy], [confirmed.left - 3, iy]]} tone="p2" />
        {edgeLabel((iBoxes[0].right + iBoxes[1].left) / 2, iy, 'sequence()', 'nonce unused')}
        {edgeLabel((iBoxes[1].right + iBoxes[2].left) / 2, iy, 'batch flush', 'size or timeout')}
        {edgeLabel((iBoxes[2].right + iBoxes[3].left) / 2, iy, 'registerBatch', 'statement pinned')}
        {edgeLabel((iBoxes[3].right + confirmed.left) / 2, iy, 'confirmBatch', 'proof valid')}

        {/* instruction expiry branch */}
        <DZArrow path={[[331, iBoxes[1].bottom + 4], [331, expired.top - 4]]} tone="mut" dashed thin />
        {edgeLabel(345, 341, 'expiry passes', 'never executable', 'start')}

        {/* batch transitions */}
        <DZArrow path={[[bBoxes[0].right + 3, by], [bBoxes[1].left - 3, by]]} tone="p1" dashed />
        <DZArrow path={[[bBoxes[1].right + 3, by], [bBoxes[2].left - 3, by]]} tone="p2" />
        {edgeLabel((bBoxes[0].right + bBoxes[1].left) / 2, by, 'registerBatch', 'inputs vs storage + versions')}
        {edgeLabel((bBoxes[1].right + bBoxes[2].left) / 2, by, 'confirmBatch', 'Groth16 vs piCommitment')}

        {/* batch expiry branch */}
        <DZArrow path={[[599, bBoxes[1].top - 4], [599, 380], [expiredB.left - 4, 380]]} tone="mut" dashed thin />
        {edgeLabel(611, 445, 'no proof in window', 'instructions return to queue', 'start')}
      </svg>

      {/* instruction states */}
      <DZState box={iBoxes[0]} title="CREATED" sub="client" />
      <DZState box={iBoxes[1]} title="ACCEPTED" sub="queued on-chain" />
      <DZState box={iBoxes[2]} title="BATCHED" />
      <DZState box={iBoxes[3]} title="REGISTERED" sub="statement pinned" />
      <DZState box={confirmed} title="CONFIRMED" terminal
        sub="executed (0) · rejected (reason, proof-committed)" />
      <DZState box={expired} title="EXPIRED" tone="bad" />

      {/* batch states */}
      <DZState box={bBoxes[0]} title="BUILDING" sub="off-chain flush · deterministic padding" />
      <DZState box={bBoxes[1]} title="REGISTERED" sub="pending · piCommitment pinned" />
      <DZState box={bBoxes[2]} title="CONFIRMED" terminal sub="state applied · versions bumped" />
      <DZState box={expiredB} title="EXPIRED / SUPERSEDED" tone="bad" sub="rebuilt against current state" />

      <DZFooter num="Z3"
        caption="The executor cannot fabricate outcomes: reason codes are inside the proof statement, so a claimed rejection with a wrong reason is an unsatisfiable circuit, not an operator assertion." />
    </div>
  );
}

window.FigureZ3 = FigureZ3;
