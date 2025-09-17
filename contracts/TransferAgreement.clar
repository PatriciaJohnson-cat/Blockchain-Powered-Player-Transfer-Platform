(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-TRANSFER-FEE u101)
(define-constant ERR-INVALID-TRANSFER-DURATION u102)
(define-constant ERR-INVALID-BONUS-RATE u103)
(define-constant ERR-INVALID-VOTING-THRESHOLD u104)
(define-constant ERR-AGREEMENT-ALREADY-EXISTS u105)
(define-constant ERR-AGREEMENT-NOT-FOUND u106)
(define-constant ERR-INVALID-TIMESTAMP u107)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u108)
(define-constant ERR-INVALID-MIN-FEE u109)
(define-constant ERR-INVALID-MAX-FEE u110)
(define-constant ERR-AGREEMENT-UPDATE-NOT-ALLOWED u111)
(define-constant ERR-INVALID-UPDATE-PARAM u112)
(define-constant ERR-MAX-AGREEMENTS-EXCEEDED u113)
(define-constant ERR-INVALID-AGREEMENT-TYPE u114)
(define-constant ERR-INVALID-INTEREST-RATE u115)
(define-constant ERR-INVALID-GRACE-PERIOD u116)
(define-constant ERR-INVALID-LOCATION u117)
(define-constant ERR-INVALID-CURRENCY u118)
(define-constant ERR-INVALID-STATUS u119)

(define-data-var next-agreement-id uint u0)
(define-data-var max-agreements uint u1000)
(define-data-var creation-fee uint u1000)
(define-data-var authority-contract (optional principal) none)

(define-map agreements
  uint
  {
    player: principal,
    from-club: principal,
    to-club: principal,
    fee: uint,
    duration: uint,
    bonus-rate: uint,
    voting-threshold: uint,
    timestamp: uint,
    creator: principal,
    agreement-type: (string-utf8 50),
    interest-rate: uint,
    grace-period: uint,
    location: (string-utf8 100),
    currency: (string-utf8 20),
    status: (string-ascii 20),
    min-fee: uint,
    max-fee: uint
  }
)

(define-map agreements-by-player
  principal
  uint)

(define-map agreement-updates
  uint
  {
    update-fee: uint,
    update-duration: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-agreement (id uint))
  (map-get? agreements id)
)

(define-read-only (get-agreement-updates (id uint))
  (map-get? agreement-updates id)
)

(define-read-only (is-agreement-registered (player principal))
  (is-some (map-get? agreements-by-player player))
)

(define-private (validate-fee (fee uint))
  (if (> fee u0)
      (ok true)
      (err ERR-INVALID-TRANSFER-FEE))
)

(define-private (validate-duration (duration uint))
  (if (> duration u0)
      (ok true)
      (err ERR-INVALID-TRANSFER-DURATION))
)

(define-private (validate-bonus-rate (rate uint))
  (if (<= rate u100)
      (ok true)
      (err ERR-INVALID-BONUS-RATE))
)

(define-private (validate-voting-threshold (threshold uint))
  (if (and (> threshold u0) (<= threshold u100))
      (ok true)
      (err ERR-INVALID-VOTING-THRESHOLD))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-agreement-type (type (string-utf8 50)))
  (if (or (is-eq type "permanent") (is-eq type "loan") (is-eq type "free"))
      (ok true)
      (err ERR-INVALID-AGREEMENT-TYPE))
)

(define-private (validate-interest-rate (rate uint))
  (if (<= rate u20)
      (ok true)
      (err ERR-INVALID-INTEREST-RATE))
)

(define-private (validate-grace-period (period uint))
  (if (<= period u30)
      (ok true)
      (err ERR-INVALID-GRACE-PERIOD))
)

(define-private (validate-location (loc (string-utf8 100)))
  (if (and (> (len loc) u0) (<= (len loc) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-currency (cur (string-utf8 20)))
  (if (or (is-eq cur "STX") (is-eq cur "USD") (is-eq cur "BTC"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)

(define-private (validate-min-fee (min uint))
  (if (> min u0)
      (ok true)
      (err ERR-INVALID-MIN-FEE))
)

(define-private (validate-max-fee (max uint))
  (if (> max u0)
      (ok true)
      (err ERR-INVALID-MAX-FEE))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-agreements (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-AGREEMENTS-EXCEEDED))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-agreements new-max)
    (ok true)
  )
)

(define-public (set-creation-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set creation-fee new-fee)
    (ok true)
  )
)

(define-public (create-agreement
  (player principal)
  (from-club principal)
  (to-club principal)
  (fee uint)
  (duration uint)
  (bonus-rate uint)
  (voting-threshold uint)
  (agreement-type (string-utf8 50))
  (interest-rate uint)
  (grace-period uint)
  (location (string-utf8 100))
  (currency (string-utf8 20))
  (min-fee uint)
  (max-fee uint)
)
  (let (
        (next-id (var-get next-agreement-id))
        (current-max (var-get max-agreements))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-AGREEMENTS-EXCEEDED))
    (asserts! (is-some authority) (err ERR-AUTHORITY-NOT-VERIFIED))
    (asserts! (is-eq tx-sender (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))) (err ERR-NOT-AUTHORIZED))
    (try! (validate-fee fee))
    (try! (validate-duration duration))
    (try! (validate-bonus-rate bonus-rate))
    (try! (validate-voting-threshold voting-threshold))
    (try! (validate-agreement-type agreement-type))
    (try! (validate-interest-rate interest-rate))
    (try! (validate-grace-period grace-period))
    (try! (validate-location location))
    (try! (validate-currency currency))
    (try! (validate-min-fee min-fee))
    (try! (validate-max-fee max-fee))
    (asserts! (is-none (map-get? agreements-by-player player)) (err ERR-AGREEMENT-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get creation-fee) tx-sender authority-recipient))
    )
    (map-set agreements next-id
      {
        player: player,
        from-club: from-club,
        to-club: to-club,
        fee: fee,
        duration: duration,
        bonus-rate: bonus-rate,
        voting-threshold: voting-threshold,
        timestamp: block-height,
        creator: tx-sender,
        agreement-type: agreement-type,
        interest-rate: interest-rate,
        grace-period: grace-period,
        location: location,
        currency: currency,
        status: "pending",
        min-fee: min-fee,
        max-fee: max-fee
      }
    )
    (map-set agreements-by-player player next-id)
    (var-set next-agreement-id (+ next-id u1))
    (print { event: "agreement-created", id: next-id })
    (ok next-id)
  )
)

(define-public (update-agreement
  (agreement-id uint)
  (update-fee uint)
  (update-duration uint)
)
  (let ((agreement (map-get? agreements agreement-id)))
    (match agreement
      a
        (begin
          (asserts! (is-eq (get creator a) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-fee update-fee))
          (try! (validate-duration update-duration))
          (map-set agreements agreement-id
            {
              player: (get player a),
              from-club: (get from-club a),
              to-club: (get to-club a),
              fee: update-fee,
              duration: update-duration,
              bonus-rate: (get bonus-rate a),
              voting-threshold: (get voting-threshold a),
              timestamp: block-height,
              creator: (get creator a),
              agreement-type: (get agreement-type a),
              interest-rate: (get interest-rate a),
              grace-period: (get grace-period a),
              location: (get location a),
              currency: (get currency a),
              status: (get status a),
              min-fee: (get min-fee a),
              max-fee: (get max-fee a)
            }
          )
          (map-set agreement-updates agreement-id
            {
              update-fee: update-fee,
              update-duration: update-duration,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "agreement-updated", id: agreement-id })
          (ok true)
        )
      (err ERR-AGREEMENT-NOT-FOUND)
    )
  )
)

(define-public (sign-agreement (id uint) (signer principal))
  (let ((agreement (unwrap-panic (map-get? agreements id))))
    (asserts! (or (is-eq signer (get player agreement)) (is-eq signer (get from-club agreement)) (is-eq signer (get to-club agreement))) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-eq (get status agreement) "pending") (err ERR-AGREEMENT-UPDATE-NOT-ALLOWED))
    (map-set agreements id (merge agreement { status: "signed" }))
    (ok true)
  )
)

(define-public (complete-transfer (id uint))
  (let ((agreement (unwrap-panic (map-get? agreements id))))
    (asserts! (is-eq (get status agreement) "signed") (err ERR-INVALID-STATUS))
    (map-set agreements id (merge agreement { status: "completed" }))
    (ok true)
  )
)

(define-public (get-agreement-count)
  (ok (var-get next-agreement-id))
)

(define-public (check-agreement-existence (player principal))
  (ok (is-agreement-registered player))
)