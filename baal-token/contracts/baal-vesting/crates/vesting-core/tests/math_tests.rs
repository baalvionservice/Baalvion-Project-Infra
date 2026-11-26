use baal_vesting_core::config::{MAX_ALLOCATION, MAX_DURATION};
use baal_vesting_core::error::VestingError as E;
use baal_vesting_core::math::*;

const VECTORS: &str = include_str!("../../../vectors/option-a-vectors.json");

fn p(a: u64, c: i64, e: i64) -> Params {
    Params {
        allocation: a,
        start: c,
        end: e,
    }
}
fn num(v: &serde_json::Value) -> u64 {
    v.as_str().unwrap().parse().unwrap()
}

/// Independent re-statement of Option A in u128, written from the ADR text rather than
/// from math.rs: if both agree on every probe, neither is a typo of the other.
fn reference_w(a: u128, c: i128, e: i128, t: i128) -> u128 {
    let d = e - c;
    let r = a / d as u128;
    if t <= c {
        0
    } else if t >= e {
        a
    } else {
        r * (t - c) as u128
    }
}

/// The superseded ADR-006 line, used only to bound the discrepancy.
fn reference_v(a: u128, c: i128, e: i128, t: i128) -> u128 {
    if t <= c {
        0
    } else if t >= e {
        a
    } else {
        a * (t - c) as u128 / (e - c) as u128
    }
}

#[test]
fn matches_every_frozen_golden_vector() {
    let doc: serde_json::Value = serde_json::from_str(VECTORS).unwrap();
    let a = num(&doc["allocation"]);
    let mut points = 0;
    for v in doc["vectors"].as_array().unwrap() {
        let (c, e) = (v["c"].as_i64().unwrap(), v["e"].as_i64().unwrap());
        let params = p(a, c, e);
        validate(&params).unwrap();
        assert_eq!(
            duration(&params).unwrap(),
            v["durationSeconds"].as_u64().unwrap()
        );
        assert_eq!(
            per_second(&params).unwrap(),
            num(&v["perSecond"]),
            "{}",
            v["tge"]
        );
        assert_eq!(
            remainder(&params).unwrap(),
            num(&v["remainder"]),
            "{}",
            v["tge"]
        );
        for pt in v["points"].as_array().unwrap() {
            let t = pt["at"].as_i64().unwrap();
            let got = vested(&params, t).unwrap();
            assert_eq!(got, num(&pt["w"]), "{} {}", v["tge"], pt["label"]);
            assert_eq!(
                got as u128,
                reference_w(a as u128, c as i128, e as i128, t as i128)
            );
            let legacy = reference_v(a as u128, c as i128, e as i128, t as i128);
            assert_eq!(
                legacy,
                num(&pt["v"]) as u128,
                "legacy {} {}",
                v["tge"],
                pt["label"]
            );
            assert!(legacy >= got as u128);
            points += 1;
        }
    }
    assert!(points >= 70, "expected the full frozen set, saw {points}");
}

#[test]
fn vectors_cover_both_window_lengths_and_calendar_edge_cases() {
    let doc: serde_json::Value = serde_json::from_str(VECTORS).unwrap();
    let vs = doc["vectors"].as_array().unwrap();
    let days: Vec<u64> = vs
        .iter()
        .map(|v| v["durationSeconds"].as_u64().unwrap() / 86_400)
        .collect();
    assert!(days.contains(&1095) && days.contains(&1096));
    let tges: Vec<&str> = vs.iter().map(|v| v["tge"].as_str().unwrap()).collect();
    for needle in ["2028-02-29", "2024-02-29", "2027-02-28", "-30T", "-31T"] {
        assert!(tges.iter().any(|t| t.contains(needle)), "missing {needle}");
    }
    // c, e were computed offline; the program never reads a calendar.
    for v in vs {
        let d = v["durationSeconds"].as_u64().unwrap();
        assert!(d % 86_400 == 0 || v["tge"].as_str().unwrap().contains(':'));
    }
}

#[test]
fn boundaries_c_minus_1_to_e_plus_1_on_the_reference_schedule() {
    let (c, e, a) = (
        1_822_608_000i64,
        1_917_302_400i64,
        150_000_000_000_000_000u64,
    );
    let s = p(a, c, e);
    let r = 1_584_042_984u64;
    assert_eq!(vested(&s, c - 1).unwrap(), 0);
    assert_eq!(vested(&s, c).unwrap(), 0, "no lump sum at the cliff");
    assert_eq!(vested(&s, c + 1).unwrap(), r);
    assert_eq!(vested(&s, (c + e) / 2).unwrap(), r * ((e - c) as u64 / 2));
    assert_eq!(vested(&s, e - 1).unwrap(), r * ((e - c - 1) as u64));
    assert_eq!(vested(&s, e).unwrap(), a, "remainder released exactly at e");
    assert_eq!(vested(&s, e + 1).unwrap(), a);
    assert_eq!(vested(&s, i64::MAX).unwrap(), a);
    assert_eq!(
        a - vested(&s, e - 1).unwrap(),
        r + remainder(&s).unwrap(),
        "last step is r + R"
    );
}

#[test]
fn rejects_invalid_parameters() {
    let ok = p(1_000_000, 100, 200);
    assert!(validate(&ok).is_ok());
    for bad in [
        p(0, 100, 200),                  // zero allocation
        p(MAX_ALLOCATION + 1, 100, 200), // above supply
        p(1_000_000, 100, 100),          // zero-length
        p(1_000_000, 200, 100),          // inverted
        p(1_000_000, -1, 100),           // negative start
        p(1_000_000, i64::MIN, 100),
        p(1_000_000, 0, i64::MIN),
        p(1_000_000, 100, 100 + MAX_DURATION + 1), // too long
        p(99, 100, 200),                           // r would be 0
    ] {
        assert_eq!(validate(&bad), Err(E::InvalidSchedule), "{bad:?}");
    }
    // D = 1 with A >= D is structurally valid, even at the far end of the i64 range.
    assert!(validate(&p(1_000_000, i64::MAX - 1, i64::MAX)).is_ok());
    assert_eq!(duration(&p(1, 5, 5)), Err(E::InvalidSchedule));
    assert_eq!(
        duration(&p(1, i64::MIN, i64::MAX)),
        Err(E::ArithmeticError),
        "end - start overflows i64"
    );
}

#[test]
fn negative_clock_is_an_error_not_zero() {
    assert_eq!(vested(&p(1_000_000, 100, 200), -1), Err(E::NegativeClock));
    assert_eq!(
        vested(&p(1_000_000, 100, 200), i64::MIN),
        Err(E::NegativeClock)
    );
}

#[test]
fn no_overflow_even_with_u64_max_allocation_and_extreme_windows() {
    // validate() would reject these; the arithmetic must still never wrap or panic.
    for (a, c, e) in [
        (u64::MAX, 0, 1),
        (u64::MAX, 0, 2),
        (u64::MAX, 0, i64::MAX),
        (u64::MAX, 1, i64::MAX),
        (u64::MAX, i64::MAX - 1, i64::MAX),
        (u64::MAX - 1, 12345, 12345 + 94_694_400),
    ] {
        let s = p(a, c, e);
        let d = (e - c) as u128;
        for t in [
            0,
            c,
            c.saturating_add(1),
            c.saturating_add((d / 2) as i64),
            e - 1,
            e,
            i64::MAX,
        ] {
            let got = vested(&s, t).unwrap() as u128;
            assert_eq!(got, reference_w(a as u128, c as i128, e as i128, t as i128));
            assert!(got <= a as u128);
        }
    }
}

#[test]
fn claimable_is_exact_and_never_saturates() {
    let s = p(1_000_000, 100, 200); // r = 10_000
    assert_eq!(claimable(&s, 0, 150).unwrap(), 500_000);
    assert_eq!(claimable(&s, 500_000, 150).unwrap(), 0);
    assert_eq!(
        claimable(&s, 123, 99).unwrap_err(),
        E::InvariantViolated,
        "claimed > vested is unreachable and loud"
    );
    assert_eq!(claimable(&s, 500_000, 200).unwrap(), 500_000);
    assert_eq!(claimable(&s, 1_000_000, 10_000).unwrap(), 0);
}

#[test]
fn final_remainder_is_released_exactly_at_or_after_end_and_never_before() {
    // A = 1_000_003, D = 1000 -> r = 1000, R = 3.
    let s = p(1_000_003, 0, 1000);
    assert_eq!(per_second(&s).unwrap(), 1000);
    assert_eq!(remainder(&s).unwrap(), 3);
    assert_eq!(vested(&s, 999).unwrap(), 999_000);
    assert_eq!(vested(&s, 1000).unwrap(), 1_000_003);
    assert_eq!(vested(&s, 2000).unwrap(), 1_000_003);
}

/// Exhaustive proof over a small domain: every (A, c, D, t) tuple, checking the
/// properties the security spec proves symbolically.
#[test]
fn exhaustive_small_domain_properties() {
    let mut cases = 0u64;
    for d in 1..=24i64 {
        for a in (d as u64)..=(d as u64 * 3 + 40) {
            for c in [0i64, 1, 7] {
                let s = p(a, c, c + d);
                let (r, rem) = (per_second(&s).unwrap(), remainder(&s).unwrap());
                assert_eq!(r * d as u64 + rem, a);
                assert!(rem < d as u64);
                let mut prev = 0u64;
                for t in 0..=(c + d + 3) {
                    let w = vested(&s, t).unwrap();
                    assert!(w <= a && w >= prev, "bounded and monotonic");
                    assert_eq!(
                        w as u128,
                        reference_w(a as u128, c as i128, (c + d) as i128, t as i128)
                    );
                    let v = reference_v(a as u128, c as i128, (c + d) as i128, t as i128);
                    let gap = v - w as u128;
                    if t > c && t < c + d {
                        assert_eq!(
                            gap,
                            rem as u128 * (t - c) as u128 / d as u128,
                            "V - W = floor(R*s/D)"
                        );
                    }
                    assert!(gap == 0 || gap < rem as u128);
                    prev = w;
                    cases += 1;
                }
                assert_eq!(vested(&s, c + d).unwrap(), a);
            }
        }
    }
    assert!(cases > 50_000);
}

#[test]
fn max_discrepancy_on_real_windows_matches_the_adr() {
    for (d_days, max_gap) in [(1096u64, 55_910_399u128), (1095, 17_807_999)] {
        let d = (d_days * 86_400) as i64;
        let a = 150_000_000_000_000_000u64;
        let s = p(a, 1_000_000, 1_000_000 + d);
        let t = 1_000_000 + d - 1;
        let gap = reference_v(a as u128, 1_000_000, (1_000_000 + d) as i128, t as i128)
            - vested(&s, t).unwrap() as u128;
        assert_eq!(gap, max_gap);
    }
}
