;; Pensieve synthetic flood-resilience model, version 1.0.0.
;; This is an illustrative toy model, not a forecast or calibrated policy model.
;; All simulation state uses integer hundredths so a seed gives identical results.
;; Output rows: baseline resilience, policy resilience, cumulative baseline loss,
;; cumulative policy loss, baseline investment, policy investment (six i32 values).
;; Each run has years + 1 rows, including an identical year-zero state.
(module
  (memory (export "memory") 16 16)
  (global $rng (mut i32) (i32.const 0))

  (func $random (result i32)
    (global.set $rng
      (i32.add (i32.mul (global.get $rng) (i32.const 1664525))
               (i32.const 1013904223)))
    (global.get $rng))

  (func $clamp (param $value i32) (result i32)
    (if (result i32) (i32.lt_s (local.get $value) (i32.const 0))
      (then (i32.const 0))
      (else
        (if (result i32) (i32.gt_s (local.get $value) (i32.const 10000))
          (then (i32.const 10000))
          (else (local.get $value))))))

  (func $write (param $address i32) (param $baseline i32) (param $policy i32)
               (param $baseLoss i32) (param $policyLoss i32) (param $cost i32)
    (i32.store (local.get $address) (local.get $baseline))
    (i32.store offset=4 (local.get $address) (local.get $policy))
    (i32.store offset=8 (local.get $address) (local.get $baseLoss))
    (i32.store offset=12 (local.get $address) (local.get $policyLoss))
    (i32.store offset=16 (local.get $address) (i32.const 0))
    (i32.store offset=20 (local.get $address) (local.get $cost)))

  (func (export "simulate") (param $seed i32) (param $runs i32)
                              (param $years i32) (result i32)
    (local $run i32) (local $year i32) (local $address i32)
    (local $baseline i32) (local $policy i32)
    (local $rain i32) (local $severity i32) (local $recovery i32)
    (local $baseLoss i32) (local $policyLoss i32)
    (local $baseAnnualLoss i32) (local $policyAnnualLoss i32)
    (local $cost i32) (local $annualCost i32)

    ;; Keep the exported entry point bounded even if called without its JS wrapper.
    (if (i32.or (i32.lt_s (local.get $runs) (i32.const 1))
                (i32.gt_s (local.get $runs) (i32.const 1000))) (then unreachable))
    (if (i32.or (i32.lt_s (local.get $years) (i32.const 1))
                (i32.gt_s (local.get $years) (i32.const 30))) (then unreachable))

    (local.set $run (i32.const 0))
    (local.set $address (i32.const 0))
    (loop $runs
      ;; Every run gets an independent deterministic stream. Policies share it.
      (global.set $rng
        (i32.xor (local.get $seed)
          (i32.mul (i32.add (local.get $run) (i32.const 1))
                   (i32.const -1640531535))))
      (local.set $baseline
        (i32.add (i32.const 7200) (i32.rem_u (call $random) (i32.const 1201))))
      (local.set $policy (local.get $baseline))
      (local.set $baseLoss (i32.const 0))
      (local.set $policyLoss (i32.const 0))
      (local.set $cost (i32.const 0))
      (call $write (local.get $address) (local.get $baseline) (local.get $policy)
                   (local.get $baseLoss) (local.get $policyLoss) (local.get $cost))
      (local.set $address (i32.add (local.get $address) (i32.const 24)))

      (local.set $year (i32.const 1))
      (loop $years
        ;; Synthetic annual rainfall 0..1000; vulnerability rises slowly over time.
        (local.set $rain (i32.rem_u (call $random) (i32.const 1001)))
        (local.set $severity
          (i32.sub (local.get $rain)
            (i32.sub (i32.const 620) (i32.mul (local.get $year) (i32.const 3)))))
        (if (i32.lt_s (local.get $severity) (i32.const 0))
          (then (local.set $severity (i32.const 0))))
        ;; Identical weather; flood investment reduces modeled loss by 60%.
        (local.set $baseAnnualLoss (i32.mul (local.get $severity) (i32.const 5)))
        (local.set $policyAnnualLoss (i32.mul (local.get $severity) (i32.const 2)))
        (local.set $baseLoss (i32.add (local.get $baseLoss) (local.get $baseAnnualLoss)))
        (local.set $policyLoss (i32.add (local.get $policyLoss) (local.get $policyAnnualLoss)))

        ;; Recovery is 3 points +/-1.5, using the same draw for both worlds.
        (local.set $recovery
          (i32.add (i32.const 150) (i32.rem_u (call $random) (i32.const 301))))
        ;; Policy pays 6 upfront model units plus 0.7 units each year.
        (local.set $annualCost
          (if (result i32) (i32.eq (local.get $year) (i32.const 1))
            (then (i32.const 670)) (else (i32.const 70))))
        (local.set $cost (i32.add (local.get $cost) (local.get $annualCost)))

        (local.set $baseline
          (call $clamp
            (i32.sub (i32.add (local.get $baseline) (local.get $recovery))
              (i32.div_u (i32.mul (local.get $baseAnnualLoss) (i32.const 3))
                         (i32.const 4)))))
        (local.set $policy
          (call $clamp
            (i32.sub
              (i32.sub (i32.add (local.get $policy) (local.get $recovery))
                (i32.div_u (i32.mul (local.get $policyAnnualLoss) (i32.const 3))
                           (i32.const 4)))
              (i32.div_u (local.get $annualCost) (i32.const 4)))))
        (call $write (local.get $address) (local.get $baseline) (local.get $policy)
                     (local.get $baseLoss) (local.get $policyLoss) (local.get $cost))
        (local.set $address (i32.add (local.get $address) (i32.const 24)))
        (local.set $year (i32.add (local.get $year) (i32.const 1)))
        (br_if $years (i32.le_s (local.get $year) (local.get $years))))

      (local.set $run (i32.add (local.get $run) (i32.const 1)))
      (br_if $runs (i32.lt_s (local.get $run) (local.get $runs))))
    (i32.mul (local.get $runs) (i32.add (local.get $years) (i32.const 1))))
)
