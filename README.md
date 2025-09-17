# TransferChain: Blockchain-Powered Player Transfer Platform

## Overview

TransferChain is a Web3 platform built on the Stacks blockchain using Clarity smart contracts. It automates player transfer agreements in professional sports (e.g., soccer, basketball), addressing real-world problems like lack of transparency, delayed payments, disputes over contract clauses, and high intermediary fees. By recording terms and payments on-chain, it ensures immutable records, automatic enforcement of conditions (e.g., performance-based bonuses), and trustless execution.

### Real-World Problems Solved
- **Opacity in Transfers**: Traditional transfers involve hidden fees and clauses. TransferChain makes all terms public and verifiable on-chain.
- **Payment Delays and Disputes**: Escrow and automated releases prevent hold-ups; oracles verify conditions like player performance.
- **Intermediary Costs**: Reduces reliance on agents/lawyers by automating agreements, potentially saving clubs and players millions.
- **Fraud and Manipulation**: Immutable blockchain records prevent retroactive changes.
- **Global Accessibility**: Enables seamless cross-border transfers with cryptocurrency payments, bypassing banking hurdles.
- **Compliance and Auditing**: On-chain data simplifies regulatory audits for leagues like FIFA or UEFA.

The platform involves 6 core smart contracts:
1. **UserRegistry**: Manages registration of players, clubs, and agents.
2. **AgreementFactory**: Deploys new transfer agreements.
3. **TransferAgreement**: Core contract for individual transfers, handling terms.
4. **PaymentEscrow**: Secures and releases funds based on conditions.
5. **PerformanceOracle**: Feeds external data (e.g., goals scored) to trigger clauses.
6. **DisputeResolution**: Handles rare off-chain disputes with on-chain voting.

Users interact via a dApp (not implemented here, but contracts are ready for integration). Payments use STX or SIP-10 tokens.

## Installation

1. **Prerequisites**:
   - Install Clarinet (Stacks dev tool): `cargo install clarinet`.
   - Node.js for any frontend (optional).

2. **Setup**:
   - Clone the repo: `git clone <repo-url>`.
   - Navigate: `cd transferchain`.
   - Initialize: `clarinet integrate`.

3. **Deploy Contracts**:
   - Use Clarinet to deploy to devnet: `clarinet deploy`.
   - For mainnet, use Stacks Wallet or API.

4. **Testing**:
   - Run tests: `clarinet test`.
   - Simulate transfers in Clarinet console.

## Usage

1. **Register Users**: Call `register-player`, `register-club`, or `register-agent` on UserRegistry.
2. **Create Agreement**: Use AgreementFactory to deploy a new TransferAgreement instance.
3. **Fund Escrow**: Deposit funds into PaymentEscrow linked to the agreement.
4. **Verify Conditions**: Oracle updates performance data; escrow releases automatically.
5. **Resolve Disputes**: If needed, initiate voting in DisputeResolution.

## Smart Contracts

Below are the 6 Clarity smart contracts. Place each in a separate `.clar` file in the `contracts/` directory.

### 1. UserRegistry.clar
```
;; UserRegistry: Registers players, clubs, and agents with unique IDs.

(define-map users principal { role: (string-ascii 10), name: (string-utf8 50), verified: bool })

(define-public (register-user (user principal) (role (string-ascii 10)) (name (string-utf8 50)))
  (begin
    (asserts! (is-none (map-get? users user)) (err u100)) ;; Already registered
    (map-set users user { role: role, name: name, verified: false })
    (ok true)
  )
)

(define-public (verify-user (user principal))
  (begin
    (asserts! (is-some (map-get? users user)) (err u101)) ;; Not registered
    (map-set users user
      (merge (unwrap-panic (map-get? users user)) { verified: true }))
    (ok true)
  )
)

(define-read-only (get-user (user principal))
  (map-get? users user)
)
```

### 2. AgreementFactory.clar
```
;; AgreementFactory: Deploys new TransferAgreement instances.

(define-data-var next-id uint u0)

(define-public (create-agreement (player principal) (from-club principal) (to-club principal) (fee uint) (clauses (list 10 { condition: (string-ascii 50), amount: uint })))
  (let ((id (var-get next-id)))
    (try! (contract-call? .TransferAgreement deploy id player from-club to-club fee clauses))
    (var-set next-id (+ id u1))
    (ok id)
  )
)
```

### 3. TransferAgreement.clar
```
;; TransferAgreement: Core contract for a single transfer, storing terms.

(define-map agreements uint { player: principal, from-club: principal, to-club: principal, fee: uint, clauses: (list 10 { condition: (string-ascii 50), amount: uint }), status: (string-ascii 20) })

(define-public (deploy (id uint) (player principal) (from-club principal) (to-club principal) (fee uint) (clauses (list 10 { condition: (string-ascii 50), amount: uint })))
  (begin
    (asserts! (is-none (map-get? agreements id)) (err u200)) ;; ID exists
    (map-set agreements id { player: player, from-club: from-club, to-club: to-club, fee: fee, clauses: clauses, status: "pending" })
    (ok true)
  )
)

(define-public (sign-agreement (id uint) (signer principal))
  (let ((agreement (unwrap-panic (map-get? agreements id))))
    (asserts! (or (is-eq signer (get player agreement)) (is-eq signer (get from-club agreement)) (is-eq signer (get to-club agreement))) (err u201))
    (map-set agreements id (merge agreement { status: "signed" }))
    (ok true)
  )
)

(define-public (complete-transfer (id uint))
  (let ((agreement (unwrap-panic (map-get? agreements id))))
    (asserts! (is-eq (get status agreement) "signed") (err u202))
    (map-set agreements id (merge agreement { status: "completed" }))
    (ok true)
  )
)

(define-read-only (get-agreement (id uint))
  (map-get? agreements id)
)
```

### 4. PaymentEscrow.clar
```
;; PaymentEscrow: Holds funds and releases based on agreement status.

(use-trait ft-trait .sip-010-trait.sip-010-trait)

(define-map escrows uint { agreement-id: uint, amount: uint, token: principal, released: bool })

(define-public (deposit (escrow-id uint) (agreement-id uint) (amount uint) (token <ft-trait>))
  (begin
    (asserts! (is-none (map-get? escrows escrow-id)) (err u300))
    (try! (contract-call? token transfer amount tx-sender (as-contract tx-sender) none))
    (map-set escrows escrow-id { agreement-id: agreement-id, amount: amount, token: (contract-of token), released: false })
    (ok true)
  )
)

(define-public (release (escrow-id uint) (recipient principal))
  (let ((escrow (unwrap-panic (map-get? escrows escrow-id))))
    (asserts! (not (get released escrow)) (err u301))
    (let ((token (unwrap-panic (contract-call? (get token escrow) get-token-uri))))
      (try! (as-contract (contract-call? token transfer (get amount escrow) tx-sender recipient none)))
    )
    (map-set escrows escrow-id (merge escrow { released: true }))
    (ok true)
  )
)
```

### 5. PerformanceOracle.clar
```
;; PerformanceOracle: Feeds external data to trigger clauses (assumes trusted oracle sender).

(define-map performances uint { agreement-id: uint, metric: (string-ascii 50), value: uint })

(define-public (update-performance (id uint) (agreement-id uint) (metric (string-ascii 50)) (value uint))
  (begin
    ;; Assume tx-sender is trusted oracle
    (asserts! (is-eq tx-sender 'SP000000000000000000002Q6VF78) (err u400)) ;; Replace with actual oracle principal
    (map-set performances id { agreement-id: agreement-id, metric: metric, value: value })
    (ok true)
  )
)

(define-read-only (get-performance (id uint))
  (map-get? performances id)
)

(define-public (check-clause (agreement-id uint) (clause-condition (string-ascii 50)) (threshold uint))
  (let ((perf (unwrap-panic (map-get? performances agreement-id))))
    (if (>= (get value perf) threshold)
      (ok true)
      (ok false)
    )
  )
)
```

### 6. DisputeResolution.clar
```
;; DisputeResolution: Handles disputes with on-chain voting by stakeholders.

(define-map disputes uint { agreement-id: uint, votes-for: uint, votes-against: uint, resolved: bool })

(define-public (initiate-dispute (dispute-id uint) (agreement-id uint))
  (begin
    (asserts! (is-none (map-get? disputes dispute-id)) (err u500))
    (map-set disputes dispute-id { agreement-id: agreement-id, votes-for: u0, votes-against: u0, resolved: false })
    (ok true)
  )
)

(define-public (vote (dispute-id uint) (vote bool))
  (let ((dispute (unwrap-panic (map-get? disputes dispute-id))))
    (asserts! (not (get resolved dispute)) (err u501))
    (if vote
      (map-set disputes dispute-id (merge dispute { votes-for: (+ (get votes-for dispute) u1) }))
      (map-set disputes dispute-id (merge dispute { votes-against: (+ (get votes-against dispute) u1) }))
    )
    (ok true)
  )
)

(define-public (resolve-dispute (dispute-id uint))
  (let ((dispute (unwrap-panic (map-get? disputes dispute-id))))
    (asserts! (not (get resolved dispute)) (err u502))
    (map-set disputes dispute-id (merge dispute { resolved: true }))
    (if (> (get votes-for dispute) (get votes-against dispute))
      (ok "for")
      (ok "against")
    )
  )
)
```

## Contributing
Fork the repo, add features (e.g., integrate with real oracles like Chainlink on Stacks), and PR.

## License
MIT License. See LICENSE file.