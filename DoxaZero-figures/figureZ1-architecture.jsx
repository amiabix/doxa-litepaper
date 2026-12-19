// Figure Z1 · Doxa Zero — System architecture (v2)
//
// Layout fixes from v1:
//   • taller canvas (800); top instruction track clear of header and divider labels
//   • ⑥/⑦ labels moved onto vertical segments, away from box edges
//   • prover moved bottom-left; witness/proof routes clear of user + guardian boxes
//   • every sub-label sits just below its line (litepaper convention), never through a box

function FigureZ1() {
  const W = 1280, H = 800, marginX = 64;

  const userBox   = dzBox(150, 330, 180, 140);   // x 60–240,  y 260–400
  const execBox   = dzBox(505, 380, 220, 160);   // x 395–615, y 300–460
  const proverBox = dzBox(180, 645, 200, 130);   // x 80–280,  y 580–710
  const guardBox  = dzBox(505, 645, 240, 140);   // x 385–625, y 575–715
  const seqBox    = dzBox(960, 300, 210, 130);   // x 855–1065, y 235–365
  const assetBox  = dzBox(1055, 575, 300, 270);  // x 905–1205, y 440–710

  const dividerX = 760;

  return (
    <div style={{
      position: 'relative', width: W, height: H, background: DZ.paper,
      fontFamily: DZsans, color: DZ.ink, overflow: 'hidden',
    }}>
      <DZHeader num="1" title="Doxa Zero system architecture"
        dek="Custody, execution, and settlement are three separate actors. Guardians hold the state key in threshold shards; a stateless attested runtime executes; the chain verifies and applies." />

      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
        <DZMarkers />
        <DZDivider x={dividerX} top={258} bottom={725} labelY={250} leftLabel="OFF-CHAIN" rightLabel="ON-CHAIN" />

        {/* ① User → Sequencer — top track */}
        <DZArrow
          path={[[userBox.cx, userBox.top - 6], [userBox.cx, 222], [seqBox.cx, 222], [seqBox.cx, seqBox.top - 6]]}
          tone="ink" index="①"
          label="sequence(encPayload, sig)"
          sub="EIP-712 signed · payload encrypted to executor key"
          labelAt={{ segment: 1, t: 0.5, dy: -10, anchor: 'middle' }}
        />

        {/* ② Sequencer → Executor */}
        <DZArrow
          path={[[seqBox.left - 4, 318], [execBox.right + 6, 318]]}
          tone="ink" index="②"
          label="ordered batch"
          labelAt={{ segment: 0, t: 0.45, dy: -12, anchor: 'middle' }}
        />

        {/* ③ Executor → Guardians — attestation */}
        <DZArrow
          path={[[460, execBox.bottom + 4], [460, guardBox.top - 6]]}
          tone="mut" index="③"
          label="attest"
          labelAt={{ segment: 0, t: 0.3, dx: -12, anchor: 'end' }}
        />

        {/* ④ Guardians → Executor — threshold shards */}
        <DZArrow
          path={[[550, guardBox.top - 6], [550, execBox.bottom + 4]]}
          tone="p1" index="④"
          label="≥ t shards"
          sub="Enc(shardᵢ, enclave key)"
          labelAt={{ segment: 0, t: 0.52, dx: 12, anchor: 'start' }}
        />

        {/* ⑤ Executor → Prover — witness */}
        <DZArrow
          path={[[420, execBox.bottom + 4], [420, 530], [230, 530], [230, proverBox.top - 4]]}
          tone="mut" index="⑤"
          label="witness bundle"
          labelAt={{ segment: 1, t: 0.68, dy: -10, anchor: 'middle' }}
        />
        {/* Prover → Executor — proof */}
        <DZArrow
          path={[[proverBox.right + 4, 645], [340, 645], [340, 450], [execBox.left - 4, 450]]}
          tone="mut" dashed thin
          label="Groth16 proof"
          labelAt={{ segment: 1, t: 0.52, dx: 10, anchor: 'start' }}
        />

        {/* ⑥ Phase 1 — registerBatch */}
        <DZArrow
          path={[[execBox.right + 6, 350], [840, 350], [840, 470], [assetBox.left - 4, 470]]}
          tone="p1" dashed index="⑥"
          label="registerBatch"
          sub="pins piCommitment"
          labelAt={{ segment: 1, t: 0.4, dx: 12, anchor: 'start' }}
        />

        {/* ⑦ Phase 2 — confirmBatch */}
        <DZArrow
          path={[[execBox.right + 6, 415], [800, 415], [800, 600], [assetBox.left - 4, 600]]}
          tone="p2" index="⑦"
          label="confirmBatch(proof)"
          sub="verify → apply → bump versions"
          labelAt={{ segment: 1, t: 0.78, dx: -12, anchor: 'end' }}
        />
      </svg>

      {/* Boxes */}
      <DZActorBox box={userBox} index="A" title="User / Custodian" sub="wallet · EIP-712"
        line="Signs the plaintext instruction; encrypts the payload to the executor key. Signature stays public — payload does not." />

      <DZActorBox box={execBox} index="C" title="Confidential Executor" sub="TEE · attested · stateless" strong tone="p2"
        line="Reconstructs the state key per batch inside the enclave; decrypts, executes, re-encrypts; zeroizes. Holds nothing across batches — swappable with no state migration." />

      <DZActorBox box={proverBox} index="D" title="Proof Engine" sub="circuits + prover fleet"
        line="Per-transition proofs aggregated to one Groth16 per batch. Authorization is verified in-statement." />

      <DZActorBox box={guardBox} index="E" title="Guardian Network" sub="t-of-n Shamir · HSM shards" tone="p1"
        line="Independent parties. Each verifies attestation itself — on-chain approval alone never suffices. Fail-closed. Guardians never see state." />

      <DZActorBox box={seqBox} index="B" title="Sequencer Contract" sub="on-chain intake"
        line="Records encrypted payload + signature; per-sender nonces stop replays. Never sees plaintext, never executes." />

      {/* Encrypted Asset contract — two-phase settlement */}
      <div style={{
        position: 'absolute', left: assetBox.x, top: assetBox.y, width: assetBox.w, height: assetBox.h,
        background: DZ.white, border: `1.5px solid ${DZ.ink}`, padding: '14px 16px',
        display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            width: 18, height: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            background: DZ.paper, border: `1px solid ${DZ.ink}`,
            fontFamily: DZmono, fontSize: 10, fontWeight: 600,
          }}>F</span>
          <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em' }}>Encrypted Asset Contract</span>
        </div>
        <div style={{ fontFamily: DZmono, fontSize: 10, color: DZ.muted, letterSpacing: '0.05em', marginTop: 4 }}>
          ciphertext slots · on-chain
        </div>
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <DZPhaseRow tone="p1" tag="PHASE 1" title="Registration"
            fns={['registerBatch']}
            state="inputs match storage + versions · stores piCommitment" />
          <DZPhaseRow tone="p2" tag="PHASE 2" title="Confirmation"
            fns={['confirmBatch']}
            state="Groth16 verify · write ciphertexts · bump versions" />
        </div>
        <div style={{
          marginTop: 'auto', paddingTop: 8, borderTop: `1px solid ${DZ.hair}`,
          fontFamily: DZmono, fontSize: 10, color: DZ.muted, letterSpacing: '0.04em',
        }}>
          Metadata Registry · ApprovedRuntime set
        </div>
      </div>

      <DZFooter num="1"
        caption="A compromised executor can leak plaintext; it cannot steal, forge, or censor undetectably — authorization and validity are verified inside the proof, and the executor holds no long-term secrets." />
    </div>
  );
}

window.FigureZ1 = FigureZ1;
