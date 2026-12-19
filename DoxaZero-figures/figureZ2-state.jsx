// Figure Z2 · Doxa Zero — Encrypted state model
//
// Key facts encoded:
//   • every sensitive 32-byte slot = AES-GCM ciphertext under the state key
//   • companion Metadata Registry record: nonce + tag + version + domain, atomic write
//   • AAD domain-binds ciphertexts to (contract, chain, slot, version) — replay fails the tag
//   • the state key never exists at rest: Shamir t-of-n across guardians

function FigureZ2() {
  const W = 1280, H = 640, marginX = 64;

  const cardW = 430, cardH = 208, cardY = 208;
  const leftX = marginX + 40;
  const rightX = W - marginX - 40 - cardW;

  const Row = ({ k, v }) => (
    <div style={{
      display: 'flex', justifyContent: 'space-between', gap: 18,
      padding: '7px 14px', borderBottom: `1px solid ${DZ.hair}`,
      fontFamily: DZsans, fontSize: 12, color: DZ.body,
    }}>
      <span>{k}</span>
      <span style={{ fontFamily: DZmono, fontSize: 11, color: DZ.ink, fontWeight: 500, textAlign: 'right' }}>{v}</span>
    </div>
  );

  const Card = ({ x, title, sub, children }) => (
    <div style={{
      position: 'absolute', left: x, top: cardY, width: cardW, height: cardH,
      background: DZ.white, border: `1.25px solid ${DZ.ink2}`, boxSizing: 'border-box',
      display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ padding: '10px 14px', borderBottom: `1px solid ${DZ.line}` }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: DZ.ink }}>{title}</div>
        <div style={{ fontFamily: DZmono, fontSize: 9.5, color: DZ.muted, letterSpacing: '0.05em', marginTop: 3 }}>{sub}</div>
      </div>
      <div>{children}</div>
    </div>
  );

  // guardian shard strip
  const n = 5, t = 3;
  const shardW = 118, shardGap = 18;
  const stripW = n * shardW + (n - 1) * shardGap;
  const stripX = (W - stripW) / 2;
  const stripY = 520;

  return (
    <div style={{
      position: 'relative', width: W, height: H, background: DZ.paper,
      fontFamily: DZsans, color: DZ.ink, overflow: 'hidden',
    }}>
      <DZHeader num="2" title="Encrypted state model"
        dek="A slot stores the ciphertext; a companion registry stores its authentication metadata. Associated data binds every ciphertext to its exact slot, contract, chain, and version." />

      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        <DZMarkers />
        {/* pairing link */}
        <line x1={leftX + cardW + 4} y1={cardY + cardH / 2} x2={rightX - 4} y2={cardY + cardH / 2}
          stroke={DZ.ink} strokeWidth={1.6} />
        <text x={W / 2} y={cardY + cardH / 2 - 12} textAnchor="middle" fill={DZ.ink}
          fontFamily={DZmono} fontSize="11.5" fontWeight={600} letterSpacing="0.06em">PAIRED</text>
        <text x={W / 2} y={cardY + cardH / 2 + 20} textAnchor="middle" fill={DZ.muted}
          fontFamily={DZsans} fontSize="10.5" fontStyle="italic">written atomically, same confirmation</text>
      </svg>

      <Card x={leftX} title="Encrypted Asset contract" sub="storage slot k">
        <Row k="Ciphertext" v="AES-GCM-Enc(value, stateKey, nonce, AAD)" />
        <Row k="Width" v="32 bytes" />
        <Row k="Plaintext on-chain" v="never" />
        <Row k="Stale / cross-slot replay" v="fails GCM tag check" />
      </Card>

      <Card x={rightX} title="Metadata Registry" sub="record for slot k">
        <Row k="Nonce" v="12 bytes" />
        <Row k="Auth tag" v="16 bytes" />
        <Row k="Version" v="uint64 · bumped per accepted write" />
        <Row k="Domain · cipher" v="bytes4 · bytes4 (epoch-migratable)" />
      </Card>

      {/* AAD strip */}
      <div style={{
        position: 'absolute', left: marginX + 40, right: marginX + 40, top: 448,
        borderTop: `2px solid ${DZ.p2}`, paddingTop: 8,
        display: 'flex', alignItems: 'baseline', gap: 22,
      }}>
        <span style={{ fontFamily: DZmono, fontSize: 10, fontWeight: 700, color: DZ.p2, letterSpacing: '0.14em' }}>AAD</span>
        <span style={{ fontFamily: DZmono, fontSize: 12.5, color: DZ.ink, fontWeight: 500 }}>
          domainTag ‖ contractAddress ‖ chainId ‖ storageKey ‖ version
        </span>
        <span style={{ fontFamily: DZsans, fontSize: 11, color: DZ.muted, fontStyle: 'italic' }}>
          a ciphertext authenticates nowhere but its own slot, contract, chain, and version
        </span>
      </div>

      {/* state key strip */}
      <div style={{ position: 'absolute', left: stripX, top: stripY - 34 }}>
        <span style={{ fontFamily: DZmono, fontSize: 10, fontWeight: 700, color: DZ.p1, letterSpacing: '0.14em' }}>STATE KEY — NEVER AT REST</span>
        <span style={{ fontFamily: DZsans, fontSize: 11, color: DZ.muted, fontStyle: 'italic', marginLeft: 14 }}>
          Shamir t-of-n across guardians · any t reconstruct · fewer than t learn nothing
        </span>
      </div>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} style={{
          position: 'absolute', left: stripX + i * (shardW + shardGap), top: stripY,
          width: shardW, height: 54, boxSizing: 'border-box',
          background: i < t ? DZ.p1Tint : DZ.white,
          border: `1.25px solid ${i < t ? DZ.p1 : DZ.line}`,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
        }}>
          <span style={{ fontFamily: DZmono, fontSize: 11.5, fontWeight: 700, color: i < t ? DZ.p1 : DZ.muted }}>G{i + 1}</span>
          <span style={{ fontFamily: DZsans, fontSize: 9.5, color: DZ.muted }}>HSM shard</span>
        </div>
      ))}
      <div style={{
        position: 'absolute', left: stripX + stripW + 26, top: stripY + 8,
        fontFamily: DZsans, fontSize: 11, color: DZ.body, lineHeight: 1.5, width: 210,
      }}>
        shaded = one reconstructing quorum (t = {t}) inside an attested runtime, transiently
      </div>

      <DZFooter num="2"
        caption="Domain binding plus per-slot versioning closes ciphertext replay and stale-state proofs; cipher agility (cipherId) keeps the AEAD migratable across key-rotation epochs." />
    </div>
  );
}

window.FigureZ2 = FigureZ2;
