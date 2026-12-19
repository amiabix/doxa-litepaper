// Figure Z6 · Doxa Zero — Executor revocation & state-key rotation (v2)
//
// Layout fixes from v1:
//   • escalation link routed above the INCIDENT heading; label no longer collides
//   • HONEST LIMIT moved to a single full-width line under the incident lane
//   • taller incident cards so body copy fits

function FigureZ6() {
  const W = 1280, H = 680, marginX = 64;

  const ry = 292, stepW = 236, stepH = 96, stepGap = 74;
  const rx0 = marginX + 10;
  const rBoxes = [0, 1, 2, 3].map((i) => dzBox(rx0 + stepW / 2 + i * (stepW + stepGap), ry, stepW, stepH));

  const ky = 524, kW = 276, kH = 104;
  const kBoxes = [0, 1, 2].map((i) => dzBox(rx0 + kW / 2 + 20 + i * (kW + 94), ky, kW, kH));

  const Step = ({ box, tag, title, lines, tone }) => {
    const fg = tone === 'p1' ? DZ.p1 : tone === 'p2' ? DZ.p2 : DZ.ink2;
    const tint = tone === 'p1' ? DZ.p1Tint : tone === 'p2' ? DZ.p2Tint : DZ.paper;
    return (
      <div style={{
        position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h,
        background: DZ.white, border: `1.25px solid ${fg}`, padding: '9px 12px',
        display: 'flex', flexDirection: 'column', gap: 4, boxSizing: 'border-box',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            padding: '1px 6px', background: tint, border: `1px solid ${fg}`,
            fontFamily: DZmono, fontSize: 9, fontWeight: 700, color: fg, letterSpacing: '0.1em',
          }}>{tag}</span>
          <span style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap' }}>{title}</span>
        </div>
        {lines.map((ln, i) => (
          <div key={i} style={{ fontFamily: DZsans, fontSize: 10.5, color: DZ.body, lineHeight: 1.42 }}>{ln}</div>
        ))}
      </div>
    );
  };

  return (
    <div style={{
      position: 'relative', width: W, height: H, background: DZ.paper,
      fontFamily: DZsans, color: DZ.ink, overflow: 'hidden',
    }}>
      <DZHeader num="4" title="Executor revocation &amp; state-key rotation"
        dek="The routine path swaps a runtime with no state migration. The incident path rotates the key itself through a proven re-encryption of every slot." />

      <div style={{ position: 'absolute', left: marginX, top: ry - 84, fontFamily: DZmono, fontSize: 10.5, color: DZ.muted, letterSpacing: '0.18em' }}>
        ROUTINE · TEE VULNERABILITY OR POLICY CHANGE
      </div>
      <div style={{ position: 'absolute', left: marginX, top: ky - 82, fontFamily: DZmono, fontSize: 10.5, color: DZ.p1, letterSpacing: '0.18em' }}>
        INCIDENT
      </div>

      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        <DZMarkers />
        {rBoxes.slice(0, 3).map((b, i) => (
          <DZArrow key={i} path={[[b.right + 3, ry], [rBoxes[i + 1].left - 3, ry]]} tone="ink" thin />
        ))}
        {kBoxes.slice(0, 2).map((b, i) => (
          <DZArrow key={i} path={[[b.right + 3, ky], [kBoxes[i + 1].left - 3, ky]]} tone="p1" />
        ))}
        {/* escalation */}
        <DZArrow
          path={[[rBoxes[1].cx, rBoxes[1].bottom + 4], [rBoxes[1].cx, 402], [kBoxes[0].cx, 402], [kBoxes[0].cx, kBoxes[0].top - 4]]}
          tone="p1" dashed
          label="if exploitation suspected"
          labelAt={{ segment: 1, t: 0.5, dy: -10, anchor: 'middle' }}
        />
      </svg>

      <Step box={rBoxes[0]} tag="1" title="Revoke" lines={[
        'Governance: revokeRuntime(id).',
        'Removed from ApprovedRuntime registry; event emitted.',
      ]} />
      <Step box={rBoxes[1]} tag="2" title="Cut shard supply · ≤ 1 h" lines={[
        'Every guardian stops releasing to the revoked runtime — local policy, no cooperation needed.',
      ]} />
      <Step box={rBoxes[2]} tag="3" title="Replace runtime" lines={[
        'Patched build, different vendor, or MPC committee attests under current policy.',
      ]} />
      <Step box={rBoxes[3]} tag="4" title="Resume" tone="p2" lines={[
        'Batches continue from registered on-chain state.',
        'No state migration — the executor never owned any.',
      ]} />

      <Step box={kBoxes[0]} tag="R1" title="DKG ceremony" tone="p1" lines={[
        'Guardians generate shards of a new state key. No dealer ever holds the whole key.',
      ]} />
      <Step box={kBoxes[1]} tag="R2" title="Proven migration" tone="p1" lines={[
        'Batches re-encrypt every slot old-key → new-key inside an attested runtime; a proof per batch shows plaintexts preserved.',
      ]} />
      <Step box={kBoxes[2]} tag="R3" title="Epoch cutover" tone="p1" lines={[
        'Contract advances cipherEpoch; old-epoch updates rejected. Drilled on testnet before mainnet.',
      ]} />

      {/* honest limit — single line under the incident lane */}
      <div style={{
        position: 'absolute', left: marginX + 10, right: marginX, top: 600,
        borderTop: `2px solid ${DZ.p1}`, paddingTop: 7,
        display: 'flex', alignItems: 'baseline', gap: 14,
      }}>
        <span style={{ fontFamily: DZmono, fontSize: 10, fontWeight: 700, color: DZ.p1, letterSpacing: '0.12em', whiteSpace: 'nowrap' }}>HONEST LIMIT</span>
        <span style={{ fontFamily: DZsans, fontSize: 11, color: DZ.body }}>
          Ciphertexts already published under a leaked key stay decryptable by the leak holder forever — rotation protects the future, not the past.
        </span>
      </div>

      <div style={{
        position: 'absolute', right: marginX, bottom: 28,
        fontFamily: DZmono, fontSize: 10.5, color: DZ.faint, letterSpacing: '0.18em', textTransform: 'uppercase',
      }}>Doxa Zero</div>
    </div>
  );
}

window.FigureZ6 = FigureZ6;
