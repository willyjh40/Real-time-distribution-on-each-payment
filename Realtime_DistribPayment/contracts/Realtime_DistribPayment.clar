;; Real-time Payment Distribution Contract
;; Distributes payments to multiple recipients instantly on each transaction

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-invalid-share (err u101))
(define-constant err-recipient-exists (err u102))
(define-constant err-recipient-not-found (err u103))
(define-constant err-no-recipients (err u104))
(define-constant err-shares-mismatch (err u105))
(define-constant err-insufficient-amount (err u106))
(define-constant err-distribution-failed (err u107))

;; Data Variables
(define-data-var total-shares uint u0)
(define-data-var recipient-count uint u0)

;; Data Maps
(define-map recipients 
    principal 
    {
        share: uint,
        total-received: uint,
        active: bool
    }
)

(define-map recipient-list uint principal)

;; Read-only functions
(define-read-only (get-recipient-info (recipient principal))
    (map-get? recipients recipient)
)

(define-read-only (get-total-shares)
    (var-get total-shares)
)

(define-read-only (get-recipient-count)
    (var-get recipient-count)
)

(define-read-only (get-recipient-by-index (index uint))
    (map-get? recipient-list index)
)

(define-read-only (calculate-share-amount (total-amount uint) (recipient-share uint))
    (/ (* total-amount recipient-share) (var-get total-shares))
)

;; Administrative functions
(define-public (add-recipient (recipient principal) (share uint))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (asserts! (> share u0) err-invalid-share)
        (asserts! (is-none (map-get? recipients recipient)) err-recipient-exists)
        
        (map-set recipients recipient {
            share: share,
            total-received: u0,
            active: true
        })
        
        (map-set recipient-list (var-get recipient-count) recipient)
        (var-set recipient-count (+ (var-get recipient-count) u1))
        (var-set total-shares (+ (var-get total-shares) share))
        
        (ok true)
    )
)

(define-public (update-recipient-share (recipient principal) (new-share uint))
    (let
        (
            (recipient-data (unwrap! (map-get? recipients recipient) err-recipient-not-found))
            (old-share (get share recipient-data))
        )
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (asserts! (> new-share u0) err-invalid-share)
        
        (map-set recipients recipient (merge recipient-data { share: new-share }))
        (var-set total-shares (- (+ (var-get total-shares) new-share) old-share))
        
        (ok true)
    )
)

(define-public (remove-recipient (recipient principal))
    (let
        (
            (recipient-data (unwrap! (map-get? recipients recipient) err-recipient-not-found))
            (recipient-share (get share recipient-data))
        )
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        
        (map-set recipients recipient (merge recipient-data { active: false }))
        (var-set total-shares (- (var-get total-shares) recipient-share))
        
        (ok true)
    )
)

;; Internal transfer helper
(define-private (transfer-to-recipient (recipient principal) (amount uint))
    (stx-transfer? amount tx-sender recipient)
)

;; Single recipient distribution
(define-private (distribute-to-one (index uint) (total-amount uint))
    (let
        (
            (recipient-principal (map-get? recipient-list index))
        )
        (match recipient-principal
            recipient
            (let
                (
                    (recipient-data (map-get? recipients recipient))
                )
                (match recipient-data
                    data
                    (if (get active data)
                        (let
                            (
                                (recipient-share (get share data))
                                (share-amount (calculate-share-amount total-amount recipient-share))
                            )
                            (if (> share-amount u0)
                                (begin
                                    (unwrap! (transfer-to-recipient recipient share-amount) err-distribution-failed)
                                    (map-set recipients recipient 
                                        (merge data { 
                                            total-received: (+ (get total-received data) share-amount) 
                                        })
                                    )
                                    (ok true)
                                )
                                (ok true)
                            )
                        )
                        (ok true)
                    )
                    (ok true)
                )
            )
            (ok true)
        )
    )
)

;; Public payment function - accepts payment and distributes immediately
(define-public (make-payment (amount uint))
    (begin
        (asserts! (> amount u0) err-insufficient-amount)
        (asserts! (> (var-get recipient-count) u0) err-no-recipients)
        (asserts! (> (var-get total-shares) u0) err-shares-mismatch)
        
        ;; Transfer from sender to contract first
        (try! (stx-transfer? amount tx-sender (as-contract tx-sender)))
        
        ;; Distribute to all recipients using fold
        (as-contract (fold distribute-to-all-helper 
            (list u0 u1 u2 u3 u4 u5 u6 u7 u8 u9) 
            {amount: amount, success: true}
        ))
        
        (ok true)
    )
)

;; Fold helper for distribution
(define-private (distribute-to-all-helper (index uint) (state {amount: uint, success: bool}))
    (if (and (get success state) (< index (var-get recipient-count)))
        (match (distribute-to-one index (get amount state))
            success {amount: (get amount state), success: true}
            error {amount: (get amount state), success: false}
        )
        state
    )
)

;; Batch add recipients for initial setup
(define-public (batch-add-recipients (recipient-shares (list 10 {recipient: principal, share: uint})))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (ok (map add-recipient-internal recipient-shares))
    )
)

(define-private (add-recipient-internal (recipient-data {recipient: principal, share: uint}))
    (let
        (
            (recipient (get recipient recipient-data))
            (share (get share recipient-data))
        )
        (if (and (> share u0) (is-none (map-get? recipients recipient)))
            (begin
                (map-set recipients recipient {
                    share: share,
                    total-received: u0,
                    active: true
                })
                (map-set recipient-list (var-get recipient-count) recipient)
                (var-set recipient-count (+ (var-get recipient-count) u1))
                (var-set total-shares (+ (var-get total-shares) share))
                true
            )
            false
        )
    )
)