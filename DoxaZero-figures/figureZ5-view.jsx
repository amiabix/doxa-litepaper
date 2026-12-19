// Figure Z5 · Doxa Zero — Private reads (view oracles) (v2)
//
// Layout fixes from v1:
//   • response path is one clean bus (right rail → bottom rail → holder), labels clear
//   • query label shifted right of the holder box; subs never cross boxes
//   • oracle boxes restructured (no title wrap), text fits; ellipsis note clears the rail

function FigureZ5() {
  const W = 1280, H = 640, marginX = 64;

  const holder = dzBox(210, 380, 250, 170);      // x 85–335, y 295–465
  const oY = [280, 384, 488];
  const oBoxes = oY.map((y) => dzBox(770, y, 250, 92)); // x 645–895

  const busX = 1120, railY = 560;

  return (
    <div style={{
      position: 'relative', width: W, height: H, background: DZ.paper,
      fontFamily: DZsans, color: DZ.ink, overflow: 'hidden',
    }}>
      <DZHeader num="3" title="Private reads — view oracles"
        dek="Balances are served by attested read-only runtimes. Responses are encrypted to the caller and bound to the state version they were served against; the client accepts only on quorum." />

      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        <DZMarkers />

        {/* ① queries to k oracles */}
        <DZArrow
          path={[[holder.right + 4, 315], [560, 315], [560, oY[0]], [oBoxes[0].left - 4, oY[0]]]}
          tone="ink" index="①"
          label="private query"
          sub="signed BalanceView · expiry · nonce"
          labelAt={{ segment: 0, t: 0.58, dy: -12, anchor: 'middle' }}
        />
        <DZArrow path={[[holder.right + 4, 350], [590, 350], [590, oY[1]], [oBoxes[1].left - 4, oY[1]]]} tone="ink" thin />
        <DZArrow path={[[holder.right + 4, 385], [575, 385], [575, oY[2]], [oBoxes[2].left - 4, oY[2]]]} tone="ink" thin />

        {/* ③ responses — right rail, bottom rail, into holder */}
        <DZArrow path={[[oBoxes[1].right + 4, oY[1]], [busX, oY[1]], [busX, railY]]} tone="p2" thin dashed />
        <DZArrow path={[[oBoxes[2].right + 4, oY[2]], [busX, oY[2]], [busX, railY]]} tone="p2" thin dashed />
        <DZArrow
          path={[[oBoxes[0].right + 4, oY[0]], [busX, oY[0]], [busX, railY], [holder.cx, railY], [holder.cx, holder.bottom + 4]]}
          tone="p2" index="③"
          label="encResponse"
          sub="AAD binds stateVersion + blockRef — stale is client-detectable"
          labelAt={{ segment: 2, t: 0.18, dy: -12, anchor: 'middle' }}
        />
      </svg>

      {/* Holder */}
      <div style={{
        position: 'absolute', left: holder.x, top: holder.y, width: holder.w, height: holder.h,
        background: DZ.white, border: `1.25px solid ${DZ.ink2}`, padding: '12px 14px',
        display: 'flex', flexDirection: 'column', gap: 6, boxSizing: 'border-box',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            background: DZ.paper, border: `1px solid ${DZ.ink2}`, fontFamily: DZmono, fontSize: 10, fontWeight: 600 }}>A</span>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Holder / Custodian</span>
        </div>
        <div style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.muted, letterSpacing: '0.05em' }}>SDK · ephemeral responseKey</div>
        <div style={{ background: DZ.p2Tint, border: `1px solid ${DZ.p2Edge}`, padding: '8px 10px', marginTop: 2 }}>
          <div style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.p2, fontWeight: 700, letterSpacing: '0.12em' }}>④ QUORUM CHECK</div>
          <div style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.body, lineHeight: 1.45, marginTop: 4 }}>
            decrypt k responses · require match on (value, version) · divergence ⇒ reject &amp; flag oracle
          </div>
        </div>
        <div style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.muted, fontStyle: 'italic', marginTop: 'auto' }}>
          custodians read delegated accounts
        </div>
      </div>

      {/* Oracles */}
      {oBoxes.map((b, i) => (
        <div key={i} style={{
          position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h,
          background: DZ.white, border: `1.25px solid ${DZ.p2}`, padding: '9px 12px',
          display: 'flex', flexDirection: 'column', gap: 3, boxSizing: 'border-box',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              background: DZ.p2Tint, border: `1px solid ${DZ.p2}`, fontFamily: DZmono, fontSize: 10, fontWeight: 600 }}>V{i + 1}</span>
            <span style={{ fontSize: 13, fontWeight: 600 }}>View oracle {i + 1}</span>
          </div>
          <div style={{ fontFamily: DZmono, fontSize: 9, color: DZ.muted, letterSpacing: '0.05em' }}>attested · read-only · guardian-gated</div>
          <div style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.body, lineHeight: 1.42 }}>
            <span style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.p2, fontWeight: 700, letterSpacing: '0.1em' }}>② IN ENCLAVE</span>
            {' '}— verify sig · decrypt balance · re-encrypt under responseKey · log.
          </div>
        </div>
      ))}
      <div style={{ position: 'absolute', left: oBoxes[0].x, top: oBoxes[2].bottom + 10, fontFamily: DZmono, fontSize: 10.5, color: DZ.faint, letterSpacing: '0.1em' }}>
        … Vₘ — independent operators
      </div>

      <DZFooter num="3"
        caption="Per-query proofs are a v1 non-goal on cost grounds; quorum across independent attested oracles plus freshness binding is the shipped integrity model. Read metadata remains a documented leakage surface." />
    </div>
  );
}

window.FigureZ5 = FigureZ5;
