# Doxa: A Validity-Proved Shielded Settlement Protocol

DoxaLabs Protocol Team  
admin@doxalabs.xyz  
Technical draft v0.4  
April 2026

## Abstract

Doxa is a zero-knowledge settlement protocol for private stablecoin-denominated transfers on public blockchains. It lets users enter a shielded state system through an on-chain escrow contract, transact through private account and note commitments, and finalize batches with succinct validity proofs. The public settlement layer verifies correctness, tracks spent nullifiers, and records compact batch commitments. It does not learn private balances, note contents, counterparties, transaction witnesses, or subpool-local compliance records.

The protocol separates three concerns that are often conflated. Subpools define institutional policy boundaries. A coordinator orders approved proof artifacts into fixed-size batches. A proving pipeline recursively aggregates transaction proofs, binds them to the exact ordered batch preimage, and produces a Groth16 proof for the target public chain verifier. The settlement contract finalizes a batch only after verifying that proof against the submitted batch commitment.

The current implementation uses the internal namespace `Tessera` in code and contracts, while this paper uses the product name `Doxa`. The current branch no longer exposes a sequencer as the primary protocol role. Older repository comments, service names, and draft diagrams still use sequencer terminology in places, but the intended architecture is coordinator or operator based: transactions are policy-approved before batching, and ordering is a settlement coordination function rather than a separate private mempool role.

On-chain state in the current contract is compact. The contract maintains an incremental Poseidon Merkle tree whose leaves are proven `batchPoseidonRoot` values, a history of confirmed tree roots, a global nullifier set, pending and confirmed batch commitments keyed by `keccak256(batchPreimage)`, and deposit records keyed by deposit note commitment. Each proven batch contributes one root to the on-chain tree; the 512 output commitments inside that batch are committed below the batch root and can be checked through batch membership proofs.

This document describes Doxa as a technical protocol. It emphasizes the implemented flow, the proof and batch semantics, the institutional subpool model, the current trust assumptions, and the open design questions that must be resolved before a final whitepaper.

## Table of Contents

1. Motivation
2. Design Goals
3. System Architecture
4. Protocol Objects
5. State and Commitment Model
6. Deposits and Bridge Entry
7. Private Transactions
8. Ordering and Batch Construction
9. Proof Pipeline
10. On-Chain Settlement Protocol
11. Subpools and Institutional Policy
12. Recovery, Liveness, and Data Availability
13. Security Model
14. Failure Modes
15. Implementation Status
16. Open Design Questions
17. Roadmap
18. References
19. Appendix A: Public Input Layouts
20. Appendix B: Contract Interface Summary
21. Appendix C: Core Invariants
22. Appendix D: Glossary
23. Important Notice

## 1. Motivation

### 1.1 Public Stablecoin Settlement Leaks Business Activity

Stablecoins give institutions a programmable settlement asset that can move across public blockchain rails. The weakness is visibility. Every public transfer exposes timing, amount, asset, and address relationships to anyone who can index the chain. Even when addresses are pseudonymous, institutional patterns are often linkable through repeated counterparties, recurring payment windows, deposit sizes, and operational cadence.

This leakage is not merely a user-experience issue. It can reveal treasury movement, settlement windows, liquidity needs, market-making behavior, customer relationships, and cross-border payment corridors. A competitor or analyst does not need to break cryptography to learn from this data. They only need to correlate public activity over time.

Private chains reduce public leakage, but they fragment liquidity and require participants to trust a separate settlement environment. Mixers and generic anonymity sets hide transfers, but they do not preserve an institution's compliance boundary. A regulated institution cannot outsource onboarding, screening, monitoring, audit, and disclosure obligations to an uncontrolled pool.

Doxa is built for the space between these models. It keeps settlement anchored to a public chain, keeps transaction contents private, and lets institutions enforce policy at the edge through subpools.

### 1.2 Private State Requires Public Verifiability

A private settlement system must hide state without hiding correctness. Users should not reveal notes, balances, account secrets, or counterparties. At the same time, the settlement contract must reject invalid transitions, duplicate spends, forged deposits, and unauthorized exits.

Zero-knowledge validity proofs provide this boundary. A user or subpool can prove that a private transaction consumed valid state, preserved accounting constraints, respected authorization rules, and produced valid output commitments without revealing the witness that made the statement true.

The remaining challenge is scale. Verifying every transaction proof directly on-chain is too expensive for a high-throughput settlement system. Doxa therefore batches transaction proofs and verifies one final proof per batch.

### 1.3 Batching Must Preserve the User-Proven Statement

Batching is useful only if the batcher cannot alter the private state transition. In Doxa, the coordinator does not get to invent leaves or nullifiers. It receives proof artifacts, extracts the public outputs needed for settlement, orders those outputs into slots, and commits that exact order through a batch preimage.

The final proof binds the batch root, shared roots, per-slot real flags, nullifiers, and output commitments to `keccak256(batchPreimage)`. If the coordinator changes the order or swaps a value, it changes the commitment and needs a proof for the new statement.

This is the core accountability property. The coordinator can choose inclusion and ordering, but it cannot make the settlement contract accept an invalid transition without a valid proof.

### 1.4 Institutional Privacy Needs Policy Boundaries

Institutions need privacy from the public chain and from unrelated participants, but they also need internal accountability. They may need customer files, transaction review, sanctions screening, source-of-funds records, reporting workflows, and audit trails. Doxa does not try to become the compliance provider. It provides a cryptographic settlement substrate that institutions can wrap with their own policy systems.

Subpools are the protocol abstraction for this. An account belongs to a subpool. A subpool commits policy authority into the main pool configuration. Transaction circuits bind to the current main pool configuration root, so policy membership is part of the proof statement. The precise operational policy can remain institution-specific.

### 1.5 Current Design Principle

The current design is organized around one principle:

```text
Private execution happens off-chain.
Policy happens at the subpool boundary.
Ordering happens at the coordinator.
Final correctness happens on-chain through proof verification.
```

This paper uses that framing throughout.

## 2. Design Goals

### 2.1 Preserve Settlement Composability

Doxa is designed to settle on public blockchain infrastructure rather than requiring every participant to move to a separate private network. The public chain provides escrow, final proof verification, root history, nullifier checks, and transparent settlement events. Private computation happens off-chain, but final validity is enforced by the contract.

The current implementation is EVM-oriented and uses Solidity, BN254/Groth16 verification, and Poseidon over Goldilocks-compatible data. The architecture is not meant to be limited to one public chain. Any target chain needs an escrow surface, a proof verifier, and a way to store roots, nullifiers, and batch commitments.

### 2.2 Keep Private Data Out of the Settlement Contract

The settlement contract does not need to learn note contents, account balances, customer identity, transaction witnesses, subpool review data, or viewing keys. It receives compact commitments and proof outputs. Its job is to verify that the proof corresponds to the submitted batch commitment and then update public settlement state.

The public chain sees enough to enforce global integrity:

- pending deposit note commitments
- pending batch commitments
- proof verification calls
- spent nullifiers
- appended batch roots
- confirmed root history

It does not see the private business meaning behind those commitments.

### 2.3 Support Institutional Policy Without Centralizing Compliance

Doxa is not a compliance oracle. It gives institutions a policy boundary before transactions enter the shared settlement flow. A subpool can run its own user database, approval service, monitoring workflow, audit log, and note delivery process. The protocol commits to subpool membership and approval roots, but it does not decide who satisfies an institution's policy.

This distinction is important for legal and operational clarity. Doxa provides proof-backed settlement infrastructure. Institutions and integrators remain responsible for their regulated workflows.

### 2.4 Use Fixed-Shape Proofs for Variable Activity

User activity is variable. Proof circuits are easier to aggregate when they have fixed shape. Doxa converts variable activity into fixed-size batches by padding empty slots with dummy proofs.

For private transaction batches, the current batch size is 64 proof slots. Each slot contributes one output account commitment and seven output note commitments. This gives 512 output commitments per batch.

For bridge transaction batches, the current batch size is 512 proof slots split into 256 withdrawals and 256 deposits. Each slot contributes one output account commitment. This also gives 512 output commitments per batch.

The uniform 512-leaf batch subtree is a useful design point. It gives the prover and contract a consistent object to bind: `batchPoseidonRoot`.

### 2.5 Make State Reconstructible

Local services may maintain state mirrors for efficiency, but confirmed state must be reconstructible from chain-authoritative data. The current state service replays proven batch events, fetches the original submission calldata, extracts the batch root and nullifiers from the preimage, and rebuilds the local tree and nullifier set.

This is the correct failure boundary. Loss of a coordinator database cannot let anyone forge state. It may delay service, but confirmed roots and nullifiers remain derivable from the public contract and submitted calldata.

### 2.6 Be Honest About Current Gaps

The current branch is not a polished protocol release. Some code comments and docs still refer to older sequencer or four-tree designs. Subpool policy key modeling needs alignment. Withdrawal token release is marked as an implementation gap in the current contract path. Phase 1 recovery semantics need a crisp protocol rule.

This draft states these gaps directly rather than hiding them behind marketing language.

## 3. System Architecture

### 3.1 Participants and Components

Doxa has seven major components in the current architecture.

1. **User or client wallet.** The user holds account secrets, note secrets, and authorization keys. The client constructs deposits, notes, accounts, and transaction witnesses. Depending on deployment, it may generate proofs locally or use an approved proving service.
2. **Institution or subpool service.** The subpool is the policy boundary. It can run onboarding, user records, approval signatures, monitoring, note delivery, and audit logs. It decides whether a user's transaction is eligible for batching under that subpool's policy.
3. **Coordinator or operator.** The coordinator receives approved proof artifacts, checks batch compatibility, orders them into slots, pads the batch, computes the batch preimage, and submits Phase 1 and Phase 2 transactions. It controls liveness and ordering, not validity.
4. **Prover and aggregation pipeline.** The prover verifies or aggregates transaction proofs, proves the batch output commitment tree, binds the final proof to the batch preimage, and produces a Groth16 proof for the settlement contract.
5. **Settlement contract.** The contract escrows the monitored token, stores deposit state, stores pending batch commitments, verifies proofs, checks nullifier freshness, appends proven batch roots, and records confirmed roots.
6. **State indexer.** The indexer mirrors confirmed roots, batch roots, nullifiers, leaf indices, and deposit status. It can be run by coordinators, subpools, auditors, or users.
7. **Monitored token.** The current contract is deployed for one monitored ERC-20-style token per deployment. Multi-asset support is a protocol and contract design surface, not fully completed in the current path.

### 3.2 End-to-End Flow

The full settlement flow has four stages.

First, assets enter escrow. A user creates a deposit note commitment and calls `depositAndRegister`. The settlement contract pulls the monitored token into escrow and records the note commitment as `Pending`.

Second, a user or subpool prepares a private transaction proof. The proof exposes only the public inputs needed for batching: roots, real or dummy flag, nullifiers, output commitments, and type-specific public values. The private witness remains off-chain.

Third, the coordinator builds a batch. It selects compatible proofs, fixes slot order, pads empty slots, computes the 512-leaf batch subtree root, constructs `batchPreimage`, and submits the Phase 1 transaction.

Fourth, the prover generates a final proof for that exact preimage. Anyone can submit Phase 2 with the same `batchPreimage` and the proof. The contract verifies the proof, applies nullifier and deposit effects, appends `batchPoseidonRoot`, and emits the new confirmed root.

### Figure 1: System Architecture

```mermaid
flowchart LR
    U[User / Client]
    S[Institution / Subpool Service]
    O[Coordinator / Operator]
    P[Prover / Aggregation Pipeline]
    C[Settlement Contract]
    X[State Indexer]

    U -->|depositAndRegister / withdrawPendingDeposit| C
    U -->|transaction witness or proof request| S
    S -->|policy approval + proof artifact| O
    O -->|order slots, pad batch, build batchPreimage| O
    O -->|Phase 1: submitTransactionBatch or submitBridgeTxBatch| C
    O -->|exact batchPreimage + proofs| P
    P -->|Groth16 proof bound to keccak256(batchPreimage)| O
    O -->|Phase 2: proveTransactionBatch or proveBridgeTxBatch| C
    C -->|events, roots, nullifiers, deposit state| X
    X -->|confirmed state mirror| U
    X -->|confirmed state mirror| S
    X -->|confirmed state mirror| O
```

### 3.3 What the Coordinator Sees

The coordinator needs enough data to build the batch preimage. For private transaction batches, it sees the proof public inputs that include:

- the referenced state root
- the main pool configuration root
- the real or dummy flag
- account nullifier
- output account commitment
- input note nullifiers
- output note commitments

The coordinator does not need private witnesses, account private identifiers, note plaintext, balances, memos, or customer records. If a deployment gives the coordinator more information, that is a deployment choice, not a protocol requirement.

### 3.4 What the Subpool Sees

The subpool visibility model is a product decision. A subpool may see only proof artifacts and policy metadata, or it may operate a richer institutional backend with user records, note delivery, viewing information, transaction monitoring, and audit records. The protocol keeps these models distinct.

For institutional deployments, the subpool is the place where policy is enforced and audit data is retained. The settlement contract is not the compliance system.

### 3.5 What the Public Chain Sees

The public chain sees:

- token movement into escrow
- pending deposit note commitments
- submitted batch commitments
- proof verification calls
- used nullifiers
- appended batch roots
- confirmed root history
- deposit status transitions

The public chain does not need:

- note plaintext
- private account state
- private identifiers
- account balances
- counterparty identities
- subpool-local policy decisions
- audit logs

This is the intended visibility boundary.

## 4. Protocol Objects

### 4.1 Field Elements and Hash Outputs

The current implementation represents many commitments as four Goldilocks field elements. A `HashOutput` is a 4-element value. When the contract receives these values, they are encoded as 32 bytes using the contract's Goldilocks preimage convention. The contract converts those bytes back into a little-endian packed `uint256` for Poseidon operations and mapping lookups.

This encoding detail matters because the batch preimage is hashed with Keccak. The proof and the contract must agree on the exact byte layout. If the field-element byte order changes, `keccak256(batchPreimage)` changes and the proof no longer verifies.

### 4.2 Account

A Doxa account is a private state container scoped to one subpool. In the client code, a `StandardAccount` contains:

- `private_identifier`
- `subpool_id`
- `nonce`
- spend authorization
- consume authorization
- an account state tree for per-asset balances

The account commitment is computed over:

```text
private_identifier
subpool_id
account_state_tree_root
nonce
spend public key or placeholder
consume auth mode
consume public key or placeholder
```

The commitment is public. The account contents are private.

### 4.3 Account Address

An account address is the shareable target for notes. It contains:

```text
subpool_id
public_id
```

The `public_id` is derived from the private identifier. The private identifier itself is never shared. The `subpool_id` tells counterparties and subpool infrastructure which policy domain the account belongs to.

This matters for inter-subpool transfers. A sender can create an output note addressed to a recipient in another subpool because the recipient address includes that target subpool.

### 4.4 Account Nullifier

An account nullifier is a spend marker for an account state. It is derived from the account commitment and the account's nullifier key.

The contract stores used account nullifiers in a global mapping. If the same account state is consumed twice, the second finalization reverts because the nullifier is already marked used.

### 4.5 Standard Note

A standard note is a private transfer object. In the client code, a note commits to:

- note identifier
- amount
- asset id
- recipient account address
- sender account address
- memo data outside the public settlement view

The recipient can later spend the note by proving ownership and revealing the corresponding note nullifier. The note commitment can be included in a batch root without exposing the note contents.

### 4.6 Note Nullifier

A note nullifier is derived from:

```text
note_commitment
note_position
nullifier_key
```

It proves that a note has been consumed without revealing the note itself. The current settlement contract stores note nullifiers in the same global nullifier mapping as account nullifiers.

### 4.7 Deposit Note

A deposit note represents public assets entering the shielded system. It commits to:

- note identifier
- recipient account address
- amount
- asset id

The settlement contract stores deposit records by deposit note commitment. A deposit begins as `Pending`, can be withdrawn while pending, and becomes `Validated` when a bridge deposit proof is finalized.

### 4.8 Subpool Configuration

A subpool is a policy domain. The current client code models a `SubpoolConfig` commitment and a `MainPoolConfigTree`. The main pool configuration tree commits subpool commitments under subpool ids. Transaction proofs include the `mainpool_config_root`, and the settlement contract checks that the batch references the current `poolConfigRoot`.

There is a current implementation mismatch to resolve. Some comments describe approval, rejection, and consume keys as a three-key subpool model. The current `SubpoolConfig` implementation centers on an approval key commitment. The public specification needs to describe the model that will actually ship.

## 5. State and Commitment Model

### 5.1 Current On-Chain State

The current settlement contract does not store four independent on-chain Merkle trees for note commitments, note nullifiers, account commitments, and account nullifiers. That older model appears in prior drafts and stale docs, but it is not the current contract state model.

The current contract stores:

- one append-only Poseidon incremental Merkle tree
- one `currentRoot`
- a `confirmedRoots` mapping
- a `nullifiers` mapping
- a `leaves` mapping from leaf index to batch root
- a `validatedBatchRoots` mapping
- deposit records
- pending and confirmed private transaction batches
- pending and confirmed bridge transaction batches

Each proven batch appends exactly one leaf to the on-chain tree: the `batchPoseidonRoot`.

### 5.2 Batch Root as the State Compression Boundary

The batch root is the compression boundary between private commitments and public settlement state.

For private transaction batches, the batch root commits to 512 output commitments:

```text
64 private transaction slots
x 8 output commitments per slot
= 512 output commitments
```

Each private transaction slot contributes:

```text
1 output account commitment
7 output note commitments
```

For bridge transaction batches, the batch root also commits to 512 output commitments:

```text
256 withdrawal slots
+ 256 deposit slots
= 512 slots
```

Each bridge slot contributes one output account commitment.

The public contract appends only the batch root. A user or indexer can later prove that a specific account or note commitment belongs to a validated batch root using `verifyBatchLeaf`.

### 5.3 Confirmed Roots

The contract initializes `currentRoot` to the root of an all-zero tree and marks that root as confirmed. Future batches must reference a confirmed root in their batch preimage. This prevents a proof from being finalized against unknown state.

When Phase 2 succeeds, the contract appends the batch root, updates `currentRoot`, and records the new root in `confirmedRoots`.

There are no optimistic roots in the current contract path. Phase 1 does not advance `currentRoot`.

### 5.4 Nullifier Set

Doxa uses nullifiers to prevent double-spending. In the current contract, nullifiers are not stored in sorted Merkle trees. They are stored in a global mapping:

```solidity
mapping(uint256 => bool) public nullifiers;
```

For a private transaction batch, each real slot contributes:

- one account nullifier
- seven input note nullifiers

For a bridge transaction batch, each real withdrawal or deposit slot contributes:

- one account nullifier

The contract pre-checks all relevant nullifiers before mutating state. If any nullifier has already been used, the batch finalization reverts.

### 5.5 State Root Versus Batch Root

The current code uses names such as `act_root`, `root`, and `currentRoot` in different layers. For the paper, the clean conceptual distinction is:

- **Batch root:** the Poseidon root over the 512 output commitments inside one batch.
- **Global state root:** the root of the on-chain append-only tree whose leaves are batch roots.
- **Main pool configuration root:** the root that commits active subpool policy configuration.

The batch preimage includes all three objects in this order:

```text
batchPoseidonRoot
state root
mainPoolConfigRoot
per-slot unique public inputs
```

### Figure 2: Current Commitment State Model

```mermaid
flowchart TB
    P[Approved transaction proofs]
    PI[Per-slot public inputs]
    L[512 output commitments]
    BR[batchPoseidonRoot]
    CT[On-chain incremental tree]
    CR[confirmedRoots]
    N[global nullifier mapping]
    D[deposit records]

    P --> PI
    PI -->|output account commitments and note commitments| L
    L -->|SubtreeRootCircuit| BR
    BR -->|Phase 2 append| CT
    CT -->|new currentRoot| CR
    PI -->|spent account and note nullifiers| N
    PI -->|deposit note commitments in bridge batches| D
```

## 6. Deposits and Bridge Entry

### 6.1 Deposit Creation

A user enters Doxa by creating a deposit note commitment and calling:

```solidity
depositAndRegister(bytes32 noteCommitment, uint256 maxAmount)
```

The contract pulls the monitored token from the caller, measures the received amount by balance delta, stores the deposit record, and emits `DepositAvailable`.

The stored deposit contains:

- value
- recipient
- status

The initial status is `Pending`.

### 6.2 Delegated Deposits

The contract also exposes delegated deposit variants. `depositAndRegisterFor` pulls tokens from a payer and records the payer as the recipient. `transferDepositAndRegister` transfers an explicit amount before registering the deposit.

These are implementation variants of the same conceptual operation: creating a pending deposit note in escrow.

### 6.3 Deposit State Machine

Deposit status is:

```text
None -> Pending -> Validated
None -> Pending -> Withdrawn
```

A deposit starts at `None`. After deposit registration, it becomes `Pending`. If the recipient withdraws while it remains pending, it becomes `Withdrawn`. If a bridge deposit proof is finalized, it becomes `Validated`.

The important implementation detail is that `submitBridgeTxBatch` does not validate deposits. It checks that referenced deposit notes exist and are pending, then stores the pending batch commitment. The status changes to `Validated` only in `proveBridgeTxBatch` after proof verification succeeds.

### 6.4 Pending Deposit Withdrawal

The recipient can call:

```solidity
withdrawPendingDeposit(bytes32 noteCommitment)
```

This succeeds only if the deposit exists, is still pending, and the caller is the recorded recipient. The contract updates status to `Withdrawn` before transferring tokens back to the recipient.

This path is straightforward for deposits that have not been finalized. The more subtle issue is Phase 1 recovery for a submitted bridge batch that is never proven. The current contract checks pending deposits during Phase 1 but does not mark them validated until Phase 2. The intended timeout or recovery policy for such stuck batches needs explicit specification.

### 6.5 Bridge Deposit Batches

Deposit proofs are included in bridge transaction batches. A bridge batch has 512 proof slots split into:

- 256 withdrawal slots
- 256 deposit slots

The deposit section of the batch preimage includes:

- real or dummy flag
- input account nullifier
- output account commitment
- deposit note commitment
- destination address
- amount
- asset id

At Phase 1, real deposit slots must reference deposit notes whose contract status is `Pending`.

At Phase 2, after proof verification, real deposit slots have their account nullifiers inserted and their deposit notes marked `Validated`.

### 6.6 Withdrawal Path

The current proof path contains withdrawal proofs and bridge withdrawal batch slots. A withdrawal proof exposes asset ids, withdrawal amounts, and a withdrawal address in public inputs. The bridge batch preimage includes 256 withdrawal slots.

The current contract comments mark token release for real withdrawal slots as an implementation gap. This paper therefore treats shielded withdrawal release as roadmap work until the contract path is completed and audited.

### Figure 3: Deposit Lifecycle

```mermaid
stateDiagram-v2
    [*] --> None
    None --> Pending: depositAndRegister
    Pending --> Withdrawn: withdrawPendingDeposit
    Pending --> Validated: proveBridgeTxBatch
    Validated --> [*]: private state entered
    Withdrawn --> [*]: escrow returned
```

## 7. Private Transactions

### 7.1 Transaction Shape

A private transaction proves a transition from an input account state and up to seven input notes to an output account state and up to seven output notes.

Conceptually:

```text
AccountIn + input notes -> AccountOut + output notes
```

The proof checks authorization, note ownership, note nullifier derivation, account nullifier derivation, balance conservation, and policy membership. The proof exposes only the public outputs that the batch needs.

### 7.2 Public Input Layout

The current private transaction proof exposes 73 Goldilocks field elements:

```text
[0..4]   state root
[4..8]   mainpool_config_root
[8]      not_fake_tx
[9..13]  accin_nullifier
[13..17] accout_commitment
[17..45] input note nullifiers, 7 x 4 fields
[45..73] output note commitments, 7 x 4 fields
```

The first eight fields are common batch inputs. The remaining fields are per-slot unique inputs.

### 7.3 Output Commitments

Each private transaction slot contributes eight output commitments to the batch subtree:

```text
accout_commitment
output_note_commitment_0
output_note_commitment_1
...
output_note_commitment_6
```

With 64 slots, this creates exactly 512 leaves.

### 7.4 Real and Dummy Transactions

The `not_fake_tx` flag distinguishes real transactions from padding proofs. Real proofs have `not_fake_tx = 1`. Dummy proofs have `not_fake_tx = 0`.

Dummy proofs are needed because aggregation circuits expect a fixed batch size. They carry compatible roots and placeholder public inputs, allowing the batch to fill all slots without claiming additional real activity.

The batch root includes both real and dummy slot outputs. The nullifier mapping is updated only for real slots.

### 7.5 Source of Truth

The public inputs of verified transaction proofs are the source of truth for batch construction. The coordinator may arrange the proofs into an order, but it cannot substitute arbitrary nullifiers or commitments without changing the statement being proven. The aggregator and batch preimage bind the final statement to the proof outputs.

This is the main protection against a malicious coordinator rewriting private state.

### 7.6 Inter-Subpool Transfers

A single private transaction consumes one input account state. It does not consume two unrelated source accounts from two subpools in one proof.

Cross-subpool value movement happens through output notes. A source subpool approves or produces a transaction that consumes a sender account and creates notes addressed to recipients. Those recipients may belong to other subpools because an account address includes a `subpool_id` and `public_id`.

The target subpool then needs a note discovery or delivery path. This can be done through subpool databases, encrypted note delivery, viewing keys, or another data availability mechanism. The protocol must specify which model is intended.

## 8. Ordering and Batch Construction

### 8.1 Coordinator Responsibility

The coordinator is responsible for ordering and submitting batches. It receives approved proofs, checks that they are compatible, chooses slot order, pads the batch, computes the batch preimage, and submits the Phase 1 transaction.

The coordinator is not trusted for correctness. It can delay, censor, or reorder eligible proofs, but it cannot finalize an invalid transition without a valid final proof.

### 8.2 Private Transaction Batch Rules

For private transaction batches, the current `PrivateTxBatch` helper enforces:

- the batch has 64 slots
- all proofs share the same state root
- all proofs share the same main pool configuration root
- padding proofs share the same common roots
- the batch must be finalized before computing the PI commitment
- the batch root is computed over 512 output commitments

The finalized private transaction batch preimage has:

```text
Header:
  batchPoseidonRoot
  state root
  mainPoolConfigRoot

Per slot:
  notFakeTx
  accinNullifier
  accoutCommitment
  7 input note nullifiers
  7 output note commitments
```

### 8.3 Bridge Batch Rules

For bridge transaction batches, the current `BridgeTxBatch` helper enforces:

- the batch has 512 slots
- the first 256 slots are withdrawals
- the second 256 slots are deposits
- all proofs share the same state root
- all proofs share the same main pool configuration root
- each half is padded independently
- the batch root is computed over 512 output account commitments

The bridge batch preimage contains the same 96-byte header, then a withdrawal section, then a deposit section.

### 8.4 The PI Commitment

The PI commitment is:

```text
keccak256(batchPreimage)
```

The `BatchHelper` constructs the preimage from:

```text
batchPoseidonRoot
common public inputs
unique public inputs for every slot
```

Each Goldilocks field element is encoded into two 32-bit words before hashing. The Solidity contract receives the corresponding raw byte preimage and recomputes `keccak256(batchPreimage)`.

This commitment is the binding object between Phase 1, the aggregated proof, and Phase 2.

### 8.5 Ordering Policy

The current protocol defines how an order is committed, not how the order is chosen. This is a serious product and protocol decision.

Potential policies include:

- first-in-first-out per subpool
- round-robin across subpools
- institution-run coordinators
- signed inclusion receipts
- batch deadlines
- public inclusion queues
- service-level agreements

Until one is specified, the coordinator has ordering discretion. The protocol does not claim fair ordering or MEV resistance beyond validity and nullifier safety.

### Figure 4: Batch Construction

```mermaid
flowchart TB
    A[Approved proof artifacts]
    C[Coordinator]
    R[Compatibility checks]
    O[Slot ordering]
    P[Padding proofs]
    L[512 output commitments]
    B[batchPoseidonRoot]
    K[keccak256 batchPreimage]

    A --> C
    C --> R
    R --> O
    O --> P
    P --> L
    L --> B
    B --> K
```

## 9. Proof Pipeline

### 9.1 Proof Layers

The proof pipeline has four layers.

1. Per-transaction proofs prove local transaction correctness.
2. A generic aggregator recursively combines all per-slot proofs.
3. A subtree root proof proves the 512-leaf batch root from output commitments.
4. A super circuit verifies the aggregated transaction proof and subtree proof, cross-checks their public inputs, computes the PI commitment, and outputs the final public input for the Groth16 wrapper.

The final proof given to the contract is a Groth16 proof whose public input is derived from `keccak256(batchPreimage)`.

### 9.2 Private Transaction Aggregator

The current private transaction aggregator is:

```text
64 PrivTx proofs
  -> GenericAggregator, arity 8, depth 2

512 output commitments
  -> SubtreeRootCircuit

Generic aggregate + subtree proof
  -> PrivTxSuperCircuit

PrivTxSuperCircuit proof
  -> BN254/Groth16 wrapper
```

The private transaction super circuit outputs the `super_pi_commitment`, which is the Keccak commitment to the batch preimage.

### 9.3 Bridge Transaction Aggregator

The bridge transaction aggregator pairs withdrawal and deposit proofs:

```text
256 withdraw proofs + 256 deposit proofs
  -> PairLeaf circuits
  -> GenericAggregator, arity 4, depth 4

512 output account commitments
  -> SubtreeRootCircuit

Pair aggregate + subtree proof
  -> BridgeTxSuperCircuit

BridgeTxSuperCircuit proof
  -> BN254/Groth16 wrapper
```

The first half of the bridge batch is withdrawals. The second half is deposits. The batch root order follows that slot order.

### 9.4 Subtree Root Circuit

The `SubtreeRootCircuit` proves:

```text
root = PoseidonMerkle(leaves[0..N])
```

For current batches, `N = 512`. Its public inputs are:

```text
root[4]
leaf_0[4]
leaf_1[4]
...
leaf_511[4]
```

The inner nodes use Poseidon over left and right child values with fixed order.

### 9.5 Groth16 Wrapper

The final Plonky2 proof is wrapped into a BN254/Groth16 proof for efficient verification by the current EVM contract. The contract interface receives proof data and derives the verifier public inputs from the Keccak commitment.

The contract helper:

```solidity
keccakToPublicInputs(bytes32 hash)
```

converts the 32-byte Keccak digest into eight 32-bit public inputs for the verifier.

### Figure 5: Proof Pipeline

```mermaid
flowchart LR
    TX[Per-slot transaction proofs]
    GA[Recursive aggregator]
    OUT[Ordered output commitments]
    SR[SubtreeRootCircuit]
    SC[Super circuit]
    G[Groth16 wrapper]
    V[Settlement verifier]

    TX --> GA
    TX --> OUT
    OUT --> SR
    GA --> SC
    SR --> SC
    SC -->|super_pi_commitment| G
    G --> V
```

## 10. On-Chain Settlement Protocol

### 10.1 Phase 1: Submit

Phase 1 registers a batch commitment. It is operator-only.

Private transaction batches use:

```solidity
submitTransactionBatch(bytes batchPreimage)
```

Bridge transaction batches use:

```solidity
submitBridgeTxBatch(bytes batchPreimage)
```

The contract reads the referenced state root and main pool configuration root from the preimage. It checks:

- the referenced state root is confirmed
- the referenced main pool configuration root equals `poolConfigRoot`
- the batch has not already been submitted or confirmed

For bridge batches, it also checks that real deposit slots reference existing pending deposits.

If checks pass, the contract stores:

```text
pendingBatch[keccak256(batchPreimage)] = true
```

Phase 1 does not:

- verify the final proof
- append a batch root
- change `currentRoot`
- insert nullifiers
- mark deposits as validated

### 10.2 Proving Interval

After Phase 1, the proving pipeline produces the final proof for the exact submitted preimage. The preimage is not a suggestion. It is the statement binding object.

If the coordinator or prover fails during this interval, the batch remains pending. The final protocol needs a clear recovery rule for this case. The current contract does not implement a generic timeout for pending batches.

### 10.3 Phase 2: Prove

Phase 2 finalizes a submitted batch. It is permissionless in the current contract path.

Private transaction batches use:

```solidity
proveTransactionBatch(bytes batchPreimage, Proof proof)
```

Bridge transaction batches use:

```solidity
proveBridgeTxBatch(bytes batchPreimage, Proof proof)
```

The contract recomputes `keccak256(batchPreimage)`, checks that the batch is pending, derives verifier public inputs from the commitment, and calls the Groth16 verifier.

If verification fails, the call reverts and no state is mutated.

### 10.4 Private Batch Finalization Effects

When `proveTransactionBatch` succeeds, the contract:

1. Deletes the pending batch marker.
2. Marks the batch as confirmed.
3. Inserts account nullifiers for real slots.
4. Inserts note nullifiers for real slots.
5. Appends `batchPoseidonRoot` to the on-chain tree.
6. Records the new root as confirmed.
7. Emits `TransactionBatchProven`.

### 10.5 Bridge Batch Finalization Effects

When `proveBridgeTxBatch` succeeds, the contract:

1. Deletes the pending batch marker.
2. Marks the batch as confirmed.
3. Inserts account nullifiers for real withdrawal slots.
4. Inserts account nullifiers for real deposit slots.
5. Marks real deposit notes as `Validated`.
6. Appends `batchPoseidonRoot` to the on-chain tree.
7. Records the new root as confirmed.
8. Emits `BridgeTxBatchProven`.

Withdrawal token release remains an implementation gap in the current contract path.

### Figure 6: Two-Phase Settlement

```mermaid
sequenceDiagram
    participant O as Coordinator / Operator
    participant P as Prover
    participant C as Settlement Contract

    O->>C: submitTransactionBatch(batchPreimage)
    C-->>C: check confirmed root and pool config
    C-->>C: store pending keccak256(batchPreimage)
    O->>P: prove exact batchPreimage
    P-->>O: Groth16 proof
    O->>C: proveTransactionBatch(batchPreimage, proof)
    C-->>C: verify proof against keccak public inputs
    C-->>C: insert nullifiers
    C-->>C: append batchPoseidonRoot
    C-->>O: emit proven batch and new root
```

## 11. Subpools and Institutional Policy

### 11.1 Subpool as Policy Domain

A subpool is the unit of institutional policy. It represents a domain in which accounts can be created, transactions can be approved, notes can be delivered, and records can be audited according to an institution's rules.

The protocol does not need to know the reason a subpool approved a transaction. It only needs to know that the relevant proof binds to the active main pool configuration root and that the final batch proof is valid.

### 11.2 Policy Without Protocol-Level Compliance

Doxa is not the compliance provider. It does not perform KYC, KYB, sanctions screening, transaction monitoring, custody, brokerage, exchange, or payment transmission by itself.

Institutions can use subpool infrastructure to perform those duties. The settlement protocol provides cryptographic enforcement and public finality, not regulated-service outsourcing.

### 11.3 Auditability

Auditability means an authorized party can reconstruct and verify relevant activity without making all activity public.

There are several possible audit models:

- institution-local logs in the subpool backend
- viewing keys or encrypted note disclosure
- exported audit bundles that bind private records to on-chain commitments
- auditor-specific disclosure flows

The current chain state is enough to verify global settlement integrity, but it is not enough by itself to produce a complete institution-level audit trail. The final protocol needs a specific audit model.

### 11.4 Subpool Data Visibility

The subpool may see different data depending on deployment:

- onboarding records
- account registration requests
- transaction approval metadata
- proof artifacts
- note delivery data
- viewing-key outputs
- internal monitoring decisions

The coordinator does not need all of this data. The distinction is explicit: subpools enforce policy; coordinators order approved settlement artifacts.

### 11.5 Cross-Subpool Delivery

When a source subpool creates output notes for a target subpool, the target subpool needs to learn that notes exist. The protocol has to define how this happens.

Possible models include:

- source subpool forwards encrypted note payloads
- user delivers note payloads to the recipient
- shared encrypted data availability
- target subpool scans encrypted note metadata
- viewing keys allow authorized discovery

This is not only UX. It affects privacy, data availability, auditability, and institutional responsibility.

## 12. Recovery, Liveness, and Data Availability

### 12.1 State Replay

The current state service can rebuild confirmed state by replaying contract events and submission calldata.

The replay process is:

1. Fetch submitted batch events and map `piCommitment` to submission transaction hash.
2. Fetch proven batch events and sort them by `leafIndex`.
3. For each proven batch, fetch the original submission calldata.
4. Decode the batch preimage.
5. Extract `batchPoseidonRoot` from offset zero.
6. Extract nullifiers from real slots.
7. Insert the batch root into the local tree.
8. Insert nullifiers into the local nullifier set.
9. Record the proven root as confirmed.

This makes confirmed state recoverable from public chain data.

### 12.2 Coordinator Failure

If the coordinator fails before Phase 1, approved proofs may need to be resubmitted to another coordinator or rebatched. This is an availability issue.

If the coordinator fails after Phase 1 but before Phase 2, the batch remains pending. Since Phase 2 is permissionless, another party can submit the proof if it has the batch preimage and proof. If no one can produce the proof, a recovery rule is needed.

### 12.3 Prover Failure

If proving fails, the contract remains unchanged because Phase 1 did not update the tree or nullifiers. However, pending batch records can accumulate. The final design needs to specify whether pending batches expire, can be cancelled, or must be overwritten by a governance or operator path.

### 12.4 Deposit Recovery

Pending deposits can be withdrawn directly. Once a bridge deposit is proven and marked `Validated`, it has entered private state and cannot be recovered through the pending-deposit withdrawal path.

The unresolved edge case is a pending deposit referenced by a submitted bridge batch that never proves. Since Phase 1 does not mark it validated, the contract-level pending withdrawal path remains conceptually available. The final protocol needs to define whether such a withdrawal is allowed after submission, whether it invalidates the pending batch, and whether a timeout is required.

### 12.5 Data Availability

The contract stores batch roots and submission calldata. It does not store plaintext notes or private witnesses. Users need a way to discover and decrypt notes addressed to them and a way to obtain membership paths for commitments.

The data availability model must specify:

- who stores encrypted note payloads
- how recipients discover notes
- how subpools synchronize notes
- how users recover after local device loss
- what data auditors can request
- what data is public versus subpool-local

Without this model, settlement correctness can still hold, but user recovery and institutional auditability remain underspecified.

## 13. Security Model

### 13.1 Cryptographic Soundness

Assuming the proving systems and hash functions are sound, the settlement contract accepts a batch only if the final proof verifies against the public inputs derived from `keccak256(batchPreimage)`.

This means the contract does not trust the coordinator's claim that a batch is valid. It trusts the verifier.

### 13.2 Batch Binding

The batch preimage binds:

- batch root
- referenced state root
- main pool configuration root
- real or dummy flags
- nullifiers
- output commitments
- type-specific public values

The final proof binds to the Keccak digest of that preimage. Any change in slot order or field value changes the digest.

### 13.3 Double-Spend Resistance

Double-spend resistance is enforced through the global nullifier mapping. The contract pre-checks nullifiers before mutating state and reverts if any are already used.

For private batches, both account and note nullifiers are inserted. For bridge batches, account nullifiers are inserted.

### 13.4 Deposit Safety

The contract prevents duplicate deposit note commitments and records deposit lifecycle state. A pending deposit can be withdrawn only by its recorded recipient. A bridge deposit batch can reference only pending deposits at Phase 1. A deposit becomes validated only after proof verification.

Deposit safety still depends on resolving Phase 1 liveness semantics. If a batch is submitted and never proven, the protocol needs an explicit recovery rule.

### 13.5 Coordinator Trust

The coordinator is trusted for availability and ordering, not validity. It can exclude or delay transactions. It can choose an unfavorable ordering. It cannot finalize an invalid transition without a proof.

This is a protocol boundary. If Doxa wants stronger inclusion or fairness properties, they must be added as mechanisms, not implied.

### 13.6 Subpool Trust

Users trust their subpool according to the deployment model. A subpool may approve users, hold policy logs, deliver notes, or participate in proving. If a subpool sees private witnesses, it has more privacy power than if users prove locally.

The subpool trust model must be explicit in product documentation.

### 13.7 Contract Trust

The settlement contract must correctly:

- hold escrowed tokens
- enforce deposit state transitions
- verify proof public inputs
- check confirmed roots
- check pool configuration root
- reject reused nullifiers
- append batch roots correctly
- expose reliable events for replay

The contract requires an independent audit before any production deployment.

### 13.8 Artifact Integrity

The proving system depends on circuit artifacts and verifier keys. A production deployment needs reproducible artifact generation, checksums, versioning, verifier-address governance, and a clear upgrade path.

Without artifact discipline, participants may not know which statement is actually being proven.

## 14. Failure Modes

### 14.1 Invalid Transaction Proof

If a submitted proof is invalid, it is rejected before batching or fails in the aggregation pipeline. It cannot reach successful Phase 2 finalization.

### 14.2 Mismatched Roots

Proofs in a batch must share the same state root and main pool configuration root. The batch helper rejects mismatched roots. The contract also checks the referenced state root and pool configuration root during Phase 1.

### 14.3 Duplicate Nullifier

If any real slot contains a nullifier that is already used, Phase 2 reverts. Since the contract pre-checks nullifiers before mutation, the batch does not partially apply.

### 14.4 Pending Batch Never Proven

The batch remains pending. No tree root advances and no nullifiers are inserted. The recovery path is an open design item.

### 14.5 Prover Produces Proof for Different Preimage

The proof will not verify because the contract derives verifier public inputs from `keccak256(batchPreimage)` passed to Phase 2.

### 14.6 State Indexer Falls Behind

The indexer can replay proven batches from events and submission calldata. Until it catches up, clients may see stale roots or fail to construct valid proofs.

### 14.7 Subpool Note Delivery Failure

The target user may not discover notes addressed to them. Settlement integrity remains intact, but usability and auditability suffer. This is a data availability problem, not a proof soundness problem.

## 15. Implementation Status

### 15.1 Codebase Naming

The codebase uses the internal name `Tessera`. The paper uses `Doxa`. Public-facing naming needs to be aligned across docs, diagrams, APIs, and generated artifacts before release.

### 15.2 Implemented Contract Surface

The current Solidity contract implements:

- ERC-20 deposit escrow
- pending deposit withdrawal
- private transaction batch submission
- private transaction batch proof finalization
- bridge transaction batch submission
- bridge transaction batch proof finalization
- global nullifier mapping
- one incremental Poseidon tree of batch roots
- confirmed root tracking
- validated batch root tracking
- batch leaf membership verification
- operator controls
- pause control
- pool configuration root updates

### 15.3 Implemented Constants

The current branch uses:

| Constant | Value | Meaning |
| --- | ---: | --- |
| `NOTE_BATCH` | 7 | Number of note slots per private transaction proof. |
| `PRIV_TX_BATCH_SIZE` | 64 | Private transaction proof slots per private batch. |
| `BRIDGE_TX_BATCH_SIZE` | 512 | Total bridge proof slots. |
| `BRIDGE_TX_HALF_SIZE` | 256 | Withdrawal slots and deposit slots per bridge half. |
| `SUBTREE_BATCHSIZE` | 512 | Output commitments per batch root. |
| `BATCH_SUBTREE_DEPTH` | 9 | Depth of the 512-leaf batch subtree. |
| `ACC_AST_DEPTH` | 10 | Per-account asset state tree depth. |
| `MAIN_POOL_CONFIG_DEPTH` | 20 | Main pool configuration tree depth. |
| `SUBPOOL_CONFIG_DEPTH` | 2 | Subpool configuration tree depth. |

### 15.4 Implemented Proof Components

The current server includes:

- private transaction batch helper
- bridge transaction batch helper
- generic recursive aggregator
- private transaction aggregator
- bridge transaction aggregator
- subtree root circuit
- BN254/Groth16 wrapper service
- state service for replaying confirmed batches

### 15.5 Known Gaps and Alignment Work

The following items remain open or incomplete:

- old sequencer terminology remains in some docs and service names
- some stale docs describe `NOTE_BATCH = 8`, while current code uses `NOTE_BATCH = 7`
- some stale docs describe four on-chain trees, while the current contract uses a batch-root tree and nullifier mapping
- withdrawal token release is not complete in the current contract path
- Phase 1 timeout, cancellation, or recovery semantics are not specified
- subpool policy key model needs implementation and documentation alignment
- institutional audit model needs a concrete design
- cross-subpool note delivery needs a concrete design

## 16. Open Design Questions

These are the founder-level questions to answer before finalizing the whitepaper.

1. **Coordinator role.** Should the batching actor be called coordinator, operator, batcher, or something else?
2. **Ordering policy.** Is ordering first-in-first-out, per-subpool, round-robin, operator-defined, or intentionally unspecified?
3. **Phase 1 recovery.** What happens if a batch is submitted in Phase 1 and never proven?
4. **Pending deposit recovery.** Can a user withdraw a pending deposit that has been referenced in an unproven bridge batch?
5. **Withdrawal release.** What is the exact token release path for shielded withdrawals, and when will it be implemented?
6. **Subpool visibility.** Does the subpool see private witnesses, decrypted transaction contents, or only proof artifacts and policy metadata?
7. **Coordinator visibility.** Does the coordinator see only public proof inputs and batching metadata, or anything else?
8. **Institutional audit model.** Are institutions expected to maintain their own logs, use viewing keys, or receive Doxa-generated audit artifacts?
9. **Cross-subpool note delivery.** How does the target subpool discover notes created by another subpool?
10. **Policy keys.** Is the shipped subpool config one approval key, or approval, rejection, and consume keys?
11. **Data availability.** Which data is public, which is encrypted, and which is subpool-local?
12. **Upgrade policy.** How are verifier keys, pool config roots, and contract implementations upgraded?

## 17. Roadmap

The near-term roadmap focuses on closing design gaps before polishing claims.

1. Finalize coordinator terminology and ordering policy.
2. Specify Phase 1 recovery, timeout, or cancellation semantics.
3. Complete withdrawal token release.
4. Align all docs and code comments with the current no-sequencer architecture.
5. Finalize subpool policy key structure.
6. Define institutional audit model.
7. Define encrypted note delivery and data availability.
8. Produce reproducible proving artifacts and verifier checksums.
9. Benchmark prover time, proof size, and on-chain verification cost.
10. Audit the settlement contract and proof-binding logic.
11. Publish a stable client and subpool integration API.

## 18. References

The publication draft needs formal citations for the cryptographic and protocol dependencies. The minimum reference set is:

- Groth16
- Plonky2
- Poseidon hash
- BN254 pairing precompile or target-chain verifier surface
- Zcash note and nullifier model
- Aztec note and nullifier design
- Keccak and EVM ABI encoding references
- Any proving wrapper or gnark tooling used in production

## 19. Appendix A: Public Input Layouts

### A.1 Private Transaction Proof

| Range | Field | Meaning |
| --- | --- | --- |
| `[0..4]` | state root | Root referenced by the transaction proof. |
| `[4..8]` | main pool config root | Root committing active subpool configuration. |
| `[8]` | `not_fake_tx` | `1` for real transaction, `0` for dummy. |
| `[9..13]` | account input nullifier | Consumes input account state. |
| `[13..17]` | account output commitment | Creates output account state. |
| `[17..45]` | input note nullifiers | Seven note nullifiers, four fields each. |
| `[45..73]` | output note commitments | Seven note commitments, four fields each. |

### A.2 Deposit Proof

| Range | Field | Meaning |
| --- | --- | --- |
| `[0..4]` | state root | Referenced root. |
| `[4..8]` | main pool config root | Current policy root. |
| `[8]` | `not_fake_tx` | Real or dummy flag. |
| `[9..13]` | account input nullifier | Consumed account state. |
| `[13..17]` | account output commitment | New account state. |
| `[17..21]` | deposit note commitment | Pending deposit note. |
| `[21..26]` | destination address | Public address limbs. |
| `[26..34]` | amount | U256 amount limbs. |
| `[34]` | asset id | Deposited asset id. |

### A.3 Withdrawal Proof

| Range | Field | Meaning |
| --- | --- | --- |
| `[0..4]` | state root | Referenced root. |
| `[4..8]` | main pool config root | Current policy root. |
| `[8]` | `not_fake_tx` | Real or dummy flag. |
| `[9..13]` | account input nullifier | Consumed account state. |
| `[13..17]` | account output commitment | New account state. |
| `[17..24]` | asset ids | Seven asset ids. |
| `[24..80]` | withdrawal amounts | Seven U256 amounts. |
| `[80..85]` | withdrawal address | Public address limbs. |

## 20. Appendix B: Contract Interface Summary

| Function | Caller | Purpose |
| --- | --- | --- |
| `depositAndRegister(bytes32,uint256)` | User | Deposit monitored token and create pending deposit note. |
| `depositAndRegisterFor(bytes32,address,uint256)` | Caller with allowance | Delegated deposit registration. |
| `transferDepositAndRegister(bytes32,uint256)` | User | Transfer explicit amount and register pending deposit. |
| `withdrawPendingDeposit(bytes32)` | Deposit recipient | Withdraw a pending deposit. |
| `submitTransactionBatch(bytes)` | Operator | Phase 1 for private transaction batch. |
| `proveTransactionBatch(bytes,Proof)` | Permissionless | Phase 2 for private transaction batch. |
| `submitBridgeTxBatch(bytes)` | Operator | Phase 1 for bridge transaction batch. |
| `proveBridgeTxBatch(bytes,Proof)` | Permissionless | Phase 2 for bridge transaction batch. |
| `verifyBatchLeaf(...)` | View | Verify a commitment belongs to a validated batch root. |
| `setPoolConfigRoot(uint256)` | Operator | Update accepted subpool configuration root. |
| `setOperator(address)` | Operator | Rotate operator address. |
| `setPaused(bool)` | Operator | Pause or unpause mutating entry points. |

## 21. Appendix C: Core Invariants

The protocol depends on the following invariants.

1. Every submitted batch references a confirmed state root.
2. Every submitted batch references the current pool configuration root.
3. Every finalized batch proof verifies against `keccak256(batchPreimage)`.
4. Every finalized batch appends exactly one `batchPoseidonRoot`.
5. Every real private transaction slot inserts one account nullifier and seven note nullifiers.
6. Every real bridge slot inserts one account nullifier.
7. A nullifier can be inserted only once.
8. A pending deposit can be validated only through a successful bridge proof.
9. A pending deposit can be withdrawn only by its recorded recipient.
10. Confirmed state can be replayed from proven batch events and submission calldata.
11. The batch root commits all output commitments in finalized slot order.
12. Dummy slots fill fixed-size batches but do not insert nullifiers.

## 22. Appendix D: Glossary

**Account commitment.** A Poseidon commitment to private account state.

**Account nullifier.** A spend marker for an account state.

**Batch preimage.** The exact byte sequence committed by `keccak256` and proven by the final proof.

**Batch root.** The Poseidon root over the 512 output commitments in a finalized batch.

**Bridge batch.** A batch containing withdrawal and deposit proofs.

**Coordinator.** The service or role that orders approved proof artifacts into batches and submits settlement transactions.

**Deposit note.** A note commitment representing assets entering private state from public escrow.

**Main pool configuration root.** The root committing active subpool configuration.

**Note commitment.** A commitment to private transferable value.

**Note nullifier.** A spend marker for a note.

**Subpool.** An institutional policy domain.

**Validated batch root.** A batch root that has been proven and appended to on-chain state.

## 23. Important Notice

This litepaper is provided for technical and informational purposes only. It is not legal, regulatory, tax, accounting, investment, or financial advice. It is not an offer to sell or a solicitation to buy any token, security, financial instrument, or regulated product.

Doxa is protocol infrastructure. It does not itself perform KYC, KYB, sanctions screening, transaction monitoring, custody, brokerage, exchange, payment transmission, or other regulated financial services. Institutions, subpool operators, and integrators are responsible for determining whether their use of the protocol is lawful in each relevant jurisdiction, obtaining any required licenses or approvals, and implementing their own compliance controls.

Features described as planned, intended, future, roadmap, under development, or open design questions may be modified, delayed, or not released. Performance figures, implementation-status statements, and security properties are preliminary unless independently audited or accompanied by reproducible benchmarks.
