# Doxa Litepaper Outline

This is the working outline for writing the Doxa litepaper properly. The goal is
to separate planning from drafting so the final paper has a clear argument,
technical depth, and consistent voice.

## 0. Writing Objective

The litepaper should explain Doxa as a technical protocol, not as a product
pitch.

The paper must answer:

- What problem does Doxa solve?
- What state does Doxa maintain?
- What does a valid Doxa transaction prove?
- How does the sequencer construct a batch?
- What exactly is proven off-chain?
- What exactly is verified on-chain?
- What are the trust assumptions?
- What is implemented today versus future work?

Target reader:

- ZK engineers
- protocol researchers
- smart contract auditors
- infrastructure teams
- technically serious users or investors

Tone:

- precise
- explanatory
- protocol-first
- honest about trust assumptions
- no vague privacy marketing
- no unsupported claims

## 1. Proposed Final Structure

### 1. Abstract

Purpose:

Summarize Doxa in one dense but readable page.

Must include:

- Doxa is a ZK private transaction protocol.
- It maintains four state trees.
- It supports deposits and private transactions.
- It batches state transitions off-chain.
- It verifies one aggregated Groth16 proof on Ethereum.
- It uses a sequencer/prover/settlement contract architecture.

Do not include:

- implementation minutiae
- roadmap details
- long explanations of Plonky2 or Groth16

Status:

Write this late, after the technical sections stabilize.

### 2. Motivation

Purpose:

Explain why Doxa exists before introducing its architecture.

Must cover:

- Public blockchains reveal transaction data.
- Private protocols need valid state transitions without revealing witnesses.
- Direct on-chain verification of rich private computation is expensive.
- Batching and recursive aggregation reduce verification cost.
- Sequencers are useful but must not be trusted to alter proven state.

Key claim:

Doxa moves private execution and proof generation off-chain while keeping final
state verification on-chain.

Needed facts:

- No benchmarking claims unless we collect numbers.
- Avoid claiming decentralization if the current operator model is centralized.

### 3. Design Goals

Purpose:

State the design principles that explain the architecture.

Subsections:

- Unified note and account private state
- Fixed-shape proving from variable user activity
- Sequencer accountability
- Efficient Ethereum settlement
- Recoverable operation

Must explain:

- Why four trees exist.
- Why padding exists.
- Why transaction proof public inputs are the source of truth.
- Why the final verification target is Groth16.
- Why local tree state is a cache, not authority.

### 4. System Overview

Purpose:

Give the reader the complete system map before details.

Actors/components:

- User/client
- Sequencer
- Prover service
- Optional aggregation workers
- Settlement contract
- Operator
- ERC20 monitored token

Flow:

1. User deposits or submits private transaction proof.
2. Sequencer verifies and extracts leaves.
3. Sequencer constructs fixed-size batch.
4. Sequencer registers proposed roots on-chain.
5. Prover generates proof stack.
6. Sequencer confirms batch.
7. Contract promotes roots to confirmed state.

Diagram needed:

Figure 1: System participants and message flow.

Diagram should show:

- user to contract deposit path
- user to sequencer private tx path
- sequencer to prover path
- prover to sequencer proof result
- sequencer to settlement contract register/confirm path

### 5. State Model

Purpose:

Define the protocol's canonical public state.

Must cover:

- Notes commitment tree
- Notes nullifier tree
- Accounts commitment tree
- Accounts nullifier tree
- Latest roots
- Confirmed roots
- Batch size relationship

Core formula:

```text
noteBatchSize = accountBatchSize * 8
```

Must explain:

- Commitment trees represent creation.
- Nullifier trees represent consumption.
- Notes model private outputs.
- Accounts model private account state.
- Latest roots advance at registration.
- Confirmed roots advance after proof verification.

Diagram needed:

Figure 2: Four-tree state model.

Diagram should show:

- four roots
- commitment vs nullifier split
- note-level vs account-level split
- one account slot mapping to eight note leaves

Code facts to verify:

- Tree depth used by server.
- Batch size defaults.
- Whether all four roots are initialized from genesis roots.

### 6. Protocol Objects

Purpose:

Define recurring terms before transaction and batch sections.

Objects:

- Note commitment
- Note nullifier
- Account commitment
- Account nullifier
- Slot
- Batch
- Dummy leaf
- Public input
- SuperAggregator public input commitment

Must include:

- 32-byte leaves represented as four Goldilocks field elements.
- Field-safe parsing for note commitments.
- Difference between real leaves and deterministic dummy leaves.

Potential appendix link:

Exact public input layout belongs in appendix, not main body.

### 7. Deposit Protocol

Purpose:

Explain how public ERC20 assets enter private state.

Subsections:

- Deposit creation
- Delegated deposit creation
- Balance-delta accounting
- Deposit state machine
- Withdrawal path
- Validation into notes commitment tree
- External/native notes

State machine:

```text
None -> Pending -> Validated
None -> Pending -> Withdrawn
```

Must be precise about:

- Duplicate note commitments revert.
- Pending deposits can be withdrawn by recipient.
- Bridge-tracked notes must be pending to validate.
- Non-bridge notes may be included as external notes.
- Current implementation marks tracked deposits validated at registration time.

Diagram needed:

Figure 3: Deposit lifecycle.

Code facts to verify:

- Whether deposit validation occurs at register or confirm.
- Whether `recipient` is always payer for delegated deposits.
- Whether fee-on-transfer behavior is intentionally supported.

### 8. Private Transaction Protocol

Purpose:

Explain what a private transaction contributes and how the sequencer handles it.

Must cover:

- Input notes -> note nullifiers
- Output notes -> note commitments
- Input account state -> account nullifier
- Output account state -> account commitment
- Proof public inputs as source of truth
- API request fields are not authoritative
- Proof verification required for private tx path

Need detailed PI layout:

Summarize in body:

```text
is_real
account nullifier
account commitment
8 note nullifiers
8 note commitments
```

Put exact offsets in appendix.

Key invariant:

The leaves batched by the sequencer must equal the leaves exposed by verified
transaction proof public inputs.

### 9. Batch Construction

Purpose:

Explain how variable requests become fixed-size circuit inputs.

Subsections:

- Account-level slot model
- Slot types
- Deposit packing
- Batch flush conditions
- Finalization steps
- Sorting rules
- Sorting permutations
- Deterministic padding

Slot types:

- Private transaction slot
- Deposit slot
- Empty slot

Must explain:

- One account slot has 1 AC, 1 AN, 8 NC, 8 NN.
- Deposits occupy NC positions only.
- Empty slots preserve fixed circuit shape.
- Nullifiers are sorted, commitments preserve insertion order.
- Sorting permutations recover slot-to-sorted-leaf mapping.

Diagram needed:

Figure 4: Batch slot layout and final arrays.

Code facts to verify:

- Whether deposits can share a slot with private txs. Expected: no.
- How open deposit slot is closed.
- How duplicate AN/NN leaves are detected in-batch.

### 10. Sequencer Registration Flow

Purpose:

Describe the sequencer's behavior before and after on-chain registration.

Must cover:

- Batch finalization
- Root preflight against contract latest roots
- Tree witness construction
- Call to `registerTransactionBatchUpdate`
- Extraction of `batchId`
- Local optimistic tree advance
- Proving request submission
- Pending registry

Important distinction:

The sequencer advances local trees after successful registration, but commits to
durable WAL only after confirmation.

Code facts to verify:

- What exactly is stored in `TxBatch`.
- Current requeue behavior on proof failure.
- Whether private tx requests are stored for retry.

### 11. Contract Registration Semantics

Purpose:

Specify what the settlement contract does during register.

Must cover:

- Operator-only access
- Paused check
- Pending capacity
- Batch length checks
- Deposit state checks
- Nullifier sortedness checks
- Public-input commitment construction
- Pending batch storage
- Latest root advancement
- Leaf count advancement

Need exact commitment formula:

```text
keccak256(
  old NC root || new NC root || packed NC leaves ||
  old NN root || new NN root || packed NN leaves ||
  old AC root || new AC root || packed AC leaves ||
  old AN root || new AN root || packed AN leaves
)
```

Clarify:

- Packed arrays are contiguous 32-byte values.
- Ordering must match prover.
- This commitment is converted into eight Groth16 public inputs.

### 12. Proving Pipeline

Purpose:

Explain what the prover proves.

Subsections:

- Proving request contents
- Four tree proofs
- Transaction proof aggregation
- Dummy proof generation
- Pre-proving consistency guards
- Off-circuit sanity checks

Must describe the five proof objects:

- NC tree proof
- NN tree proof
- AC tree proof
- AN tree proof
- TX aggregation proof

Must explain:

- Tree proofs establish root transitions.
- TX aggregation binds transaction leaves.
- Dummy proofs keep aggregation fixed-size.
- Off-circuit checks mirror circuit constraints.

Diagram needed:

Figure 5: Proof stack.

### 13. SuperAggregator Statement

Purpose:

State the exact combined proof statement in prose.

Informal statement:

Given four valid tree transition proofs and one valid transaction aggregation
proof, the leaves inserted into the four trees are consistent with all real and
dummy transaction slot public inputs, and the resulting tree public inputs hash
to the registered batch commitment.

Subsections:

- Commitment equality
- Nullifier multiset equality
- Real vs dummy gating
- Public input commitment

Need care:

- Do not overclaim if some checks happen off-circuit only.
- Verify which equality checks are in-circuit versus diagnostic/off-circuit.

Code facts to verify:

- Which SuperAggregator constraints are gated by `is_real`.
- How AN/NN multiset equality is enforced.
- Whether public-input Keccak is inside SuperAggregator or represented by root
  public inputs.

### 14. BN128 and Groth16 Wrapping

Purpose:

Explain why the final proof is Groth16 and how the wrapper fits.

Must cover:

- Plonky2 native proof is not the direct Ethereum verification object.
- BN128 wrapper bridges proof systems.
- Groth16 verifier is Solidity-compatible.
- Final contract input is eight uint32 words from Keccak digest.

Do not overdo:

- Avoid deep cryptographic internals unless verified.

### 15. Confirmation Flow

Purpose:

Specify second phase.

Must cover:

- `confirmBatch(batchId, proof)`
- Slot lookup by `batchId % MAX_PENDING_BATCHES`
- Unknown batch behavior
- Already confirmed behavior
- Keccak digest to public inputs
- Groth16 verifier call
- Confirmed root update
- Pending slot freeing

Diagram needed:

Figure 6: Two-phase lifecycle.

### 16. Latest vs Confirmed Roots

Purpose:

Clarify a subtle but critical design point.

Must explain:

- Latest roots advance at registration.
- Confirmed roots advance at confirmation.
- This enables pipelining.
- It complicates recovery.
- Recovery should reconcile against confirmed roots first.

This section should be explicit because readers will otherwise assume one root
per tree.

### 17. Recovery and Persistence

Purpose:

Explain operational correctness after restart.

Must cover:

- Local trees are cache/witness state.
- Chain is authoritative.
- Snapshots
- WAL
- Store metadata
- Chain cursors
- Replay from chain
- Reconstruct deterministic padding
- Handle pending batches

Need verify:

- Exact recovery path for registered-but-unconfirmed batches.
- Whether calldata recovery currently supports all four arrays.

### 18. Security Model

Purpose:

Separate cryptographic guarantees from operational assumptions.

Subsections:

- Cryptographic soundness
- Leaf binding
- Double-spend resistance
- Deposit safety
- Operator trust
- Artifact integrity
- Availability
- Non-goals

Must be honest:

- Current design has an operator.
- Sequencer controls liveness/order.
- Proofs enforce correctness, not availability.
- Artifact mismatch is critical.
- Deposit validation at register time should be explicitly called out.

### 19. Failure Modes

Purpose:

Show professional maturity by documenting how things fail.

Cases:

- Invalid API proof
- Out-of-field leaf
- Duplicate note commitment
- Stale local root
- Pending queue full
- Invalid sortedness
- Prover failure
- Confirmation revert
- Verifier mismatch
- Sequencer restart
- Chain reorg, if handled or not handled

Need decide:

- Whether chain reorg handling exists. If not, state as open area.

### 20. Implementation Status

Purpose:

Explain what exists today.

Must include:

- Doxa client
- Doxa trees
- Doxa server
- Doxa contracts
- artifact generation
- local e2e scripts
- nightly Rust requirement
- Foundry submodule requirement

Avoid:

- Long internal file names in main body.
- Legacy crate names unless in a footnote or implementation appendix.

### 21. Roadmap

Purpose:

Separate protocol ambition from current implementation.

Categories:

- Naming and docs cleanup
- Artifact pipeline hardening
- Request persistence
- Pending batch retry semantics
- Permissionless confirmation
- Operator decentralization
- Audits
- SDK/wallet integration
- Gas benchmarks
- Data availability and exits

### Appendix A. Public Input Layout

Purpose:

Make the paper auditable.

Include:

- TX proof PI layout
- Tree proof PI leaf offset
- SuperAggregator commitment formula
- Keccak-to-public-input conversion
- Encoding endianness
- 32-byte leaf -> four field elements

### Appendix B. Contract Interface Summary

Purpose:

Summarize external methods.

Include:

- deposit methods
- withdrawal
- batch registration
- confirmation
- debug/dry-run helpers

### Appendix C. Core Invariants

Purpose:

List invariant checklist.

Include:

- batch size relation
- full-size arrays
- sorted nullifiers
- latest vs confirmed root rules
- deposit state transitions
- leaf binding
- commitment preimage ordering

### Appendix D. Glossary

Purpose:

Define terms consistently.

## 2. Research and Verification Checklist

Before writing final prose, verify these facts from code:

- Exact circuit statement of private transaction proof.
- Exact tree proof public input structure.
- Exact SuperAggregator in-circuit constraints.
- Whether AN/NN multiset equality is in-circuit or only off-circuit guarded.
- Whether Keccak public-input commitment is computed inside the circuit or only
  derived around the Groth16 wrapper.
- Deposit validation timing: register versus confirm.
- Current behavior on proof failure after registration.
- Current behavior on `confirmBatch` revert.
- Recovery behavior for pending batches.
- Whether chain reorgs are handled.
- Batch size defaults and artifact assumptions.
- Tree genesis root derivation.
- Dummy leaf derivation formula.
- Whether duplicate nullifiers are rejected by tree proof, batch builder, or
  both.

## 3. Diagram Plan

Minimum diagrams:

1. System architecture and message flow.
2. Four-tree state model.
3. Deposit state machine.
4. Slot layout and batch finalization.
5. Proof stack.
6. Two-phase on-chain lifecycle.
7. Latest roots vs confirmed roots.
8. Recovery flow.

Each diagram should have a caption explaining the invariant it illustrates.

## 4. Writing Plan

Write in this order:

1. State Model
2. Protocol Objects
3. Private Transaction Protocol
4. Batch Construction
5. Contract Registration Semantics
6. Proving Pipeline
7. SuperAggregator Statement
8. Confirmation Flow
9. Recovery and Persistence
10. Security Model
11. Failure Modes
12. Motivation
13. Abstract
14. Roadmap

Reason:

The technical sections determine what can honestly be claimed in the abstract,
motivation, and roadmap.

## 5. Quality Bar

The final paper should satisfy:

- A protocol engineer can implement the high-level flow from the paper.
- An auditor can identify the trust boundaries.
- A ZK engineer can map proof objects to public inputs.
- A contract engineer can understand what the contract verifies.
- A reader can distinguish current implementation from roadmap.
- Every major claim is backed by code, a formula, or an explicit assumption.

