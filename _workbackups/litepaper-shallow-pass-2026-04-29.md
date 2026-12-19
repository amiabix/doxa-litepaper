# Doxa: A Validity-Proved Shielded Settlement Protocol

DoxaLabs Protocol Team  
admin@doxalabs.xyz  
April 2026

## Abstract

Doxa is a zero-knowledge settlement protocol for private stablecoin transfers on public blockchains. It lets users and institutions move value through shielded state while keeping the public settlement layer as the final source of truth. Users deposit assets into an on-chain escrow contract, transact privately through note and account commitments, and finalize batches with succinct validity proofs.

The current design does not rely on a sequencer as a protocol role. Ordering is handled by a coordinator or operator that receives already-approved transaction proofs, arranges them into fixed-size batches, and submits those batches to the settlement contract. The proving pipeline then proves that the exact ordered batch is valid. The contract accepts the batch only after verifying the final Groth16 proof.

Doxa separates policy from settlement. Subpools let institutions enforce their own approval, onboarding, monitoring, and audit workflows before a transaction enters a batch. The public chain sees escrow operations, batch commitments, proof verification, spent nullifiers, and committed batch roots. It does not see private balances, counterparties, note contents, or the institution's internal compliance records.

## Table of Contents

1. Motivation
2. System Overview
3. State and Settlement Model
4. Transaction Lifecycle
5. Ordering and Batching
6. Proof Architecture
7. On-Chain Protocol
8. Core Data Structures
9. Security and Trust Model
10. Implementation Status
11. Open Design Questions
12. Roadmap
13. References
14. Appendix A: Current Contract API
15. Appendix B: Current Batch Constants
16. Important Notice

## 1. Motivation

### 1.1 Public Stablecoin Settlement Exposes Institutional Activity

Stablecoins have become a practical settlement asset for programmable finance, treasury movement, and cross-platform liquidity. Their main weakness is not settlement speed. It is visibility. Every transfer on a public blockchain exposes timing, amount, asset, and address-level relationships to anyone with a block explorer or indexing pipeline.

For retail usage this is uncomfortable. For institutions it is often unacceptable. Counterparties, competitors, market makers, and adversarial analysts can correlate inflows and outflows, identify operational windows, infer trading activity, and reconstruct commercial relationships. Pseudonymous addresses do not solve this problem at institutional scale because address clusters, deposit timing, and repeated transaction patterns become easy to link.

Traditional mixers solve a different problem. They hide activity inside a shared anonymity set, but they do not preserve an institution's policy boundary. A regulated institution cannot outsource KYC, KYB, sanctions screening, transaction monitoring, customer offboarding, or audit responsibilities to an uncontrolled pool. Private chains avoid public leakage, but they give up composability with public stablecoin liquidity and introduce vendor or network dependency.

Doxa is designed for the middle ground: private settlement over public blockchain escrow, with institutional policy enforced before private state transitions are admitted.

### 1.2 Privacy Needs Verifiable State Transitions

Private settlement cannot rely on hidden databases alone. If balances and counterparties are hidden, the public settlement layer still needs a way to verify that no one created money, spent the same state twice, bypassed policy checks, or finalized an invalid transition. This is the role of zero-knowledge validity proofs.

Each private transaction proves correctness without revealing the private witness. It proves that the consumed account and notes were valid, that the account transition preserved balances subject to deposits, withdrawals, and note transfers, that required authorization was present, and that newly created commitments were derived correctly.

Individual proofs are not enough. Verifying every private transaction on-chain would be too expensive. Doxa therefore aggregates many transaction proofs into a single proof that the settlement contract can verify once per batch.

### 1.3 Verification Must Be Cheap Enough to Batch

The current implementation uses Plonky2 for native transaction and aggregation proofs, then wraps the final statement into a BN254/Groth16 proof suitable for efficient verification by EVM-style public blockchains. This keeps the on-chain verification surface compact while allowing the off-chain prover to compose many transaction proofs.

The important design point is not a specific proving backend. The protocol shape is backend-agnostic: client and subpool systems produce transaction proofs, a coordinator orders proofs into batches, the prover aggregates them, and the settlement contract verifies one succinct proof for the committed batch.

### 1.4 Ordering Should Be Explicit, Recoverable, and Policy-Aware

The updated design removes the sequencer as an independent protocol role. Doxa still needs ordering, but ordering is now a coordinator or operator function. The coordinator does not author private transaction contents. It arranges approved transaction proofs into batch slots, submits the batch commitment in Phase 1, and makes the exact same batch available to the proving pipeline.

This distinction matters. A sequencer suggests a mempool-owning actor that receives raw user intent and controls transaction inclusion. The Doxa coordinator is narrower: it is a batching and settlement coordinator. Institutions can run or delegate subpool services that perform policy checks before a transaction reaches the coordinator.

Confirmed state must remain reconstructible from the public settlement contract. If coordinator state is lost, a new coordinator or indexer can rebuild confirmed state from proven batch data, emitted events, batch roots, and nullifier updates. Coordinator failure is a liveness problem, not a safety problem.

## 2. System Overview

### 2.1 Components

Doxa has six primary components.

1. **User or client wallet.** The user holds account secrets, note secrets, and authorization keys. The client creates deposits, constructs private transactions, and generates or requests the transaction proofs needed for settlement.
2. **Institution or subpool service.** A subpool is a policy domain. It can maintain onboarding records, approval keys, customer records, local audit logs, and transaction monitoring rules. The subpool approves or rejects transactions before they are eligible for batching.
3. **Coordinator or operator.** The coordinator receives approved proofs or proof artifacts, checks batch compatibility, fixes a slot order, pads the batch, computes the batch preimage, and submits Phase 1 and Phase 2 calls to the settlement contract.
4. **Prover and aggregation pipeline.** The prover verifies or generates per-transaction proofs, builds the batch-root proof, aggregates all slot proofs, converts the final statement into the chain-verifiable proof format, and returns the final proof for Phase 2.
5. **Settlement contract.** The contract escrows tokens, records pending deposits, records submitted batch commitments, verifies final proofs, marks nullifiers as spent, validates deposits, appends batch roots to the on-chain tree, and stores confirmed roots.
6. **State indexer.** Clients, institutions, and coordinators use an off-chain state mirror to track confirmed roots, batch roots, nullifiers, deposit status, and commitment positions. The indexer is a convenience layer. The contract remains the authoritative settlement surface.

### 2.2 End-to-End Flow

The protocol flow has two settlement phases.

1. A user deposits tokens by calling `depositAndRegister(noteCommitment, maxAmount)` on the settlement contract.
2. The contract transfers tokens into escrow and records the note commitment as `Pending`.
3. The user or subpool creates a transaction proof. For institutional subpools, policy checks happen before the transaction is released for batching.
4. The coordinator collects approved proofs that share the same confirmed state root and main pool configuration root.
5. The coordinator arranges proofs into fixed slots, pads empty slots with dummy proofs, computes the batch Poseidon root, and builds the `batchPreimage`.
6. In Phase 1, the coordinator calls `submitTransactionBatch(batchPreimage)` for private transaction batches or `submitBridgeTxBatch(batchPreimage)` for bridge deposit and withdrawal batches.
7. Phase 1 stores `keccak256(batchPreimage)` as a pending batch commitment. It does not finalize the state transition.
8. The prover generates the final proof for the exact ordered batch preimage.
9. In Phase 2, anyone can call `proveTransactionBatch(batchPreimage, proof)` or `proveBridgeTxBatch(batchPreimage, proof)`.
10. The contract verifies the Groth16 proof, checks nullifier freshness, applies the finalized effects, appends the batch root to the on-chain tree, and records the new confirmed root.

### Figure 1: System Architecture

```mermaid
flowchart LR
    U[User / Client]
    SP[Institution / Subpool Service]
    O[Coordinator / Operator]
    P[Prover / Aggregation Pipeline]
    C[Settlement Contract]
    I[State Indexer]

    U -->|depositAndRegister / withdrawPendingDeposit| C
    U -->|private tx witness or proof request| SP
    SP -->|policy approval + tx proof artifact| O

    O -->|select order, pad slots, build batchPreimage| O
    O -->|Phase 1: submitTransactionBatch or submitBridgeTxBatch| C
    O -->|exact ordered batchPreimage| P
    P -->|Groth16 proof for piCommitment| O
    O -->|Phase 2: proveTransactionBatch or proveBridgeTxBatch| C

    C -->|events, roots, nullifiers, deposit status| I
    I -->|confirmed state mirror| U
    I -->|confirmed state mirror| SP
    I -->|confirmed state mirror| O
```

Figure 1 highlights the separation between policy, ordering, proving, and final settlement. The subpool service decides whether a transaction is acceptable inside its policy domain. The coordinator decides batch order and commits the ordered preimage. The prover proves that ordered preimage. The settlement contract finalizes only after proof verification.

## 3. State and Settlement Model

### 3.1 Current On-Chain State Model

Doxa's current on-chain state model does not maintain four independent Merkle trees for note commitments, note nullifiers, account commitments, and account nullifiers. The settlement contract instead commits finalized batches into one append-only tree and enforces double-spend protection through a global nullifier set.

The current settlement contract maintains:

1. An append-only on-chain Merkle tree of finalized batch roots.
2. A set of confirmed tree roots that future batches may reference.
3. A global nullifier mapping used to prevent account and note double-spends.
4. A set of validated batch roots used for membership checks.
5. Pending and confirmed batch commitments keyed by `keccak256(batchPreimage)`.
6. Deposit records keyed by deposit note commitment.

Each finalized batch contributes one `batchPoseidonRoot` leaf to the on-chain tree. The batch root is computed off-chain and in-circuit from the ordered output commitments for that batch. The contract appends that batch root after the proof succeeds.

### 3.2 Commitments

Doxa uses commitments to represent private state without revealing it publicly.

An account commitment represents a user's account state. In the current client library it commits to:

```text
private_identifier
subpool_id
account_state_tree_root
nonce
spend authorization key
consume authorization mode and key
```

A standard private note commitment represents transferable private value. It commits to:

```text
identifier
amount
asset_id
recipient account address
sender account address
memo-dependent private data outside the public settlement view
```

A deposit note commitment represents an externally funded deposit intent. It binds the deposit to a recipient account address, amount, asset, and identifier.

### 3.3 Nullifiers

Nullifiers are spend markers. They reveal that some private state has been consumed without revealing which private state it was.

The current contract uses a global mapping:

```solidity
mapping(uint256 => bool) public nullifiers;
```

Private transaction batches insert account nullifiers and note nullifiers. Bridge transaction batches insert account nullifiers for real withdrawal and deposit slots. The contract checks nullifier freshness before mutating state, then marks nullifiers as used after proof verification.

This is different from a sorted nullifier tree design. In the current implementation, the contract enforces nullifier uniqueness through mapping membership checks rather than sorted insertion proofs.

### 3.4 Batch Roots

The batch root is the bridge between private computation and public settlement. It is a Poseidon Merkle root over the output commitments produced by the batch.

For a private transaction batch:

1. The batch has 64 transaction proof slots.
2. Each real or dummy slot contributes 8 output commitments: one output account commitment and seven output note commitments.
3. The total batch has 512 leaves.
4. The prover computes a `batchPoseidonRoot` over those 512 leaves.
5. The contract appends that root as one leaf in the global on-chain tree after Phase 2 succeeds.

For a bridge transaction batch:

1. The batch has 512 proof slots split into 256 withdrawal slots and 256 deposit slots.
2. Each slot contributes one output account commitment.
3. The total batch has 512 leaves.
4. Withdrawals occupy the first half of the ordered batch and deposits occupy the second half.
5. The contract appends the resulting batch root after proof verification.

### 3.5 Confirmed Roots

The contract tracks confirmed roots of the global on-chain tree. A new batch must reference a confirmed root in its preimage. This prevents proving against arbitrary or unknown state.

Phase 1 checks that the referenced root is confirmed, then stores the pending batch commitment. Phase 2 appends the new batch root and records the resulting tree root as confirmed.

### Figure 2: Commitment State Model

```mermaid
flowchart TB
    TX[Approved transaction proofs]
    LEAVES[Ordered output commitments]
    BR[batchPoseidonRoot]
    TREE[On-chain append-only tree]
    ROOTS[confirmedRoots]
    NF[global nullifiers mapping]

    TX -->|public outputs: AC, NC, nullifiers| LEAVES
    LEAVES -->|Poseidon subtree proof| BR
    BR -->|Phase 2 append| TREE
    TREE -->|new root| ROOTS
    TX -->|spent account and note nullifiers| NF
```

## 4. Transaction Lifecycle

### 4.1 Deposits

A deposit starts outside the shielded state and enters through the settlement contract.

1. The user constructs a deposit note commitment for the intended recipient.
2. The user calls `depositAndRegister(noteCommitment, maxAmount)`.
3. The contract transfers the token amount into escrow and stores the deposit record as `Pending`.
4. A bridge deposit proof later consumes that pending deposit into private account state.
5. After `proveBridgeTxBatch` succeeds, the contract marks the deposit note as `Validated`.

The important correction is that Phase 1 does not validate deposits. `submitBridgeTxBatch` checks that referenced deposits exist and are still pending, but the status transition to `Validated` happens in Phase 2 after proof verification.

Pending deposits can be withdrawn through `withdrawPendingDeposit(noteCommitment)` while they remain pending. The current contract exposes this direct withdrawal path. A timeout-based release can be added to the protocol specification only once the timeout behavior is implemented or explicitly specified.

### 4.2 Private Transactions

A private transaction consumes an input account state and optional input notes, then creates an output account state and output notes.

The public inputs reveal only the values needed for batching and verification:

```text
[0..4]   state root
[4..8]   main pool configuration root
[8]      real or dummy transaction flag
[9..13]  input account nullifier
[13..17] output account commitment
[17..45] input note nullifiers, 7 notes
[45..73] output note commitments, 7 notes
```

The witness contains private balances, note contents, account secrets, authorization material, and Merkle paths. These are not exposed to the public chain.

The coordinator sees the public proof outputs needed to build the batch. It does not need private transaction witness data. The subpool service may see more than the coordinator, depending on the institution's deployment model and policy workflow.

### 4.3 Bridge Transactions

Bridge transaction batches handle deposits into private state and withdrawals out of private state.

A deposit proof proves that a pending deposit note is consumed into an account transition. A withdrawal proof proves that private account state is consumed and a withdrawal amount is authorized.

The current bridge batch layout is fixed:

1. 256 withdrawal slots.
2. 256 deposit slots.
3. One output account commitment per slot.
4. A total of 512 output commitments for the batch root.

The current Solidity implementation marks deposit notes as `Validated` in `proveBridgeTxBatch`. Withdrawal token release is still an implementation gap in the current contract path and is treated as roadmap work in this document.

### 4.4 Inter-Subpool Transfers

Subpools are policy domains. An account belongs to one subpool. A note can target a recipient address in another subpool because the note commitment includes the recipient's account address.

For a simple cross-subpool payment:

1. The sender's source subpool approves or produces the spend transaction.
2. The transaction consumes the sender's account and input notes.
3. The transaction creates output notes addressed to recipients, including recipients in other subpools.
4. The target subpool can later recognize and process notes addressed to its users through its own indexer, database, or viewing workflow.

The current private transaction shape is not a multi-source transaction across two independent input accounts. A single transaction consumes one input account state. Cross-subpool value movement is achieved by creating output notes for accounts in other subpools, not by consuming two subpool accounts inside one transaction proof.

## 5. Ordering and Batching

### 5.1 Coordinator Ordering

Doxa still needs a canonical order for every batch. The coordinator provides that order by placing approved proofs into slots.

Ordering is not a privacy detail. It is a settlement detail. The proof binds to the exact ordered `batchPreimage`, and the contract verifies the proof against `keccak256(batchPreimage)`. If the coordinator changes the order, it changes the batch commitment and needs a proof for the changed batch.

### 5.2 Batch Compatibility Rules

Approved proofs can share a batch only when they are compatible.

For private transaction batches, the current batch helper enforces:

1. All proofs share the same state root.
2. All proofs share the same main pool configuration root.
3. The batch is padded to 64 slots before finalization.
4. Dummy proofs use the same shared roots as the real proofs.
5. The batch root is computed over 512 output commitments in slot order.

For bridge transaction batches, the current batch helper enforces:

1. All proofs share the same state root.
2. All proofs share the same main pool configuration root.
3. Withdrawal proofs fill the first half.
4. Deposit proofs fill the second half.
5. Both halves are padded before finalization.

### 5.3 Inclusion and Ordering Risk

The current protocol gives the coordinator discretion over inclusion and ordering. The coordinator cannot forge validity, bypass the proof, or double-spend nullifiers, but it can delay a valid proof, exclude a proof, or choose an ordering among compatible proofs.

For institutional deployments, ordering policy is a product and governance decision. Possible approaches include first-in-first-out queues per subpool, signed client receipts, batch deadlines, institution-run coordinators, public inclusion lists, or an explicit service-level agreement. Until one of these mechanisms is specified, the protocol provides validity and double-spend protection, not guaranteed fair ordering.

## 6. Proof Architecture

### 6.1 Per-Transaction Proofs

Each real transaction proof proves local correctness for one account transition. Depending on transaction type, it proves private spend, deposit consumption, or withdrawal authorization.

The proof exposes public inputs needed by batching:

1. The referenced state root.
2. The referenced main pool configuration root.
3. A real or dummy flag.
4. Consumed nullifiers.
5. Output commitments.
6. Type-specific public data required by deposits or withdrawals.

### 6.2 Batch Root Proof

The batch root proof proves that `batchPoseidonRoot` is the Poseidon Merkle root of all output commitments in the finalized batch order.

This is the commitment that the contract appends after proof verification. It lets the public chain store one root per batch instead of inserting hundreds of individual commitments on-chain.

### 6.3 Aggregation

The aggregation pipeline recursively combines:

1. All per-slot transaction proofs.
2. Dummy proofs for empty slots.
3. The batch root proof over ordered output commitments.
4. The shared state root and main pool configuration root checks.
5. The `piCommitment` binding to the submitted `batchPreimage`.

The result is one proof for the exact batch registered in Phase 1.

### 6.4 Groth16 Wrapper

The current EVM-oriented implementation wraps the final aggregated statement into a BN254/Groth16 proof. The settlement contract verifies this proof with a verifier interface that accepts proof elements, commitments, commitment proof-of-knowledge values, and public inputs derived from `keccak256(batchPreimage)`.

Other public settlement chains could use a different verifier backend, but the protocol requirement is the same: the proof must bind to the submitted batch preimage and the finalized state transition.

### Figure 3: Proof Pipeline

```mermaid
flowchart LR
    A[Approved tx proofs]
    B[Batch helper]
    L[Ordered output commitments]
    R[Subtree root proof]
    G[Recursive aggregation]
    W[BN254 / Groth16 wrapper]
    C[Settlement contract verifier]

    A --> B
    B -->|pad and order slots| L
    L --> R
    A --> G
    R --> G
    B -->|piCommitment binding| G
    G --> W
    W --> C
```

## 7. On-Chain Protocol

### 7.1 Phase 1: Submit Batch

Phase 1 registers an ordered batch commitment.

For private transaction batches:

```solidity
submitTransactionBatch(bytes batchPreimage)
```

For bridge transaction batches:

```solidity
submitBridgeTxBatch(bytes batchPreimage)
```

The contract reads the referenced state root and main pool configuration root from the batch preimage. It checks that the state root is confirmed and that the pool configuration root matches the current contract configuration. It then stores:

```text
pendingBatch[keccak256(batchPreimage)] = true
```

For bridge batches, the contract also checks that real deposit slots reference pending deposit notes.

Phase 1 does not append a new tree root. It does not mark nullifiers as used. It does not validate deposits. It only stores the pending batch commitment after basic consistency checks.

### 7.2 Proving Interval

After Phase 1, the prover generates a proof for the exact batch preimage. The preimage is the binding object. The proof must correspond to the same slot order, roots, nullifiers, output commitments, and batch root that were committed in Phase 1.

If the proof is not produced, the batch remains pending. This is a liveness and recovery area that requires a precise protocol rule. The current direct withdrawal path covers deposits while they are still `Pending`, but a submitted bridge batch may make operational recovery more nuanced because `submitBridgeTxBatch` references pending deposits without validating them.

### 7.3 Phase 2: Prove Batch

Phase 2 finalizes a submitted batch.

For private transaction batches:

```solidity
proveTransactionBatch(bytes batchPreimage, Proof proof)
```

For bridge transaction batches:

```solidity
proveBridgeTxBatch(bytes batchPreimage, Proof proof)
```

The contract recomputes `keccak256(batchPreimage)`, checks that the batch is pending, derives public inputs from the commitment, and verifies the Groth16 proof. If verification succeeds, it applies the finalized effects.

For private transaction batches, the contract:

1. Deletes the pending batch marker.
2. Marks the batch as confirmed.
3. Inserts account and note nullifiers for real slots.
4. Appends `batchPoseidonRoot` to the on-chain tree.
5. Emits the new confirmed root.

For bridge transaction batches, the contract:

1. Deletes the pending batch marker.
2. Marks the batch as confirmed.
3. Inserts account nullifiers for real withdrawal and deposit slots.
4. Marks real deposit notes as `Validated`.
5. Appends `batchPoseidonRoot` to the on-chain tree.
6. Emits the new confirmed root.

### Figure 4: Two-Phase Settlement

```mermaid
sequenceDiagram
    participant O as Coordinator / Operator
    participant P as Prover
    participant C as Settlement Contract

    O->>C: submitTransactionBatch(batchPreimage)
    C-->>C: check confirmed root and config root
    C-->>C: store pending keccak256(batchPreimage)
    O->>P: prove exact ordered batchPreimage
    P-->>O: Groth16 proof
    O->>C: proveTransactionBatch(batchPreimage, proof)
    C-->>C: verify proof
    C-->>C: insert nullifiers
    C-->>C: append batchPoseidonRoot
    C-->>O: emit proven batch and new root
```

## 8. Core Data Structures

### 8.1 Account

An account is a private state container scoped to one subpool. It holds a private identifier, subpool id, nonce, spend authorization, consume authorization, and an account state tree for asset balances.

The account commitment is public. The account contents are private.

### 8.2 Note

A note is a private transfer object. It carries amount, asset id, recipient address, sender address, and an identifier. The commitment is inserted into batch state; the note contents are known to the parties that can view or spend it.

### 8.3 Account Address

An account address contains:

```text
subpool_id
public_id
```

The subpool id tells the system which policy domain the account belongs to. The public id lets counterparties target notes without learning the private identifier.

### 8.4 Subpool Configuration

The current client code models a main pool configuration tree of subpool commitments. A subpool commitment currently centers on an approval key. Comments in parts of the codebase still refer to approval, rejection, and consume keys as a broader intended model.

In the current protocol description:

1. Subpools are policy domains.
2. The main pool configuration root commits to the active subpool set.
3. Transaction circuits bind to the main pool configuration root.
4. The exact policy key model is part of the remaining implementation alignment work.

### Figure 5: Core Data Structures

```mermaid
flowchart TB
    ACC[StandardAccount]
    AST[Account state tree]
    NOTE[StandardNote]
    DNOTE[DepositNote]
    SUB[SubpoolConfig]
    MAIN[MainPoolConfigTree]

    ACC -->|commits private id, subpool id, nonce, auth, AST root| AC[Account commitment]
    ACC --> AST
    NOTE -->|amount, asset, recipient, sender, identifier| NC[Note commitment]
    DNOTE -->|recipient, amount, asset, identifier| DC[Deposit note commitment]
    SUB -->|subpool policy commitment| MAIN
    MAIN -->|mainpool_config_root| TX[Transaction proof public inputs]
```

## 9. Security and Trust Model

### 9.1 What the Coordinator Can and Cannot Do

The coordinator can choose inclusion and ordering among compatible approved proofs. It can delay batching. It can fail to submit Phase 2 if it is responsible for calling it.

The coordinator cannot finalize an invalid state transition without a valid proof. It cannot make the contract accept a batch with reused nullifiers. It cannot change the ordered batch after Phase 1 without changing `keccak256(batchPreimage)` and producing a proof for that changed preimage.

### 9.2 What the Subpool Sees

The subpool may see whatever its own deployment requires for policy. In an institutional deployment, that may include customer records, account registration requests, transaction approval metadata, logs, and viewing information. This is a deliberate design surface: institutions can enforce policy without turning the public contract into a compliance provider.

The exact subpool visibility model is deployment-specific. If the subpool receives private witnesses, that has different privacy properties than a model where the user proves locally and sends only proof artifacts.

### 9.3 What the Public Chain Sees

The public chain sees:

1. Deposits into escrow and pending deposit note commitments.
2. Pending batch commitments.
3. Final proof verification calls.
4. Spent nullifiers.
5. Batch roots appended to the on-chain tree.
6. Confirmed roots and events.

The public chain does not need private balances, note contents, counterparties, or subpool-local compliance records to verify settlement integrity.

### 9.4 Data Availability

Clients need enough data to discover notes, prove membership, and reconstruct state paths. The contract stores batch roots and can verify membership against validated batch roots, but user-facing recoverability depends on indexers, subpool databases, encrypted note delivery, or other data availability channels.

The intended data availability path must be explicit before launch. If subpools are responsible for delivering note data, that is a different operational model from global public data availability.

### 9.5 Liveness

If the coordinator or prover is unavailable, new batches may stop finalizing. Confirmed state remains safe because the contract only advances after proof verification.

Pending deposits can be withdrawn directly while still pending. The intended recovery path for batches submitted in Phase 1 but not proven remains an open protocol rule. If a timeout release exists or is planned, it belongs in the contract behavior and protocol specification together.

### 9.6 Auditability

Auditability means the ability for an authorized party to reconstruct and verify activity for a user, institution, or subpool without making that activity public.

There are at least three possible audit models:

1. Institution-local audit logs maintained by the subpool service.
2. Viewing keys or encrypted note disclosure for approved auditors.
3. Exported audit artifacts that bind private records to on-chain commitments and nullifiers.

Doxa needs a single documented audit model for institutional deployments. The current public chain state is enough to verify global settlement integrity, but it is not enough by itself to produce a full institution-level audit trail.

## 10. Implementation Status

The current branch uses the implementation namespace `Tessera` in code, while the paper and product name use `Doxa`.

| Area | Current status |
| --- | --- |
| Contract | `TesseraContract.sol` implements deposit escrow, pending batches, proof finalization, nullifier mapping, batch-root tree append, and confirmed root tracking. |
| Private transaction batch | 64 proof slots, 7 input note nullifiers, 7 output note commitments, 512 output commitments per batch root. |
| Bridge transaction batch | 256 withdrawal slots plus 256 deposit slots, one output account commitment per slot, 512 output commitments per batch root. |
| Proof pipeline | Plonky2 transaction proofs, batch root proof, recursive aggregation, BN254/Groth16 wrapper. |
| State service | Maintains an off-chain mirror of the on-chain incremental Merkle tree, leaf indices, nullifiers, and confirmed roots. |
| Subpool services | Database and operator code exists, but some names and README text still use old sequencer terminology. These names need alignment with the coordinator/operator architecture. |
| Withdrawals | Bridge withdrawal proof path exists, but token release is still an implementation gap in the current contract path. |

## 11. Open Design Questions

These are the issues to resolve with the founder or protocol owner before the whitepaper is treated as final.

1. **Coordinator role and naming.** Should the batching actor be called coordinator, operator, batcher, or something else? The paper should use one term consistently.
2. **Ordering policy.** Is the coordinator allowed to choose any order among compatible proofs, or will Doxa define FIFO, per-subpool queues, receipts, deadlines, or institution-run coordinators?
3. **Phase 1 recovery.** If a batch is submitted in Phase 1 and never proven, what is the formal recovery path for affected users and deposits?
4. **Subpool audit model.** Are institutions expected to keep their own on-prem audit logs, use viewing keys, or receive Doxa-generated audit artifacts?
5. **Subpool privacy boundary.** Does the subpool see private witnesses, decrypted transaction details, or only proof artifacts and policy metadata?
6. **Cross-subpool note delivery.** How does a target subpool reliably discover notes addressed to its users when the source subpool creates an output note?
7. **Withdrawal release.** What is the exact contract path for releasing escrowed tokens on withdrawal, and is it implemented in the release branch?
8. **Policy key model.** Will the shipped subpool configuration include only approval keys, or approval, rejection, and consume keys?
9. **Data availability.** What data must be public, what data is subpool-local, and what data is encrypted to users?
10. **Implementation terminology.** Should code and docs rename old `sequencer` references to coordinator/operator to avoid contradicting the architecture?

## 12. Roadmap

1. Finalize coordinator terminology and ordering policy.
2. Specify Phase 1 timeout and recovery semantics.
3. Complete and document withdrawal token release.
4. Align subpool service code, READMEs, and diagrams with the no-sequencer architecture.
5. Finalize the institutional audit model.
6. Define the subpool note delivery and viewing-key model.
7. Publish audited contract API and proof public-input layouts.
8. Add references and citations for the proving stack, hash functions, and shielded-pool prior art.

## 13. References

This section needs the final set of dependencies and prior work. At minimum, the litepaper should reference:

1. Groth16 proving system.
2. Plonky2 recursive proof system.
3. Poseidon hash function.
4. BN254 pairing precompiles or the verifier surface of the target public blockchain.
5. Shielded-pool and note/nullifier prior art such as Zcash and Aztec.
6. The specific Groth16 wrapper and verifier tooling used by the implementation.

## 14. Appendix A: Current Contract API

| Function | Caller | Purpose |
| --- | --- | --- |
| `depositAndRegister(bytes32 noteCommitment, uint256 maxAmount)` | User | Deposit tokens into escrow and create a pending deposit note. |
| `depositAndRegisterFor(bytes32 noteCommitment, address payer, uint256 maxAmount)` | Caller with payer allowance | Deposit on behalf of a payer. |
| `withdrawPendingDeposit(bytes32 noteCommitment)` | Deposit recipient | Withdraw escrowed tokens while the deposit note is still pending. |
| `submitTransactionBatch(bytes batchPreimage)` | Operator | Phase 1 for private transaction batches. Stores pending `keccak256(batchPreimage)`. |
| `proveTransactionBatch(bytes batchPreimage, Proof proof)` | Permissionless | Phase 2 for private transaction batches. Verifies proof, inserts nullifiers, appends batch root. |
| `submitBridgeTxBatch(bytes batchPreimage)` | Operator | Phase 1 for bridge batches. Checks referenced deposit notes are pending and stores pending batch commitment. |
| `proveBridgeTxBatch(bytes batchPreimage, Proof proof)` | Permissionless | Phase 2 for bridge batches. Verifies proof, inserts nullifiers, validates deposits, appends batch root. |
| `verifyBatchLeaf(...)` | View | Verifies that a leaf belongs to a validated batch root. |

## 15. Appendix B: Current Batch Constants

| Constant | Value | Meaning |
| --- | ---: | --- |
| `NOTE_BATCH` | 7 | Number of note slots per private transaction proof. |
| `PRIV_TX_BATCH_SIZE` | 64 | Number of private transaction proof slots per private batch. |
| `BRIDGE_TX_BATCH_SIZE` | 512 | Total bridge proof slots, split into 256 withdrawals and 256 deposits. |
| `SUBTREE_BATCHSIZE` | 512 | Number of output commitments in each batch Poseidon subtree. |
| `STATE_TREE_DEPTH` | 32 | Depth of the global on-chain batch-root tree. |
| `ACC_AST_DEPTH` | 10 | Depth of the per-account asset state tree. |
| `MAIN_POOL_CONFIG_DEPTH` | 20 | Depth of the main pool configuration tree. |
| `SUBPOOL_CONFIG_DEPTH` | 2 | Depth of the per-subpool configuration tree. |

## 16. Important Notice

This litepaper is provided for technical and informational purposes only. It is not legal, regulatory, tax, accounting, investment, or financial advice. It is not an offer to sell or a solicitation to buy any token, security, financial instrument, or regulated product.

Doxa is protocol infrastructure. It does not itself perform KYC, KYB, sanctions screening, transaction monitoring, custody, brokerage, exchange, payment transmission, or other regulated financial services. Institutions, subpool operators, and integrators are responsible for determining whether their use of the protocol is lawful in each relevant jurisdiction, obtaining any required licenses or approvals, and implementing their own compliance controls.

Features described as planned, intended, future, roadmap, under development, or open design questions may be modified, delayed, or not released. Performance figures, implementation-status statements, and security properties should be treated as preliminary unless independently audited or accompanied by reproducible benchmarks.
