# Doxa Litepaper

Technical draft v0.2

This document describes Doxa as implemented today and frames the protocol in a
form suitable for a serious litepaper. It is intentionally technical. The
opening narrative can be made more accessible later, but the protocol mechanics
should remain precise.

## Abstract

Doxa is a zero-knowledge private transaction protocol that settles batched
private state transitions on Ethereum. The protocol maintains four authenticated
state trees: note commitments, note nullifiers, account commitments, and account
nullifiers. Each batch updates all four trees through a single coordinated
state transition.

Doxa separates execution privacy from settlement verification. Users generate
proofs for private transactions. The sequencer validates requests, extracts the
canonical tree leaves from proof public inputs, builds fixed-size batches, and
registers proposed root updates on-chain. The prover generates four tree
transition proofs and one transaction aggregation proof. A SuperAggregator
combines these five proofs, wraps the result into a BN128/Groth16-compatible
form, and produces a single proof that the settlement contract can verify.

The settlement contract uses a two-phase lifecycle. First, the sequencer
registers the proposed batch roots and leaf arrays. The contract computes and
stores a public-input commitment for the batch. Second, the sequencer submits a
Groth16 proof that must verify against that commitment. Only then are the
registered roots promoted into confirmed state.

The protocol combines a note model and an account model. Notes represent
private outputs. Nullifiers prevent double consumption. Accounts represent
private account-state transitions. The batch format binds one account-level slot
to eight note-level leaves, allowing deposit validation, private note movement,
and private account updates to share a single proof pipeline.

## 1. Motivation

Public blockchains expose transaction data by default. Even when assets are
represented by commitments, settlement systems still need a way to prove that
state transitions are valid without revealing the private data that produced
them.

Doxa addresses this by moving transaction validity and state transition checks
into zero-knowledge proofs while keeping final settlement on Ethereum. The chain
does not execute private transactions. It verifies succinct commitments to
batched transitions.

The protocol is designed around four practical goals:

- Private state transitions should not reveal note ownership, transaction
  preimages, or private account state.
- On-chain verification should be reduced to one Groth16 proof per batch.
- Batch construction should be deterministic enough for recovery and audit.
- The sequencer should not be trusted to alter user-proven leaves.

The last point is important. Doxa does not merely ask the sequencer to submit
leaves. It requires the leaves in the batch to match leaves exposed by verified
transaction proofs and by the tree transition proofs.

## 2. Design Goals

Doxa's design is guided by a small set of explicit goals.

### 2.1 Unified Private State

Doxa supports both note-style and account-style private state. Notes are useful
for private outputs. Accounts are useful for private state machines. The
protocol needs to update both models without running separate settlement flows.

The four-tree model provides that unification. Notes and accounts each have a
commitment tree for creation and a nullifier tree for consumption.

### 2.2 Fixed-Shape Proving

Proof circuits are built for fixed batch sizes. Real network activity is not
fixed. Doxa therefore converts variable intake into fixed-shape batches through
deterministic padding.

Every batch is full from the circuit's perspective. Some slots contain real
private transactions. Some contain deposit mini-batches. Some contain only dummy
leaves. The proof statement remains fixed.

### 2.3 Sequencer Accountability

The sequencer can order requests and choose when to flush a batch. It should not
be able to swap the leaves that a user proved. Doxa enforces this by extracting
leaves from verified proof public inputs and checking consistency across the
tree proofs and transaction aggregation proof.

### 2.4 Efficient Settlement

Ethereum should verify one succinct proof, not a collection of recursive native
proofs. Doxa uses a SuperAggregator and BN128/Groth16 wrapping so the settlement
contract verifies a compact final object.

### 2.5 Recoverable Operation

The sequencer maintains local state to build witnesses efficiently, but the
chain remains authoritative. If the sequencer restarts, it must be able to
reconcile local trees against on-chain roots and replay missing confirmed
updates.

## 3. System Participants

Doxa involves several participants and components.

### 3.1 User or Client

The user creates deposits or private transaction proofs. A deposit registers a
note commitment on-chain and escrows ERC20 tokens. A private transaction proof
encodes note and account updates without revealing the private witness.

### 3.2 Sequencer

The sequencer is the batching and coordination service. It receives requests,
validates inputs, extracts tree leaves from proof public inputs, builds batches,
registers proposed roots on-chain, sends proving requests, and confirms batches
after proofs are produced.

The sequencer maintains local mirrors of all four trees. These mirrors are used
to build insertion witnesses. They are not the source of truth for finalized
state.

### 3.3 Prover Service

The prover service receives a proving request containing the four tree
witnesses, sorted leaves, sorting permutations, and private transaction proof
bytes. It produces a final proof suitable for the settlement contract.

### 3.4 Aggregation Workers

Aggregation workers can assist with recursive aggregation. The coordinator may
use local workers, remote workers, or both. This affects proving performance but
not the protocol statement.

### 3.5 Settlement Contract

The settlement contract is the Ethereum component. It escrows the monitored
ERC20 token, stores deposit records, tracks latest and confirmed roots, records
pending batches, computes public-input commitments, and verifies Groth16 proofs.

### 3.6 Operator

The current contract uses an operator role for batch registration,
confirmation, pausing, and operator rotation. The operator cannot finalize
invalid roots without a valid proof, but it does control liveness and ordering
at the contract entry point.

TODO: Figure 1 - System participants and message flow.

## 4. State Model

Doxa's public state commitment consists of four roots:

- `notesCommitmentRoot`
- `notesNullifierRoot`
- `accountsCommitmentRoot`
- `accountsNullifierRoot`

The corresponding confirmed roots are tracked separately:

- `confirmedNotesCommitmentRoot`
- `confirmedNotesNullifierRoot`
- `confirmedAccountsCommitmentRoot`
- `confirmedAccountsNullifierRoot`

Latest roots advance when a batch is registered. Confirmed roots advance only
after proof verification. This distinction is necessary because Doxa uses a
two-phase lifecycle.

### 4.1 Notes Commitment Tree

The notes commitment tree contains newly created note commitments. It is
append-style. A deposit note or private transaction output note enters the
system by appearing as a leaf in this tree.

For a bridge-tracked deposit, insertion into this tree corresponds to deposit
validation. For a private transaction, insertion corresponds to creation of a
new private output.

### 4.2 Notes Nullifier Tree

The notes nullifier tree contains consumed note nullifiers. It prevents a note
from being consumed more than once.

Nullifier leaves are sorted before insertion. Sorting gives the batch a
canonical order and supports deterministic set-style insertion semantics.

### 4.3 Accounts Commitment Tree

The accounts commitment tree contains new account state commitments. A private
transaction that updates account state creates a new account commitment leaf.

This tree is append-style. It records new account states produced by private
transitions.

### 4.4 Accounts Nullifier Tree

The accounts nullifier tree contains consumed account state nullifiers. A
private transaction that consumes an account state contributes one account
nullifier leaf.

Like note nullifiers, account nullifiers are sorted before insertion.

### 4.5 Batch Size Relationship

Doxa binds account slots to note leaves with a fixed ratio:

```text
noteBatchSize = accountBatchSize * 8
```

One account-level slot contains one account commitment, one account nullifier,
eight note commitments, and eight note nullifiers.

This ratio is enforced by the settlement contract and by off-chain
configuration. If the ratio is violated, the proof system cannot reliably bind
account-slot transaction proofs to note-level tree leaves.

TODO: Figure 2 - Four trees and one account slot mapped to eight note leaves.

## 5. Protocol Objects

This section defines the objects that appear throughout the protocol.

### 5.1 Note Commitment

A note commitment is a 32-byte value representing hidden note data. The chain
does not learn the note preimage.

In the implementation, each 32-byte note is interpreted as four 64-bit
Goldilocks limbs when passed into circuits. API parsing rejects limbs outside
the Goldilocks field to avoid silent wrapping.

### 5.2 Note Nullifier

A note nullifier is a 32-byte value representing consumed note state. A valid
transaction proves knowledge of the private data needed to spend the note while
publishing only the nullifier.

The nullifier tree is the public anti-double-spend structure.

### 5.3 Account Commitment

An account commitment represents a new private account state. It is inserted
into the accounts commitment tree when a private account transition creates a
new state.

### 5.4 Account Nullifier

An account nullifier represents a consumed account state. It is inserted into
the accounts nullifier tree when a private account transition consumes the prior
state.

### 5.5 Slot

A slot is the account-level unit of batching. Every slot has exactly:

- one account commitment leaf,
- one account nullifier leaf,
- eight note commitment leaves,
- eight note nullifier leaves.

The slot may represent a real private transaction, a deposit mini-batch, or
empty padding.

### 5.6 Dummy Leaf

A dummy leaf is deterministic padding. It fills unused batch capacity so every
batch matches the fixed circuit shape.

Dummy leaves are derived from tree context and absolute leaf position. This
lets the sequencer, prover, recovery logic, and contract agree on padding.

### 5.7 Batch

A batch is a fixed-size collection of account slots. It produces four leaf
arrays:

- notes commitments of length `noteBatchSize`,
- notes nullifiers of length `noteBatchSize`,
- account commitments of length `accountBatchSize`,
- account nullifiers of length `accountBatchSize`.

The commitment arrays preserve arrival order. The nullifier arrays are sorted.

## 6. Deposit Protocol

Deposits bridge public ERC20 tokens into Doxa's private note state.

### 6.1 Deposit Creation

A user creates a deposit by calling:

```text
depositAndRegister(noteCommitment, maxAmount)
```

The contract pulls tokens from the caller and stores a pending deposit under
`noteCommitment`.

A relayer or adapter may use:

```text
depositAndRegisterFor(noteCommitment, payer, maxAmount)
```

This pulls tokens from `payer`, assuming `payer` has granted allowance. The
withdraw right remains with the payer.

### 6.2 Balance Accounting

The contract records the actual received amount using a balance delta:

```text
value = balanceAfter - balanceBefore
```

This is safer than blindly trusting `maxAmount`. It handles tokens whose
transfer behavior may not exactly match the requested amount.

### 6.3 Deposit States

The deposit state machine is:

```text
None -> Pending -> Validated
None -> Pending -> Withdrawn
```

The states have precise meanings:

- `None`: no bridge record exists for this note commitment.
- `Pending`: tokens are escrowed and the note can be validated or withdrawn.
- `Validated`: the note has been included in a registered batch.
- `Withdrawn`: the recipient withdrew the pending deposit before validation.

### 6.4 Withdrawal

A pending deposit can be withdrawn by its recorded recipient:

```text
withdrawPendingDeposit(noteCommitment)
```

The contract checks that the deposit exists, is still pending, and that the
caller is the recipient. It then marks the deposit withdrawn and transfers the
escrowed tokens out.

This is the basic user escape hatch if a deposit remains pending and is not
included by the operator.

### 6.5 Deposit Validation

When a bridge-tracked note commitment appears in a notes commitment batch, the
contract requires the deposit to be either `None` or `Pending`.

If the note exists and is pending, the contract marks it `Validated` and emits a
deposit validation event.

If the note exists but is already validated or withdrawn, the batch reverts.

### 6.6 External Notes

The notes commitment tree may contain leaves not tracked by the bridge. These
are treated as external or network-native note commitments.

The rule is:

```text
If a note exists in bridge storage, bridge deposit-state rules apply.
If a note does not exist in bridge storage, it may be included as a normal leaf.
```

This avoids requiring every note commitment to originate from the deposit
bridge.

TODO: Figure 3 - Deposit state machine.

## 7. Private Transaction Protocol

A private transaction contributes data to all four trees. Its public inputs
expose the leaves that the sequencer must batch.

### 7.1 Transaction Leaf Contribution

For each private transaction slot:

- input notes become notes nullifier leaves,
- output notes become notes commitment leaves,
- input account state becomes an account nullifier leaf,
- output account state becomes an account commitment leaf.

This gives one account nullifier, one account commitment, eight note
nullifiers, and eight note commitments per slot.

### 7.2 Source of Truth

The sequencer does not trust request JSON fields as canonical leaf data. It
deserializes and verifies the private transaction proof, then extracts leaves
from proof public inputs.

This prevents a mismatch where a user submits a valid proof for one transition
but asks the sequencer to batch different leaves.

### 7.3 Private Transaction Public Inputs

The current private transaction proof exposes 77 public inputs per slot.

The layout is:

```text
PI[0..2]   = Plonky2 lookup metadata
PI[2]      = input subpool identifier
PI[3]      = output subpool identifier
PI[4]      = is_real flag
PI[5..9]   = account nullifier, 4 field elements
PI[9..13]  = account commitment, 4 field elements
PI[13..45] = note nullifiers, 8 * 4 field elements
PI[45..77] = note commitments, 8 * 4 field elements
```

The implementation constants are:

```text
TX_LEAF_PI_SIZE = 77
IS_REAL_OFFSET  = 4
TX_DATA_OFFSET  = 5
```

Each 32-byte leaf is represented as four 64-bit field elements.

### 7.4 Real and Dummy Transactions

The `is_real` flag distinguishes real transaction slots from dummy slots.

Real transaction slots have `is_real = 1`. Their leaves must match the tree
leaves for that slot.

Dummy transaction slots have `is_real = 0`. They exist to fill fixed-size
aggregation inputs. Dummy proofs are still structured proofs with public inputs
chosen to match the deterministic dummy leaves used in the tree batch.

## 8. Batch Construction

Doxa converts variable request intake into fixed-size batches.

### 8.1 Slot Types

There are three slot types.

Private transaction slot:

- contains one real private transaction proof,
- contributes real leaves to all four trees,
- has `is_real = 1` in the transaction proof.

Deposit slot:

- packs up to eight deposit note commitments,
- contributes real leaves only to the notes commitment tree,
- uses dummy account leaves and dummy note nullifiers,
- uses dummy transaction proofs for aggregation.

Empty slot:

- contributes only dummy leaves,
- uses dummy transaction proofs,
- fills unused batch capacity.

### 8.2 Deposit Packing

Deposits are packed into note commitment positions. One deposit slot can hold
up to eight note commitments.

If a deposit slot is partially filled when the batch flushes, the remaining
note commitment positions are filled with deterministic dummy commitments.

### 8.3 Batch Flush Conditions

The sequencer flushes a batch when:

- the account slot count reaches `accountBatchSize`, or
- the configured batch timeout elapses.

The timeout allows partial batches to progress. The proof remains fixed-size
because the sequencer pads missing positions.

### 8.4 Finalization Steps

Before proving, the sequencer finalizes the batch:

1. Complete any open deposit slot with dummy note commitments.
2. Add empty slots until the account batch is full.
3. Build all four leaf arrays.
4. Sort note nullifiers by integer value.
5. Sort account nullifiers by integer value.
6. Record sorting permutations.
7. Build tree insertion witnesses against local tree mirrors.
8. Assemble the proving request.

### 8.5 Sorting Rules

Commitment leaves remain in batch order. They model creation and append-style
tree insertion.

Nullifier leaves are sorted. They model set-style consumption and require
canonical ordering.

The contract verifies that the nullifier arrays are sorted. If an element is
out of order, registration reverts.

### 8.6 Sorting Permutations

Sorting creates a mismatch between slot order and nullifier tree order. The
prover needs to know how to recover the nullifier for a given slot from the
sorted array.

The sequencer records:

- `an_sort_perm[slot] = sorted_position`
- `nn_sort_perm[note_index] = sorted_position`

These permutations let the prover generate dummy proofs and verify
cross-proof equality correctly.

### 8.7 Deterministic Padding

Dummy leaves are deterministic. They are derived from the tree root and
absolute index.

This property gives Doxa a reproducible padded batch. The same real leaves,
root, and start index produce the same dummy leaves.

Deterministic padding is important for:

- prover/sequencer agreement,
- chain recovery,
- calldata minimization in partial flows,
- reproducible audits.

TODO: Figure 4 - Slot types and final leaf arrays.

## 9. Sequencer Registration Flow

The sequencer performs strict preflight checks before registering a batch.

### 9.1 Root Preflight

Before registration, the sequencer reads all four latest roots from the
settlement contract and compares them with local tree roots.

The checked roots are:

- notes commitment root,
- notes nullifier root,
- accounts commitment root,
- accounts nullifier root.

If any root differs, the sequencer refuses to register the batch. This prevents
it from submitting a transition built from stale local witnesses.

### 9.2 Tree Witness Construction

After finalizing the batch, the sequencer builds four native insertion
witnesses:

- notes commitment proof witness,
- notes nullifier proof witness,
- accounts commitment proof witness,
- accounts nullifier proof witness.

Each witness contains enough information for the prover to prove a transition
from old root to new root for that tree.

### 9.3 On-Chain Registration

The sequencer calls:

```text
registerTransactionBatchUpdate(
    newNotesCommitmentRoot,
    noteCommitmentsOut,
    newNotesNullifierRoot,
    noteNullifiersIn,
    newAccountsCommitmentRoot,
    accountCommitmentsOut,
    newAccountsNullifierRoot,
    accountNullifiersIn
)
```

All arrays are full-size arrays:

```text
len(noteCommitmentsOut)      = noteBatchSize
len(noteNullifiersIn)        = noteBatchSize
len(accountCommitmentsOut)   = accountBatchSize
len(accountNullifiersIn)     = accountBatchSize
```

The contract rejects incorrect lengths.

### 9.4 Local Optimistic Advance

After successful registration, the sequencer inserts the finalized leaves into
its local trees. This advances the local roots for subsequent batches.

The local update happens before final Groth16 confirmation. Therefore local
state must distinguish optimistic progression from durable committed state.

The sequencer commits batches to WAL/snapshot storage only after on-chain proof
confirmation succeeds.

## 10. Contract Registration Semantics

The settlement contract's registration phase records the exact batch statement
that the later proof must verify.

### 10.1 Pending Capacity

The contract limits in-flight batches:

```text
MAX_PENDING_BATCHES = 128
```

Each batch is assigned a monotonically increasing batch ID. The pending batch is
stored at:

```text
slotIndex = batchId % MAX_PENDING_BATCHES
```

If all pending slots are occupied, registration reverts.

### 10.2 Deposit State Checks

For every note commitment in the notes commitment array, the contract checks
whether a bridge deposit exists.

If the note exists, its status must be `Pending`. If it is `Validated` or
`Withdrawn`, registration reverts.

Pending tracked notes are marked `Validated` during registration.

This means the current implementation treats registration as the moment a
bridge deposit leaves the pending-withdrawal path. Final proof confirmation is
still required to advance confirmed roots.

### 10.3 Nullifier Sorting Checks

The contract verifies that:

- `noteNullifiersIn` is sorted ascending,
- `accountNullifiersIn` is sorted ascending.

The comparison is by `uint256(bytes32)`.

### 10.4 Public-Input Commitment

The contract computes one `superPiCommitment` for the batch.

The preimage is:

```text
notesCommitmentRoot
|| newNotesCommitmentRoot
|| packed(noteCommitmentsOut)
|| notesNullifierRoot
|| newNotesNullifierRoot
|| packed(noteNullifiersIn)
|| accountsCommitmentRoot
|| newAccountsCommitmentRoot
|| packed(accountCommitmentsOut)
|| accountsNullifierRoot
|| newAccountsNullifierRoot
|| packed(accountNullifiersIn)
```

The commitment is:

```text
superPiCommitment = keccak256(preimage)
```

This is the value that later becomes the Groth16 public input.

### 10.5 Pending Batch Record

The pending batch stores:

- batch ID,
- new notes commitment root,
- new notes nullifier root,
- new accounts commitment root,
- new accounts nullifier root,
- SuperAggregator public-input commitment,
- confirmation flag.

The contract also advances latest roots and leaf counts during registration.

### 10.6 Debug Sub-Hashes

The contract emits per-tree Keccak sub-hashes:

- notes commitment hash,
- notes nullifier hash,
- accounts commitment hash,
- accounts nullifier hash,
- full commitment hash.

These are diagnostic values. They let the prover logs and contract events be
compared when a proof commitment mismatch occurs.

## 11. Proving Pipeline

The proving pipeline turns one registered batch into one Solidity-verifiable
proof.

### 11.1 Proving Request

The sequencer sends the prover a request containing:

- batch ID,
- notes commitment tree witness,
- notes nullifier tree witness,
- accounts commitment tree witness,
- accounts nullifier tree witness,
- all finalized leaf arrays,
- nullifier sorting permutations,
- real transaction proof bytes by slot.

The prover does not reconstruct the batch from API requests. It proves the
specific batch registered by the sequencer.

### 11.2 Four Tree Proofs

The prover generates four native Plonky2 proofs:

- `NC`: notes commitment tree transition,
- `NN`: notes nullifier tree transition,
- `AC`: accounts commitment tree transition,
- `AN`: accounts nullifier tree transition.

Each tree proof shows that the corresponding old root transitions to the new
root after inserting the batch leaves.

Tree proof public inputs include the old root, new root, and inserted leaves.
In the SuperAggregator, tree leaf data begins after a fixed offset:

```text
LEAF_OFFSET = 8
```

The first eight public inputs represent root/public commitment data. Leaf data
then follows as four field elements per 32-byte leaf.

### 11.3 Transaction Proof Aggregation

For every account slot, the prover supplies one transaction proof to the
aggregation layer.

Real transaction slots use the user's submitted proof.

Deposit and empty slots use dummy private transaction proofs. These dummy proofs
are generated with public input overrides so their account and note nullifier
values match the deterministic dummy leaves in the tree batch.

The aggregation tree outputs a root proof whose public inputs are a concatenated
view of per-slot transaction public inputs.

### 11.4 Pre-Proving Consistency Guards

Before expensive proving, the prover performs consistency checks.

For real transaction slots, it verifies that:

- the account commitment in the transaction proof equals the account commitment
  leaf for that slot,
- each note commitment in the transaction proof equals the note commitment leaf
  for the corresponding note position.

After transaction aggregation, it runs off-circuit checks mirroring the
SuperAggregator constraints:

- account commitments match between AC tree proof and transaction PIs,
- note commitments match between NC tree proof and transaction PIs,
- account nullifiers match as a multiset between AN tree proof and transaction
  PIs,
- note nullifiers match as a multiset between NN tree proof and transaction PIs.

These checks produce human-readable errors before circuit proving fails.

## 12. SuperAggregator Statement

The SuperAggregator combines the four tree proofs and the transaction
aggregation proof into one proof statement.

The informal statement is:

```text
Given four valid tree transition proofs and one valid transaction aggregation
proof, the leaves inserted into the four trees are consistent with the
transaction public inputs for all real slots and dummy slots.
```

The SuperAggregator enforces different equality rules for commitment and
nullifier data.

### 12.1 Commitment Equality

For real transaction slots:

- transaction account commitment equals AC tree leaf at the same slot,
- transaction note commitments equal NC tree leaves at the corresponding note
  positions.

For dummy slots, the equality is gated by `is_real`. This lets deposit slots
and empty slots use dummy transaction proofs while still preserving the
structure of the aggregation tree.

### 12.2 Nullifier Multiset Equality

Nullifier tree leaves are sorted. Transaction slots are positional. Therefore
nullifier equality is checked as a multiset relation rather than direct slot
position equality.

The prover uses sorting permutations and off-circuit validation to ensure the
values line up before proving. The SuperAggregator enforces the corresponding
relationship inside the proof.

### 12.3 Public-Input Commitment

The SuperAggregator ultimately produces public inputs that are committed to by
Keccak. The Rust prover and Solidity contract must derive the same commitment
from the same ordered tree public input data.

Any difference in ordering, packing, root order, leaf order, or field encoding
will cause proof verification to fail.

## 13. BN128 and Groth16 Wrapping

Native Plonky2 recursion is not directly used as the Ethereum verification
format. Instead, Doxa wraps the SuperAggregator root proof into a
BN128-compatible proof and then produces a Groth16 proof.

The pipeline is:

```text
NC proof
NN proof
AC proof
AN proof
TX aggregation proof
        -> SuperAggregator Plonky2 root proof
        -> BN128 wrapper proof
        -> Groth16 proof
        -> Solidity verifier
```

The final Solidity proof contains:

- eight proof elements,
- two commitment elements,
- two commitment proof-of-knowledge elements.

The contract passes these values to the generated Groth16 verifier along with
eight public inputs derived from `superPiCommitment`.

### 13.1 Keccak to Public Inputs

The contract converts a 32-byte Keccak digest into eight 32-bit public inputs:

```text
input[0] = digest[0..4]
input[1] = digest[4..8]
...
input[7] = digest[28..32]
```

The words are interpreted big-endian.

This conversion must exactly match the prover's commitment encoding.

## 14. Confirmation Flow

After proving succeeds, the sequencer calls:

```text
confirmBatch(batchId, proof)
```

The contract loads the pending batch at:

```text
slotIndex = batchId % MAX_PENDING_BATCHES
```

It checks that the slot contains the expected batch ID. If the slot is empty or
belongs to another batch, confirmation reverts.

The contract derives:

```text
pubInputs = keccakToPublicInputs(superPiCommitment)
```

It then calls the Groth16 verifier. If the verifier accepts, the contract marks
the batch confirmed and finalizes it.

Finalization updates:

- `confirmedNotesCommitmentRoot`,
- `confirmedNotesNullifierRoot`,
- `confirmedAccountsCommitmentRoot`,
- `confirmedAccountsNullifierRoot`.

The pending slot is then freed and the pending count decreases.

TODO: Figure 5 - Two-phase state machine: registered, proving, confirmed.

## 15. Latest Roots and Confirmed Roots

Doxa distinguishes latest roots from confirmed roots.

Latest roots advance at registration:

- `notesCommitmentRoot`
- `notesNullifierRoot`
- `accountsCommitmentRoot`
- `accountsNullifierRoot`

Confirmed roots advance at proof confirmation:

- `confirmedNotesCommitmentRoot`
- `confirmedNotesNullifierRoot`
- `confirmedAccountsCommitmentRoot`
- `confirmedAccountsNullifierRoot`

This distinction supports pipelining. A newly registered batch can define the
starting roots for subsequent optimistic batches before the proof for the first
batch has been confirmed.

The risk is lifecycle complexity. Recovery must know whether it is reconciling
against latest roots or confirmed roots. The sequencer uses confirmed roots for
authoritative recovery, then reapplies pending batches as needed.

## 16. Sequencer Recovery

The sequencer maintains local copies of all four trees so it can construct
Merkle witnesses efficiently. These local trees are cached state, not
settlement truth.

### 16.1 Persistence

Local persistence uses:

- snapshots,
- write-ahead logs,
- per-tree metadata,
- chain cursors.

Snapshots provide compact checkpoints. WAL entries record committed batches
after the snapshot. Cursors record how far the sequencer has processed chain
events.

### 16.2 Startup Reconciliation

On startup, the sequencer:

1. Loads local tree snapshots.
2. Replays local WAL entries.
3. Reads confirmed roots from the settlement contract.
4. Compares local roots with confirmed chain roots.
5. Replays missing confirmed batches from chain data if local state is behind.
6. Reconstructs deterministic padding where needed.
7. Verifies that local roots match the chain before serving new requests.

This ensures future witnesses are built from the same state the contract
recognizes.

### 16.3 Pending Batches

Pending batches complicate recovery because latest roots may have advanced
beyond confirmed roots. The sequencer must recover confirmed state first, then
handle registered-but-unconfirmed batches separately.

If a proof later succeeds, the batch becomes durable and can be committed to
local storage. If confirmation fails, the sequencer must avoid treating that
batch as finalized local state.

### 16.4 Request Durability

API acceptance is not finality. A request accepted by the sequencer may still be
in memory, in a pending batch, in a registered batch, or in a confirmed batch.

The current design should distinguish:

- accepted request,
- batched request,
- registered batch,
- proven batch,
- confirmed batch.

For production deployments, pending request persistence and client retry
semantics should be specified explicitly.

## 17. Security Model

Doxa's security model has cryptographic, contract, and operational layers.

### 17.1 Cryptographic Soundness

The protocol assumes:

- private transaction circuits are sound,
- tree transition circuits are sound,
- recursive aggregation is sound,
- BN128 wrapping is faithful,
- Groth16 verification is sound,
- generated verifier artifacts match prover artifacts.

If any circuit proves the wrong statement, the system can accept invalid state.
The final Groth16 proof is only as meaningful as the statement encoded by the
underlying circuits.

### 17.2 Leaf Binding

The main anti-equivocation property is leaf binding.

The sequencer should not be able to prove one transaction and batch different
leaves. Doxa enforces this through:

- API proof verification,
- leaf extraction from proof public inputs,
- prover-side PI consistency checks,
- SuperAggregator cross-proof constraints,
- contract commitment to tree public inputs.

This is one of the central security properties of the protocol.

### 17.3 Double-Spend Resistance

Double-spend resistance is represented by nullifier insertion.

A note or account state can be consumed only if its nullifier can be inserted
into the nullifier tree consistently. Sorting and set-style insertion make
duplicate or conflicting nullifiers detectable by the tree transition proof.

### 17.4 Deposit Safety

Pending deposits remain withdrawable until they are validated. Duplicate note
commitments are rejected. Once a bridge-tracked deposit is validated, it exits
the pending withdrawal path.

The current implementation marks tracked deposits validated during batch
registration. This should be documented clearly because registration and
confirmation are separate phases.

### 17.5 Operator Trust

The operator controls batch registration and confirmation. The operator cannot
finalize invalid roots without a proof, but it can affect liveness and ordering.

The operator can:

- choose which requests to include,
- delay batches,
- stop submitting confirmations,
- pause mutating entry points,
- rotate the operator key.

Future versions may reduce this trust through permissionless sequencing,
multi-operator sets, or escape mechanisms.

### 17.6 Artifact Integrity

Verifier artifacts are part of the security boundary.

The following must match:

- private transaction circuit,
- tree transition circuits,
- aggregation circuit,
- SuperAggregator circuit,
- BN128 wrapper artifacts,
- Groth16 proving artifacts,
- deployed Solidity verifier.

If artifacts are stale or mismatched, proof verification may fail or verify an
unexpected statement.

### 17.7 Availability

Doxa provides proof-enforced correctness, not automatic availability.

The sequencer can be unavailable. Provers can be slow. Aggregation workers can
fail. Pending requests may need retry. These are operational concerns that must
be addressed by deployment design.

## 18. Failure Modes

A professional implementation must reason about failure cases explicitly.

### 18.1 Invalid API Proof

If a private transaction proof cannot be deserialized or verified, the
sequencer rejects the request.

For private transactions, proof verification is required because the sequencer
extracts canonical leaves from public inputs.

### 18.2 Stale Local Root

If local tree roots do not match on-chain latest roots during registration
preflight, the sequencer refuses to register the batch.

The expected response is recovery or resynchronization.

### 18.3 Pending Queue Full

If all pending batch slots are occupied, registration reverts. The sequencer
must wait for confirmations or handle stalled pending batches.

### 18.4 Proof Failure

If the prover returns failure, the batch remains registered on-chain but
unconfirmed. Current handling removes the batch from the sequencer's local
pending registry after logging the failure.

Production behavior should define whether such batches are retried, abandoned,
or recovered by another operator.

### 18.5 Confirmation Revert

If `confirmBatch` reverts, the sequencer logs the failure and should not commit
the batch to durable local tree storage as confirmed.

Diagnostic comparison of prover-side and contract-side commitments should
identify whether the issue is preimage mismatch or verifier mismatch.

### 18.6 Sequencer Restart

After restart, the sequencer must reconcile local state with confirmed chain
state before building new batches. It must not blindly trust local snapshots.

## 19. Implementation Status

The current implementation consists of four Doxa components:

- Doxa client: note/account primitives and private transaction circuits.
- Doxa trees: Merkle trees, tree circuits, recursive aggregation, and Groth16
  wrapper integration.
- Doxa server: sequencer, prover service, API, tree persistence, and recovery.
- Doxa contracts: bridge contract, verifier contract, and Foundry tests.

Implemented capabilities include:

- deposit registration,
- delegated deposit registration,
- pending deposit withdrawal,
- API-driven deposit consume requests,
- API-driven private transaction requests,
- proof-based leaf extraction,
- slot-centric batch construction,
- deterministic dummy padding,
- sorted nullifier batches,
- four-tree local state mirrors,
- snapshot and WAL persistence,
- chain-authoritative recovery,
- standalone prover service,
- optional remote aggregation workers,
- SuperAggregator proof generation,
- BN128/Groth16 wrapping,
- two-phase on-chain batch lifecycle,
- local scripts for Anvil/Foundry end-to-end testing.

Known engineering notes:

- the Rust workspace currently requires nightly Rust due to the Plonky2 fork,
- Solidity tests require Foundry dependencies to be initialized,
- repository crate names should be renamed to Doxa for consistency,
- public input layout documentation should be promoted from code comments into
  this paper.

## 20. Roadmap

The next stage should focus on protocol hardening and documentation clarity.

Near-term work:

- rename legacy package identifiers to Doxa,
- finalize public input layout appendix,
- document every proof statement precisely,
- harden artifact generation and verifier synchronization,
- define pending batch retry semantics,
- define request durability semantics,
- add gas benchmarks for supported batch sizes,
- add invariant tests for registration and confirmation.

Medium-term work:

- decentralized or multi-operator sequencing,
- permissionless confirmation for registered batches,
- prover marketplace or distributed proving network,
- user exits for censorship or sequencer downtime,
- audited deployment pipeline,
- production client SDK,
- wallet integration.

Longer-term research:

- alternative settlement layers,
- recursive proof performance improvements,
- dynamic batch sizing,
- stronger data availability guarantees,
- composable private account applications.

## Appendix A: Exact Public Input Layout

This appendix captures the current implementation layout.

### A.1 Private Transaction Leaf Proof

Each private transaction leaf proof has 77 public inputs:

```text
0..2    Plonky2 lookup metadata
2       input subpool identifier
3       output subpool identifier
4       is_real
5..9    account nullifier, 4 limbs
9..13   account commitment, 4 limbs
13..45  note nullifiers, 8 notes * 4 limbs
45..77  note commitments, 8 notes * 4 limbs
```

Constants:

```text
TX_LEAF_PI_SIZE = 77
LUT_PI_COUNT    = 2
IS_REAL_OFFSET  = 4
TX_DATA_OFFSET  = 5
```

Leaf offsets relative to `TX_DATA_OFFSET`:

```text
AN offset = TX_DATA_OFFSET
AC offset = TX_DATA_OFFSET + 4
NN offset = TX_DATA_OFFSET + 8
NC offset = TX_DATA_OFFSET + 40
```

### A.2 Tree Proof Public Inputs

Tree proof public inputs reserve the first eight fields for root-level data.
Leaf data begins at:

```text
LEAF_OFFSET = 8
```

Each leaf is represented as four field elements.

For account trees:

```text
leaf(slot, limb) = PI[LEAF_OFFSET + slot * 4 + limb]
```

For note trees:

```text
leaf(noteIndex, limb) = PI[LEAF_OFFSET + noteIndex * 4 + limb]
```

### A.3 SuperAggregator Commitment

The contract computes:

```text
superPiCommitment = keccak256(
    notesCommitmentRoot
    || newNotesCommitmentRoot
    || packed(noteCommitmentsOut)
    || notesNullifierRoot
    || newNotesNullifierRoot
    || packed(noteNullifiersIn)
    || accountsCommitmentRoot
    || newAccountsCommitmentRoot
    || packed(accountCommitmentsOut)
    || accountsNullifierRoot
    || newAccountsNullifierRoot
    || packed(accountNullifiersIn)
)
```

The Groth16 verifier receives:

```text
keccakToPublicInputs(superPiCommitment)
```

which splits the 32-byte digest into eight big-endian 32-bit words.

## Appendix B: Contract Interface Summary

Core contract methods:

- `depositAndRegister(noteCommitment, maxAmount)`: escrow tokens from caller and
  create a pending deposit.
- `depositAndRegisterFor(noteCommitment, payer, maxAmount)`: escrow tokens from
  a delegated payer and create a pending deposit.
- `withdrawPendingDeposit(noteCommitment)`: withdraw a pending deposit before
  validation.
- `registerTransactionBatchUpdate(...)`: register a proposed four-tree batch
  transition and store its public-input commitment.
- `confirmBatch(batchId, proof)`: verify the SuperAggregator Groth16 proof and
  confirm the batch.
- `getDepositStatus(noteCommitment)`: read bridge-tracked deposit status.
- `getBatchDebugInfo(batchId)`: inspect stored proof commitment and derived
  public inputs.
- `verifyProofDry(superPiCommitment, proof)`: dry-run verifier logic without
  mutating batch state.

## Appendix C: Core Invariants

Doxa should preserve the following invariants:

- `noteBatchSize = accountBatchSize * 8`.
- Every registered batch has full-size leaf arrays.
- Commitment leaves preserve insertion order.
- Nullifier leaves are sorted.
- Latest roots advance at registration.
- Confirmed roots advance only after proof verification.
- A pending batch ID occupies exactly one pending slot.
- A pending slot is freed after successful confirmation.
- Bridge-tracked deposits can be validated only from `Pending`.
- Withdrawn deposits cannot be validated.
- Validated deposits cannot be withdrawn.
- Real transaction leaves equal the leaves exposed by verified transaction
  proof public inputs.
- Dummy transaction public inputs match deterministic dummy leaves.
- The Solidity public-input commitment matches the prover's SuperAggregator
  commitment.

## Appendix D: Glossary

- Account commitment: public commitment to a new private account state.
- Account nullifier: public marker that an account state has been consumed.
- Batch: fixed-size set of account slots proven together.
- Commitment tree: append-style tree of newly created private state.
- Confirmed root: root accepted after Groth16 proof verification.
- Dummy leaf: deterministic padding leaf.
- Latest root: root advanced during optimistic registration.
- Note commitment: public commitment to hidden note data.
- Note nullifier: public marker that a note has been consumed.
- Nullifier tree: sorted insertion tree of consumed state markers.
- Operator: address authorized to register and confirm batches.
- Pending batch: registered but not yet confirmed batch.
- Slot: account-level batch position containing account leaves and eight note
  leaves.
- SuperAggregator: recursive proof circuit combining four tree proofs and one
  transaction aggregation proof.

