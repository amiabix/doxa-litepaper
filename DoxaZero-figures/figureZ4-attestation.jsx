// Figure Z4 · Doxa Zero — Attestation & shard release (v2)
//
// Layout fixes from v1:
//   • ② rerouted over the top track — label no longer crosses the contract or guardian boxes
//   • shard arrows converge on a single bus with one labeled trunk into the enclave
//   • taller executor box; guardian column raised so the Gₙ note clears the footer

function FigureZ4() {
  const W = 1280, H = 680, marginX = 64;

  const execBox  = dzBox(240, 400, 230, 190);   // x 125–355, y 305–495
  const chainBox = dzBox(660, 295, 250, 150);   // x 535–785, y 220–370
  const gY = [300, 408, 516];
  const gBoxes = gY.map((y) => dzBox(1050, y, 250, 92)); // x 925–1175

  const busX = 870;

  return (
    <div style={{
      position: 'relative', width: W, height: H, background: DZ.paper,
      fontFamily: DZsans, color: DZ.ink, overflow: 'hidden',
    }}>
      <DZHeader num="Z4" title="Attestation &amp; shard release"
        dek="Shards are released only to a runtime that both the chain and every releasing guardian have independently verified against the current attestation policy." />

      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        <DZMarkers />

        {/* ① attest → contract */}
        <DZArrow
          path={[[execBox.right + 4, 330], [chainBox.left - 4, 330]]}
          tone="ink" index="①"
          label="attestation"
          sub="quote · pubkey · policyRef"
          labelAt={{ segment: 0, t: 0.5, dy: -12, anchor: 'middle' }}
        />

        {/* ② approval event → guardians, over the top */}
        <DZArrow
          path={[[chainBox.cx, chainBox.top - 4], [chainBox.cx, 180], [gBoxes[0].cx, 180], [gBoxes[0].cx, gBoxes[0].top - 4]]}
          tone="mut" thin index="②"
          label="RuntimeApproved event"
          sub="necessary — never sufficient"
          labelAt={{ segment: 1, t: 0.5, dy: -10, anchor: 'middle' }}
        />

        {/* ④ shards — bus + labeled trunk */}
        <DZArrow path={[[gBoxes[0].left - 4, gY[0]], [busX, gY[0]], [busX, 455]]} tone="p1" thin />
        <DZArrow path={[[gBoxes[2].left - 4, gY[2]], [busX, gY[2]], [busX, 455]]} tone="p1" thin />
        <DZArrow
          path={[[gBoxes[1].left - 4, gY[1]], [busX, gY[1]], [busX, 455], [execBox.right + 4, 455]]}
          tone="p1" index="④"
          label="Enc(shardᵢ, enclave key)"
          sub="≥ t releases · host OS cannot intercept"
          labelAt={{ segment: 2, t: 0.55, dy: -12, anchor: 'middle' }}
        />
      </svg>

      {/* Executor */}
      <div style={{
        position: 'absolute', left: execBox.x, top: execBox.y, width: execBox.w, height: execBox.h,
        background: DZ.white, border: `1.5px solid ${DZ.ink}`, padding: '12px 14px',
        display: 'flex', flexDirection: 'column', gap: 6, boxSizing: 'border-box',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            background: DZ.p2Tint, border: `1px solid ${DZ.p2}`, fontFamily: DZmono, fontSize: 10, fontWeight: 600 }}>A</span>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Confidential Executor</span>
        </div>
        <div style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.muted, letterSpacing: '0.05em' }}>TEE · enclave boundary</div>
        <div style={{ background: DZ.p2Tint, border: `1px solid ${DZ.p2Edge}`, padding: '8px 10px', marginTop: 2 }}>
          <div style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.p2, fontWeight: 700, letterSpacing: '0.12em' }}>INSIDE ENCLAVE ONLY</div>
          <div style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.body, lineHeight: 1.45, marginTop: 4 }}>
            runtime keypair generated here · state key reconstructed from ≥ t shards · zeroized after the batch
          </div>
        </div>
        <div style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.muted, fontStyle: 'italic', marginTop: 'auto' }}>
          stateless — nothing persists across batches
        </div>
      </div>

      {/* Chain */}
      <DZActorBox box={chainBox} index="B" title="Asset Contract" sub="ApprovedRuntime registry" strong
        line="Verifies the quote against the approved-runtime registry and current policy version; records approval; emits the event. Revocation removes the runtime here." />

      {/* Guardians */}
      {gBoxes.map((b, i) => (
        <div key={i} style={{
          position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h,
          background: DZ.white, border: `1.25px solid ${DZ.p1}`, padding: '9px 12px',
          display: 'flex', flexDirection: 'column', gap: 4, boxSizing: 'border-box',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              background: DZ.p1Tint, border: `1px solid ${DZ.p1}`, fontFamily: DZmono, fontSize: 10, fontWeight: 600 }}>G{i + 1}</span>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Guardian {i + 1}</span>
            <span style={{ fontFamily: DZmono, fontSize: 9, color: DZ.muted, marginLeft: 'auto' }}>HSM shard</span>
          </div>
          <div style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.body, lineHeight: 1.42 }}>
            <span style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.p1, fontWeight: 700, letterSpacing: '0.1em' }}>③ VERIFY LOCALLY</span>
            {' '}— quote + policy re-checked; on any error: refuse, log. Fail closed.
          </div>
        </div>
      ))}
      <div style={{ position: 'absolute', left: gBoxes[0].x, top: gBoxes[2].bottom + 10, fontFamily: DZmono, fontSize: 10.5, color: DZ.faint, letterSpacing: '0.1em' }}>
        … Gₙ — independent organizations · t-of-n
      </div>

      <DZFooter num="Z4"
        caption="Two verifications gate every shard: the contract's registry check and each guardian's own policy evaluation. A rogue or stale runtime gets approval from neither — and a revoked one loses shard supply within the hour." />
    </div>
  );
}

window.FigureZ4 = FigureZ4;
