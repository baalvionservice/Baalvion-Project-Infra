mod common;
use baal_vesting_core::config::{MAX_ALLOCATION, MAX_DURATION};
use baal_vesting_core::engine::Instruction;
use baal_vesting_core::error::VestingError as E;
use baal_vesting_core::invariants::*;
use baal_vesting_core::math::{self, Params};
use baal_vesting_core::state::{Schedule, SCHEDULE_LEN};
use common::*;
use proptest::prelude::*;

const BEN: u8 = 10;
const BEN_ATA: u8 = 11;
const EVIL: u8 = 12;
const EVIL_ATA: u8 = 13;
const SRC: u8 = 20;

/// Valid parameters across the whole accepted domain, biased toward its edges.
fn params() -> impl Strategy<Value = Params> {
    let d = prop_oneof![
        1i64..=50,
        1i64..=100_000,
        Just(94_694_400i64),
        Just(94_608_000i64),
        1i64..=MAX_DURATION
    ];
    (d, 0i64..=4_000_000_000i64).prop_flat_map(|(d, c)| {
        let lo = d as u64;
        let a = prop_oneof![
            lo..=lo.saturating_mul(4).min(MAX_ALLOCATION),
            lo..=MAX_ALLOCATION,
            Just(MAX_ALLOCATION),
            Just(lo),
            Just(lo + 1),
            Just(150_000_000_000_000_000u64).prop_filter("A>=D", move |a| *a >= lo),
        ];
        a.prop_map(move |a| Params {
            allocation: a,
            start: c,
            end: c + d,
        })
    })
}

fn probe_times(p: &Params) -> Vec<i64> {
    let d = p.end - p.start;
    vec![
        0,
        p.start - 1,
        p.start,
        p.start + 1,
        p.start + d / 2,
        p.end - 1,
        p.end,
        p.end + 1,
        p.end + d,
        i64::MAX,
    ]
    .into_iter()
    .filter(|t| *t >= 0)
    .collect()
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 2000, ..ProptestConfig::default() })]

    // I2, I5, I6 and the Option A closed forms, over the whole domain.
    #[test]
    fn vested_is_bounded_monotonic_and_ends_at_allocation(p in params(), extra in prop::collection::vec(0i64..=i64::MAX, 8)) {
        prop_assert!(math::validate(&p).is_ok());
        let mut ts = probe_times(&p);
        ts.extend(extra.iter().map(|x| p.start + (x % (p.end - p.start + 5))));
        ts.sort();
        let (d, r, rem) = (math::duration(&p).unwrap(), math::per_second(&p).unwrap(), math::remainder(&p).unwrap());
        prop_assert_eq!(r as u128 * d as u128 + rem as u128, p.allocation as u128);
        prop_assert!(r >= 1 && rem < d);
        for w in ts.windows(2) {
            check_vested_monotonic(&p, w[0], w[1]).unwrap();
        }
        for t in &ts {
            let v = math::vested(&p, *t).unwrap();
            prop_assert!(v <= p.allocation);
            if *t <= p.start { prop_assert_eq!(v, 0); }
            if *t >= p.end { prop_assert_eq!(v, p.allocation); }
            if *t > p.start && *t < p.end {
                prop_assert_eq!(v as u128, r as u128 * (*t - p.start) as u128);
                // never above the superseded ADR-006 line, gap strictly below R
                let line = p.allocation as u128 * (*t - p.start) as u128 / d as u128;
                prop_assert!(line >= v as u128 && line - (v as u128) <= rem.saturating_sub(1) as u128);
            }
        }
    }

    // I1-I10 across random interleavings of honest and hostile operations.
    #[test]
    fn simulated_runs_preserve_every_invariant(
        p in params(),
        ops in prop::collection::vec((0u8..8, 0i64..=1_000_000_000), 1..40),
        seedfill in 0u64..4,
    ) {
        let mut c = Chain::new(0);
        c.put_token(key(SRC), &AUTH, MAX_ALLOCATION);
        c.put_token(key(BEN_ATA), &key(BEN), 0);
        c.put_token(key(EVIL_ATA), &key(EVIL), 0);
        c.create(key(SRC), key(BEN), seedfill, p).unwrap();
        let s = Chain::schedule_key(&key(BEN), seedfill);
        let v = Chain::vault_key(&s);
        let frozen_bytes: Vec<u8> = c.accounts[&s].data.clone();
        let supply = c.balance(&key(SRC)) + c.balance(&v) + c.balance(&key(BEN_ATA)) + c.balance(&key(EVIL_ATA));

        let (mut prev_claimed, mut prev_now) = (0u64, 0i64);
        let mut log = vec![];
        for (op, delta) in &ops {
            let step = (*delta as u64 % (2 * (p.end - p.start) as u64 + 3)) as i64;
            match op {
                0..=2 => { c.clock = c.clock.saturating_add(step); }
                3 | 4 => { let _ = c.claim(key(BEN), seedfill, key(BEN_ATA)); }
                5 => { // attacker claims to themselves
                    let mut m = Chain::claim_metas(key(BEN), seedfill, key(EVIL_ATA));
                    m[0] = ws(key(EVIL));
                    prop_assert!(c.send_ix(&m, &Instruction::Claim).is_err());
                }
                6 => { // beneficiary signs but redirects to an attacker account
                    prop_assert_eq!(c.claim(key(BEN), seedfill, key(EVIL_ATA)), Err(E::WrongDestination));
                }
                _ => { c.send_ix(&[r(s)], &Instruction::Inspect).unwrap(); }
            }
            log.push((c.clock, c.balance(&key(BEN_ATA))));
            let st = c.schedule(&s);
            let released = p.allocation - c.balance(&v);
            check_point(&p, st.claimed, c.balance(&v), released, c.clock).unwrap();
            check_claimed_monotonic(prev_claimed, st.claimed).unwrap();
            prop_assert!(c.clock >= prev_now);
            prev_claimed = st.claimed; prev_now = c.clock;
            // I7/I10: only the beneficiary ever received anything; nobody else moved.
            prop_assert_eq!(c.balance(&key(BEN_ATA)), st.claimed);
            prop_assert_eq!(c.balance(&key(EVIL_ATA)), 0);
            let total = c.balance(&key(SRC)) + c.balance(&v) + c.balance(&key(BEN_ATA)) + c.balance(&key(EVIL_ATA));
            prop_assert_eq!(total, supply);
            // I8: every byte except `claimed` is frozen.
            let now_bytes = &c.accounts[&s].data;
            prop_assert_eq!(&now_bytes[..144], &frozen_bytes[..144]);
            prop_assert_eq!(&now_bytes[152..], &frozen_bytes[152..]);
        }
        // Repeated claim at the same instant releases nothing more.
        let before = c.balance(&key(BEN_ATA));
        let _ = c.claim(key(BEN), seedfill, key(BEN_ATA));
        let again = c.claim(key(BEN), seedfill, key(BEN_ATA));
        prop_assert_eq!(again, Err(E::NothingToClaim));
        prop_assert!(c.balance(&key(BEN_ATA)) >= before);
        // Run past the end: the beneficiary ends with exactly A, the vault with 0 (I6, I1).
        c.clock = p.end.max(c.clock) + 1;
        let _ = c.claim(key(BEN), seedfill, key(BEN_ATA));
        prop_assert_eq!(c.balance(&key(BEN_ATA)), p.allocation);
        prop_assert_eq!(c.balance(&v), 0);
        prop_assert_eq!(c.claim(key(BEN), seedfill, key(BEN_ATA)), Err(E::NothingToClaim));

        // I9 determinism: replaying the identical clock/claim script on a fresh ledger
        // yields identical balances at every step.
        let mut c2 = Chain::new(0);
        c2.put_token(key(SRC), &AUTH, MAX_ALLOCATION);
        c2.put_token(key(BEN_ATA), &key(BEN), 0);
        c2.put_token(key(EVIL_ATA), &key(EVIL), 0);
        c2.create(key(SRC), key(BEN), seedfill, p).unwrap();
        let mut replay = vec![];
        for (op, delta) in &ops {
            let step = (*delta as u64 % (2 * (p.end - p.start) as u64 + 3)) as i64;
            match op {
                0..=2 => c2.clock = c2.clock.saturating_add(step),
                3 | 4 => { let _ = c2.claim(key(BEN), seedfill, key(BEN_ATA)); }
                _ => {}
            }
            replay.push((c2.clock, c2.balance(&key(BEN_ATA))));
        }
        // Ops 5-7 never mutate state, so the ledgers agree step for step.
        prop_assert_eq!(log, replay);
    }

    // The engine and decoders never panic on arbitrary input.
    #[test]
    fn arbitrary_instruction_data_never_panics(data in prop::collection::vec(any::<u8>(), 0..80)) {
        let mut c = Chain::new(5);
        c.put_token(key(SRC), &AUTH, 1 << 50);
        let _ = c.send(&Chain::create_metas(key(SRC), key(BEN), 1), &data);
        let _ = c.send(&Chain::claim_metas(key(BEN), 1, key(BEN_ATA)), &data);
    }

    #[test]
    fn schedule_decode_never_panics_and_round_trips(bytes in prop::collection::vec(any::<u8>(), SCHEDULE_LEN)) {
        if let Ok(s) = Schedule::decode(&bytes) {
            prop_assert_eq!(s.encode().to_vec(), bytes);
            prop_assert!(math::validate(&s.params).is_ok() && s.claimed <= s.params.allocation);
        }
    }

    #[test]
    fn token_account_and_mint_parsers_never_panic(bytes in prop::collection::vec(any::<u8>(), 0..200)) {
        let _ = baal_vesting_core::token::parse_token_account(&bytes);
        let _ = baal_vesting_core::token::parse_mint(&bytes);
    }

    #[test]
    fn instruction_pack_unpack_round_trip(id in any::<u64>(), p in params()) {
        let ix = Instruction::CreateSchedule { schedule_id: id, params: p };
        prop_assert_eq!(Instruction::unpack(&ix.pack()), Ok(ix));
    }

    // Hostile account sets: random keys/owners/flags in every slot are refused with no effect.
    #[test]
    fn random_account_sets_never_move_tokens(keys in prop::collection::vec(0u8..40, 5), flags in prop::collection::vec(any::<bool>(), 10)) {
        let mut c = Chain::new(20_000);
        c.put_token(key(SRC), &AUTH, 10_000_000);
        c.put_token(key(BEN_ATA), &key(BEN), 0);
        let p = Params { allocation: 1_000_003, start: 30_000, end: 31_000 };
        c.create(key(SRC), key(BEN), 1, p).unwrap();
        c.clock = 30_500;
        let honest = Chain::claim_metas(key(BEN), 1, key(BEN_ATA));
        let metas: Vec<Meta> = (0..5).map(|i| Meta { key: if keys[i] < 4 { honest[i].key } else { key(keys[i]) }, signer: flags[i], writable: flags[i + 5] }).collect();
        let is_honest = metas.iter().zip(&honest).all(|(a, b)| a.key == b.key && a.signer == b.signer && a.writable == b.writable);
        let before = c.balance(&key(BEN_ATA));
        let res = c.send_ix(&metas, &Instruction::Claim);
        if res.is_ok() {
            // The only accepted shape is the honest one (or a superset of its privileges).
            prop_assert_eq!(metas[0].key, key(BEN));
            prop_assert!(metas[0].signer);
            prop_assert_eq!(c.balance(&key(BEN_ATA)) - before, 500_000);
            prop_assert!(is_honest || metas.iter().zip(&honest).all(|(a, b)| a.key == b.key));
        } else {
            prop_assert_eq!(c.balance(&key(BEN_ATA)), before);
        }
    }
}
