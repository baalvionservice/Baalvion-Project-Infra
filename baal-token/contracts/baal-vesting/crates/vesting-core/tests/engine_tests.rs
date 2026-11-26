mod common;
use baal_vesting_core::config::MINT_DECIMALS;
use baal_vesting_core::engine::{self, Instruction};
use baal_vesting_core::error::VestingError as E;
use baal_vesting_core::math::{self, Params};
use baal_vesting_core::token::{SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID};
use common::*;

const A: u64 = 1_000_003; // r = 1000, R = 3 over D = 1000
const C: i64 = 10_000;
const E_: i64 = 11_000;
const P: Params = Params {
    allocation: A,
    start: C,
    end: E_,
};
const BEN: u8 = 10;
const BEN_ATA: u8 = 11;
const SRC: u8 = 20;

fn world() -> Chain {
    let mut c = Chain::new(5_000);
    c.put_token(key(SRC), &AUTH, 10_000_000);
    c.put_token(key(BEN_ATA), &key(BEN), 0);
    c
}

fn funded() -> (Chain, Pubkey, Pubkey) {
    let mut c = world();
    c.create(key(SRC), key(BEN), 1, P).unwrap();
    let s = Chain::schedule_key(&key(BEN), 1);
    let v = Chain::vault_key(&s);
    (c, s, v)
}
use baal_vesting_core::Pubkey;

// ---------- creation ----------

#[test]
fn create_funds_vault_exactly_and_records_immutable_parameters() {
    let (c, s, v) = funded();
    assert_eq!(c.balance(&v), A);
    assert_eq!(c.balance(&key(SRC)), 10_000_000 - A);
    let t = c.token(&v);
    assert_eq!(
        (t.owner, t.mint, t.has_delegate, t.has_close_authority),
        (s, MINT, false, false)
    );
    let st = c.schedule(&s);
    assert_eq!(
        (st.beneficiary, st.params, st.claimed, st.vault),
        (key(BEN), P, 0, v)
    );
    assert_eq!(c.accounts[&s].owner, PROGRAM);
}

#[test]
fn only_the_creation_authority_can_create() {
    let mut c = world();
    let mut m = Chain::create_metas(key(SRC), key(BEN), 1);
    m[0].signer = false;
    let ix = Instruction::CreateSchedule {
        schedule_id: 1,
        params: P,
    };
    assert_eq!(c.send_ix(&m, &ix), Err(E::MissingSigner));
    // A different signer in the authority slot, even owning the source account.
    let mut c = world();
    let imposter = key(77);
    c.put(imposter, SYSTEM_PROGRAM_ID, vec![]);
    c.accounts.get_mut(&imposter).unwrap().lamports = 1 << 40;
    c.put_token(key(78), &imposter, 10_000_000);
    let mut m = Chain::create_metas(key(78), key(BEN), 1);
    m[0] = ws(imposter);
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAuthority));
    assert!(!c.accounts.contains_key(&Chain::schedule_key(&key(BEN), 1)));
}

#[test]
fn create_rejects_every_malformed_parameter_set() {
    for (n, p) in [
        Params { allocation: 0, ..P },
        Params { end: C, ..P },
        Params { end: C - 1, ..P },
        Params { start: -5, ..P },
        Params { start: 4_999, ..P }, // start in the past (clock = 5_000)
        Params {
            allocation: 999,
            ..P
        }, // r = 0
    ]
    .into_iter()
    .enumerate()
    {
        let mut c = world();
        assert_eq!(
            c.create(key(SRC), key(BEN), 1, p),
            Err(E::InvalidSchedule),
            "case {n}"
        );
        assert_eq!(c.balance(&key(SRC)), 10_000_000);
    }
}

#[test]
fn start_equal_to_now_is_allowed_and_negative_clock_is_refused() {
    let mut c = world();
    c.clock = C;
    c.create(key(SRC), key(BEN), 1, P).unwrap();
    let mut c = world();
    c.clock = -1;
    assert_eq!(c.create(key(SRC), key(BEN), 1, P), Err(E::NegativeClock));
}

#[test]
fn a_schedule_id_can_never_be_created_twice() {
    let (mut c, s, _) = funded();
    let before = c.accounts[&s].data.clone();
    assert_eq!(c.create(key(SRC), key(BEN), 1, P), Err(E::AccountNotEmpty));
    assert_eq!(
        c.create(
            key(SRC),
            key(BEN),
            1,
            Params {
                allocation: 5_000_003,
                ..P
            }
        ),
        Err(E::AccountNotEmpty)
    );
    assert_eq!(c.accounts[&s].data, before);
}

#[test]
fn create_checks_mint_and_token_accounts() {
    // wrong mint account supplied
    let mut c = world();
    c.put(
        key(50),
        TOKEN_PROGRAM_ID,
        mint_bytes(false, false, MINT_DECIMALS, true),
    );
    let mut m = Chain::create_metas(key(SRC), key(BEN), 1);
    m[5] = r(key(50));
    let ix = Instruction::CreateSchedule {
        schedule_id: 1,
        params: P,
    };
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongMint));
    // mint still has mint authority / freeze authority / wrong decimals / uninitialized
    for (bytes, err) in [
        (
            mint_bytes(true, false, MINT_DECIMALS, true),
            E::MintNotFinal,
        ),
        (
            mint_bytes(false, true, MINT_DECIMALS, true),
            E::MintNotFinal,
        ),
        (mint_bytes(false, false, 6, true), E::WrongMint),
        (mint_bytes(false, false, MINT_DECIMALS, false), E::WrongMint),
    ] {
        let mut c = world();
        c.put(MINT, TOKEN_PROGRAM_ID, bytes);
        assert_eq!(c.create(key(SRC), key(BEN), 1, P), Err(err));
    }
    // mint owned by another program
    let mut c = world();
    c.put(MINT, key(99), mint_bytes(false, false, MINT_DECIMALS, true));
    assert_eq!(
        c.create(key(SRC), key(BEN), 1, P),
        Err(E::WrongAccountOwner)
    );
    // source belongs to someone else, wrong mint, frozen, short balance, not token-owned
    let mut c = world();
    c.put_token(key(60), &key(61), 10_000_000);
    assert_eq!(c.create(key(60), key(BEN), 1, P), Err(E::WrongAddress));
    c.put(
        key(62),
        TOKEN_PROGRAM_ID,
        token_account_bytes(&key(9), &AUTH, 10_000_000, 1),
    );
    assert_eq!(c.create(key(62), key(BEN), 1, P), Err(E::WrongAddress));
    c.put(
        key(63),
        TOKEN_PROGRAM_ID,
        token_account_bytes(&MINT, &AUTH, 10_000_000, 2),
    );
    assert_eq!(
        c.create(key(63), key(BEN), 1, P),
        Err(E::BadTokenAccountState)
    );
    c.put_token(key(64), &AUTH, A - 1);
    assert_eq!(
        c.create(key(64), key(BEN), 1, P),
        Err(E::InsufficientSource)
    );
    c.put(
        key(65),
        key(99),
        token_account_bytes(&MINT, &AUTH, 10_000_000, 1),
    );
    assert_eq!(c.create(key(65), key(BEN), 1, P), Err(E::WrongAccountOwner));
}

#[test]
fn create_rejects_substituted_programs_and_addresses() {
    let ix = Instruction::CreateSchedule {
        schedule_id: 1,
        params: P,
    };
    let base = Chain::create_metas(key(SRC), key(BEN), 1);
    // fake token program
    let mut c = world();
    let mut m = base.clone();
    m[6] = r(key(66));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongProgram));
    // fake system program
    let mut m = base.clone();
    m[7] = r(key(67));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongProgram));
    // schedule address not derived from (mint, beneficiary, id)
    let mut m = base.clone();
    m[3] = w(key(68));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAddress));
    // wrong id for the address
    assert_eq!(
        c.send_ix(
            &base,
            &Instruction::CreateSchedule {
                schedule_id: 2,
                params: P
            }
        ),
        Err(E::WrongAddress)
    );
    // vault not derived from the schedule
    let mut m = base.clone();
    m[4] = w(key(69));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAddress));
    // aliasing: source == vault, source == schedule
    let mut m = base.clone();
    m[1] = w(m[4].key);
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAddress));
    // wrong account count / trailing instruction data
    assert_eq!(c.send_ix(&base[..7], &ix), Err(E::InvalidInstruction));
    let mut bytes = ix.pack();
    bytes.push(0);
    assert_eq!(c.send(&base, &bytes), Err(E::InvalidInstruction));
    // read-only schedule or vault
    let mut m = base.clone();
    m[3].writable = false;
    assert_eq!(c.send_ix(&m, &ix), Err(E::NotWritable));
    // beneficiary cannot be the zero key or the program id
    for bad in [[0u8; 32], PROGRAM] {
        let mut c = world();
        assert_eq!(c.create(key(SRC), bad, 1, P), Err(E::WrongBeneficiary));
    }
}

#[test]
fn prefunded_pda_cannot_block_creation() {
    let mut c = world();
    let s = Chain::schedule_key(&key(BEN), 1);
    let v = Chain::vault_key(&s);
    for k in [s, v] {
        c.accounts.insert(
            k,
            Account {
                owner: SYSTEM_PROGRAM_ID,
                lamports: 5,
                data: vec![],
            },
        );
    }
    c.create(key(SRC), key(BEN), 1, P).unwrap();
}

#[test]
fn an_account_with_data_at_the_schedule_address_is_not_overwritten() {
    let mut c = world();
    let s = Chain::schedule_key(&key(BEN), 1);
    c.put(s, SYSTEM_PROGRAM_ID, vec![1]);
    assert_eq!(c.create(key(SRC), key(BEN), 1, P), Err(E::AccountNotEmpty));
}

// ---------- claiming ----------

#[test]
fn nothing_is_claimable_before_or_at_the_cliff() {
    let (mut c, _, v) = funded();
    for t in [0, C - 1, C] {
        c.clock = t;
        assert_eq!(
            c.claim(key(BEN), 1, key(BEN_ATA)),
            Err(E::NothingToClaim),
            "t={t}"
        );
    }
    assert_eq!(c.balance(&v), A);
}

#[test]
fn claim_releases_exactly_vested_minus_claimed_and_repeats_release_nothing() {
    let (mut c, s, v) = funded();
    c.clock = C + 1;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    assert_eq!(c.balance(&key(BEN_ATA)), 1000);
    assert_eq!(c.schedule(&s).claimed, 1000);
    // Same second again: nothing, state untouched.
    let snapshot = c.accounts.clone();
    assert_eq!(c.claim(key(BEN), 1, key(BEN_ATA)), Err(E::NothingToClaim));
    for k in [s, v, key(BEN_ATA)] {
        assert_eq!(c.accounts[&k].data, snapshot[&k].data);
    }
    c.clock = C + 500;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    assert_eq!(c.balance(&key(BEN_ATA)), 500_000);
    assert_eq!(c.balance(&v), A - 500_000);
}

#[test]
fn final_remainder_is_paid_at_end_and_the_vault_drains_to_zero() {
    let (mut c, s, v) = funded();
    c.clock = E_ - 1;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    assert_eq!(c.balance(&key(BEN_ATA)), 999_000);
    assert_eq!(c.balance(&v), 1_003);
    c.clock = E_;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    assert_eq!(c.balance(&key(BEN_ATA)), A);
    assert_eq!(c.balance(&v), 0);
    assert_eq!(c.schedule(&s).claimed, A);
    c.clock = E_ + 10_000_000;
    assert_eq!(c.claim(key(BEN), 1, key(BEN_ATA)), Err(E::NothingToClaim));
}

#[test]
fn a_late_first_claim_pays_the_whole_allocation_once() {
    let (mut c, _, v) = funded();
    c.clock = E_ + 999;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    assert_eq!((c.balance(&key(BEN_ATA)), c.balance(&v)), (A, 0));
}

#[test]
fn only_the_beneficiary_can_claim() {
    let (mut c, s, v) = funded();
    c.clock = C + 100;
    let attacker = key(88);
    c.put_token(key(89), &attacker, 0);
    // attacker signs, pays themselves
    let mut m = Chain::claim_metas(key(BEN), 1, key(89));
    m[0] = ws(attacker);
    assert_eq!(c.send_ix(&m, &Instruction::Claim), Err(E::WrongBeneficiary));
    // beneficiary does not sign (e.g. a relayer submits it)
    let mut m = Chain::claim_metas(key(BEN), 1, key(BEN_ATA));
    m[0].signer = false;
    assert_eq!(c.send_ix(&m, &Instruction::Claim), Err(E::MissingSigner));
    // beneficiary signs but names the attacker's token account
    assert_eq!(c.claim(key(BEN), 1, key(89)), Err(E::WrongDestination));
    assert_eq!(c.balance(&v), A);
    assert_eq!(c.schedule(&s).claimed, 0);
    // the creation authority has no claim power either
    let mut m = Chain::claim_metas(key(BEN), 1, key(BEN_ATA));
    m[0] = ws(AUTH);
    assert_eq!(c.send_ix(&m, &Instruction::Claim), Err(E::WrongBeneficiary));
}

#[test]
fn claim_rejects_substituted_accounts() {
    let (mut c, s, v) = funded();
    c.create(key(SRC), key(BEN), 2, P).unwrap();
    c.clock = C + 100;
    let ix = Instruction::Claim;
    let base = Chain::claim_metas(key(BEN), 1, key(BEN_ATA));
    // another schedule's vault
    let v2 = Chain::vault_key(&Chain::schedule_key(&key(BEN), 2));
    let mut m = base.clone();
    m[2] = w(v2);
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAddress));
    // an attacker-made token account standing in for the vault, even if it looks right
    c.put(
        key(90),
        TOKEN_PROGRAM_ID,
        token_account_bytes(&MINT, &s, A, 1),
    );
    let mut m = base.clone();
    m[2] = w(key(90));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAddress));
    // forged schedule account owned by the attacker program with valid-looking bytes
    let forged = c.accounts[&s].data.clone();
    c.put(key(91), key(99), forged.clone());
    let mut m = base.clone();
    m[1] = w(key(91));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAccountOwner));
    // same bytes owned by this program but at the wrong address
    c.put(key(92), PROGRAM, forged);
    let mut m = base.clone();
    m[1] = w(key(92));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongAddress));
    // fake token program, read-only accounts, destination aliasing the vault
    let mut m = base.clone();
    m[4] = r(key(66));
    assert_eq!(c.send_ix(&m, &ix), Err(E::WrongProgram));
    for i in [1, 2, 3] {
        let mut m = base.clone();
        m[i].writable = false;
        assert_eq!(c.send_ix(&m, &ix), Err(E::NotWritable));
    }
    let mut m = base.clone();
    m[3] = w(v);
    assert_eq!(
        c.send_ix(&m, &ix),
        Err(E::WrongAddress),
        "destination aliasing the vault"
    );
    // destination in a different mint, frozen, or token-program-foreign
    c.put(
        key(93),
        TOKEN_PROGRAM_ID,
        token_account_bytes(&key(9), &key(BEN), 0, 1),
    );
    assert_eq!(c.claim(key(BEN), 1, key(93)), Err(E::WrongDestination));
    c.put(
        key(94),
        TOKEN_PROGRAM_ID,
        token_account_bytes(&MINT, &key(BEN), 0, 2),
    );
    assert_eq!(c.claim(key(BEN), 1, key(94)), Err(E::BadTokenAccountState));
    c.put(
        key(95),
        key(99),
        token_account_bytes(&MINT, &key(BEN), 0, 1),
    );
    assert_eq!(c.claim(key(BEN), 1, key(95)), Err(E::WrongAccountOwner));
    // nothing moved through any of that
    assert_eq!(c.balance(&v), A);
    assert_eq!(c.schedule(&s).claimed, 0);
}

#[test]
fn malformed_schedule_bytes_are_rejected_before_any_effect() {
    let (mut c, s, v) = funded();
    c.clock = C + 100;
    let good = c.accounts[&s].data.clone();
    type Mutation = (&'static str, Box<dyn Fn(&mut Vec<u8>)>);
    let mutations: Vec<Mutation> = vec![
        ("short", Box::new(|d| d.truncate(223))),
        ("long", Box::new(|d| d.push(0))),
        ("bad discriminator", Box::new(|d| d[0] ^= 1)),
        ("bad version", Box::new(|d| d[8] = 2)),
        ("reserved nonzero (low)", Box::new(|d| d[12] = 1)),
        ("reserved nonzero (high)", Box::new(|d| d[223] = 1)),
        (
            "claimed > allocation",
            Box::new(|d| d[144..152].copy_from_slice(&u64::MAX.to_le_bytes())),
        ),
        (
            "end <= start",
            Box::new(|d| d[136..144].copy_from_slice(&0i64.to_le_bytes())),
        ),
        (
            "allocation zero",
            Box::new(|d| d[120..128].copy_from_slice(&0u64.to_le_bytes())),
        ),
        (
            "negative start",
            Box::new(|d| d[128..136].copy_from_slice(&(-1i64).to_le_bytes())),
        ),
    ];
    for (name, f) in mutations {
        let mut bad = good.clone();
        f(&mut bad);
        c.accounts.get_mut(&s).unwrap().data = bad;
        assert!(c.claim(key(BEN), 1, key(BEN_ATA)).is_err(), "{name}");
        assert_eq!(c.balance(&v), A, "{name}");
    }
}

#[test]
fn a_tampered_beneficiary_or_vault_field_fails_address_verification() {
    // Even a program-owned account with a self-consistent but different beneficiary does
    // not verify: the schedule's own address is derived from the beneficiary.
    let (mut c, s, _) = funded();
    c.clock = C + 100;
    let mut d = c.accounts[&s].data.clone();
    d[16..48].copy_from_slice(&key(88));
    c.accounts.get_mut(&s).unwrap().data = d;
    let mut m = Chain::claim_metas(key(BEN), 1, key(BEN_ATA));
    m[0] = ws(key(88));
    c.put_token(key(89), &key(88), 0);
    m[3] = w(key(89));
    assert_eq!(c.send_ix(&m, &Instruction::Claim), Err(E::WrongAddress));
}

#[test]
fn donations_to_the_vault_do_not_change_accounting() {
    let (mut c, _, v) = funded();
    c.accounts.get_mut(&v).unwrap().data[64..72].copy_from_slice(&(A + 777).to_le_bytes());
    c.clock = C + 10;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    assert_eq!(
        c.balance(&key(BEN_ATA)),
        10_000,
        "pays by schedule, not by vault balance"
    );
}

#[test]
fn an_underfunded_vault_fails_closed_and_is_not_partially_paid() {
    let (mut c, s, v) = funded();
    c.accounts.get_mut(&v).unwrap().data[64..72].copy_from_slice(&5u64.to_le_bytes());
    c.clock = C + 10;
    assert_eq!(
        c.claim(key(BEN), 1, key(BEN_ATA)),
        Err(E::BadTokenAccountState)
    );
    assert_eq!(c.schedule(&s).claimed, 0);
}

#[test]
fn schedules_are_independent() {
    let mut c = world();
    c.put_token(key(12), &key(13), 0);
    c.create(key(SRC), key(BEN), 1, P).unwrap();
    c.create(
        key(SRC),
        key(BEN),
        2,
        Params {
            allocation: 2_000_006,
            ..P
        },
    )
    .unwrap();
    c.create(
        key(SRC),
        key(13),
        1,
        Params {
            start: 20_000,
            end: 22_000,
            ..P
        },
    )
    .unwrap();
    let vaults: Vec<Pubkey> = [(BEN, 1), (BEN, 2), (13, 1)]
        .iter()
        .map(|(b, i)| Chain::vault_key(&Chain::schedule_key(&key(*b), *i)))
        .collect();
    assert_eq!(
        vaults
            .iter()
            .collect::<std::collections::HashSet<_>>()
            .len(),
        3
    );
    c.clock = C + 100;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    assert_eq!(c.balance(&vaults[0]), A - 100_000);
    assert_eq!(c.balance(&vaults[1]), 2_000_006);
    assert_eq!(c.balance(&vaults[2]), A);
    assert_eq!(c.claim(key(13), 1, key(12)), Err(E::NothingToClaim));
    c.claim(key(BEN), 2, key(BEN_ATA)).unwrap();
    assert_eq!(c.balance(&key(BEN_ATA)), 100_000 + 200_000);
    assert_eq!(
        c.schedule(&Chain::schedule_key(&key(BEN), 1)).claimed,
        100_000
    );
}

#[test]
fn claims_are_all_or_nothing_when_the_token_program_fails() {
    let (mut c, s, v) = funded();
    c.clock = C + 100;
    // Freeze the vault after creation: the token transfer fails and the whole tx reverts,
    // including the `claimed` update.
    c.accounts.get_mut(&v).unwrap().data[108] = 2;
    assert!(c.claim(key(BEN), 1, key(BEN_ATA)).is_err());
    assert_eq!(c.schedule(&s).claimed, 0);
}

// ---------- read-only inspection ----------

#[test]
fn inspect_reports_state_without_modifying_anything() {
    let (mut c, s, _) = funded();
    c.clock = C + 100;
    c.claim(key(BEN), 1, key(BEN_ATA)).unwrap();
    c.clock = C + 300;
    let before = c.accounts.clone();
    c.send_ix(&[r(s)], &Instruction::Inspect).unwrap();
    let d = &c.return_data;
    let u = |i: usize| u64::from_le_bytes(d[i * 8..i * 8 + 8].try_into().unwrap());
    assert_eq!(d.len(), 56);
    assert_eq!((u(0), u(1), u(2), u(3)), (300_000, 100_000, 200_000, A));
    assert_eq!((u(4) as i64, u(5) as i64, u(6) as i64), (C, E_, C + 300));
    for (k, a) in &before {
        assert_eq!(c.accounts[k].data, a.data);
        assert_eq!(c.accounts[k].lamports, a.lamports);
    }
    // wrong owner / extra accounts rejected
    c.put(key(95), key(99), c.accounts[&s].data.clone());
    assert_eq!(
        c.send_ix(&[r(key(95))], &Instruction::Inspect),
        Err(E::WrongAccountOwner)
    );
    assert_eq!(
        c.send_ix(&[r(s), r(s)], &Instruction::Inspect),
        Err(E::InvalidInstruction)
    );
}

// ---------- instruction decoding ----------

#[test]
fn unknown_or_malformed_instruction_data_is_rejected() {
    let mut c = world();
    for d in [
        &[][..],
        &[3],
        &[255],
        &[1, 0],
        &[2, 0],
        &[0],
        &[0; 32],
        &[0; 34],
    ] {
        assert_eq!(c.send(&[], d), Err(E::InvalidInstruction), "{d:?}");
    }
    let ix = Instruction::CreateSchedule {
        schedule_id: 9,
        params: P,
    };
    assert_eq!(Instruction::unpack(&ix.pack()).unwrap(), ix);
}

#[test]
fn schedule_addresses_never_collide_across_ids_beneficiaries_and_roles() {
    let mut seen = std::collections::HashSet::new();
    for b in 1..30u8 {
        for id in [0u64, 1, 2, u64::MAX] {
            let s = Chain::schedule_key(&key(b), id);
            assert!(seen.insert(s));
            assert!(seen.insert(Chain::vault_key(&s)));
        }
    }
    let _ = (math::vested, engine::SEED_VAULT);
}

#[test]
fn unexpected_token_program_behaviour_is_detected_and_reverted() {
    // A token program that skims a fee (Token-2022 TransferFee style) must never leave
    // the accounting out of step with the vault.
    let mut c = world();
    c.transfer_fee = 1;
    assert_eq!(
        c.create(key(SRC), key(BEN), 1, P),
        Err(E::BadTokenAccountState)
    );
    assert!(!c.accounts.contains_key(&Chain::schedule_key(&key(BEN), 1)));
    let (mut c, s, v) = funded();
    c.clock = C + 100;
    c.transfer_fee = 1;
    assert_eq!(
        c.claim(key(BEN), 1, key(BEN_ATA)),
        Err(E::InvariantViolated)
    );
    assert_eq!((c.schedule(&s).claimed, c.balance(&v)), (0, A));
}

#[test]
fn schedule_decode_rejects_claimed_above_allocation_directly() {
    use baal_vesting_core::state::Schedule;
    let (c, s, _) = funded();
    let mut d = c.accounts[&s].data.clone();
    assert!(Schedule::decode(&d).is_ok());
    d[144..152].copy_from_slice(&(A + 1).to_le_bytes());
    assert_eq!(Schedule::decode(&d), Err(E::MalformedAccount));
    d[144..152].copy_from_slice(&A.to_le_bytes());
    assert!(
        Schedule::decode(&d).is_ok(),
        "claimed == allocation is a valid, fully claimed schedule"
    );
}
