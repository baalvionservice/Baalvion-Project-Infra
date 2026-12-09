//! Simulated ledger: just enough of the system and classic SPL Token programs to run the
//! real `engine::process` against real account bytes. Mirrors runtime rules the engine
//! relies on (signer/writable enforcement, ownership, token semantics, atomic revert).
#![allow(dead_code)]

use baal_vesting_core::config::{Config, MINT_DECIMALS};
use baal_vesting_core::engine::{self, AccountView, Host, Instruction};
use baal_vesting_core::error::VestingError as E;
use baal_vesting_core::math::Params;
use baal_vesting_core::state::Schedule;
use baal_vesting_core::token::{SYSTEM_PROGRAM_ID, TOKEN_ACCOUNT_LEN, TOKEN_PROGRAM_ID};
use baal_vesting_core::Pubkey;
use std::collections::HashMap;

pub const PROGRAM: Pubkey = [3; 32];
pub const MINT: Pubkey = [1; 32];
pub const AUTH: Pubkey = [2; 32];
pub const CFG: Config = Config {
    mint: MINT,
    creation_authority: AUTH,
};
pub const RENT_PER_BYTE: u64 = 7;

pub fn key(n: u8) -> Pubkey {
    [n; 32]
}

fn mix(seeds: &[&[u8]], program: &Pubkey) -> Pubkey {
    let mut out = [0u8; 32];
    let mut lanes = [
        0xcbf29ce484222325u64,
        0x84222325cbf29ce4,
        0x1234567890abcdef,
        0xfedcba0987654321,
    ];
    let mut feed = |bytes: &[u8]| {
        for (i, b) in bytes.iter().enumerate() {
            let l = i % 4;
            lanes[l] = (lanes[l] ^ *b as u64)
                .wrapping_mul(0x100000001b3)
                .rotate_left(7);
            lanes[(l + 1) % 4] ^= lanes[l];
        }
    };
    for s in seeds {
        feed(&(s.len() as u32).to_le_bytes());
        feed(s);
    }
    feed(program);
    for (i, l) in lanes.iter().enumerate() {
        out[i * 8..i * 8 + 8].copy_from_slice(&l.to_le_bytes());
    }
    out
}

/// Stand-in for create_program_address: one quarter of hashes count as "on curve".
pub fn sim_create_pda(seeds: &[&[u8]], program: &Pubkey) -> Option<Pubkey> {
    let h = mix(seeds, program);
    if h[0] & 3 == 0 {
        None
    } else {
        Some(h)
    }
}

pub fn sim_find_pda(seeds: &[&[u8]], program: &Pubkey) -> (Pubkey, u8) {
    for b in (0..=255u8).rev() {
        let bump = [b];
        let mut all: Vec<&[u8]> = seeds.to_vec();
        all.push(&bump);
        if let Some(k) = sim_create_pda(&all, program) {
            return (k, b);
        }
    }
    unreachable!()
}

#[derive(Clone, Debug, Default)]
pub struct Account {
    pub owner: Pubkey,
    pub lamports: u64,
    pub data: Vec<u8>,
}

pub fn token_account_bytes(mint: &Pubkey, owner: &Pubkey, amount: u64, state: u8) -> Vec<u8> {
    let mut d = vec![0u8; TOKEN_ACCOUNT_LEN];
    d[0..32].copy_from_slice(mint);
    d[32..64].copy_from_slice(owner);
    d[64..72].copy_from_slice(&amount.to_le_bytes());
    d[108] = state;
    d
}

pub fn mint_bytes(mint_auth: bool, freeze_auth: bool, decimals: u8, init: bool) -> Vec<u8> {
    let mut d = vec![0u8; 82];
    if mint_auth {
        d[0] = 1;
    }
    d[44] = decimals;
    d[45] = init as u8;
    if freeze_auth {
        d[46] = 1;
    }
    d
}

pub struct Chain {
    pub accounts: HashMap<Pubkey, Account>,
    pub clock: i64,
    pub return_data: Vec<u8>,
    pub tx_count: u64,
    /// Models a misbehaving token program: the recipient receives `amount - fee`.
    pub transfer_fee: u64,
}

#[derive(Clone, Copy)]
pub struct Meta {
    pub key: Pubkey,
    pub signer: bool,
    pub writable: bool,
}
pub fn w(k: Pubkey) -> Meta {
    Meta {
        key: k,
        signer: false,
        writable: true,
    }
}
pub fn ws(k: Pubkey) -> Meta {
    Meta {
        key: k,
        signer: true,
        writable: true,
    }
}
pub fn r(k: Pubkey) -> Meta {
    Meta {
        key: k,
        signer: false,
        writable: false,
    }
}
pub fn rs(k: Pubkey) -> Meta {
    Meta {
        key: k,
        signer: true,
        writable: false,
    }
}

struct Sim<'a> {
    clock: i64,
    fee: u64,
    ret: &'a mut Vec<u8>,
}

impl Chain {
    pub fn new(clock: i64) -> Self {
        let mut c = Chain {
            accounts: HashMap::new(),
            clock,
            return_data: vec![],
            tx_count: 0,
            transfer_fee: 0,
        };
        c.put(
            MINT,
            TOKEN_PROGRAM_ID,
            mint_bytes(false, false, MINT_DECIMALS, true),
        );
        c.put(AUTH, SYSTEM_PROGRAM_ID, vec![]);
        c.accounts.get_mut(&AUTH).unwrap().lamports = 1_000_000_000_000;
        c
    }

    pub fn put(&mut self, k: Pubkey, owner: Pubkey, data: Vec<u8>) {
        self.accounts.insert(
            k,
            Account {
                owner,
                lamports: RENT_PER_BYTE * (data.len() as u64 + 128),
                data,
            },
        );
    }

    pub fn put_token(&mut self, k: Pubkey, owner: &Pubkey, amount: u64) {
        self.put(
            k,
            TOKEN_PROGRAM_ID,
            token_account_bytes(&MINT, owner, amount, 1),
        );
    }

    pub fn token(&self, k: &Pubkey) -> baal_vesting_core::token::TokenAccount {
        baal_vesting_core::token::parse_token_account(&self.accounts[k].data).unwrap()
    }

    pub fn balance(&self, k: &Pubkey) -> u64 {
        self.token(k).amount
    }

    pub fn schedule(&self, k: &Pubkey) -> Schedule {
        Schedule::decode(&self.accounts[k].data).unwrap()
    }

    /// Execute atomically: any error leaves the ledger untouched.
    pub fn send(&mut self, metas: &[Meta], data: &[u8]) -> Result<(), E> {
        let mut views: Vec<AccountView> = metas
            .iter()
            .map(|m| {
                let a = self.accounts.get(&m.key).cloned().unwrap_or(Account {
                    owner: SYSTEM_PROGRAM_ID,
                    lamports: 0,
                    data: vec![],
                });
                AccountView {
                    key: m.key,
                    owner: a.owner,
                    is_signer: m.signer,
                    is_writable: m.writable,
                    lamports: a.lamports,
                    data: a.data,
                }
            })
            .collect();
        let mut ret = vec![];
        let mut sim = Sim {
            clock: self.clock,
            fee: self.transfer_fee,
            ret: &mut ret,
        };
        let res = engine::process(&CFG, &PROGRAM, &mut views, data, &mut sim);
        res?;
        self.tx_count += 1;
        self.return_data = ret;
        for v in views {
            self.accounts.insert(
                v.key,
                Account {
                    owner: v.owner,
                    lamports: v.lamports,
                    data: v.data,
                },
            );
        }
        Ok(())
    }

    pub fn send_ix(&mut self, metas: &[Meta], ix: &Instruction) -> Result<(), E> {
        self.send(metas, &ix.pack())
    }

    // ---- convenience for the happy path ----
    pub fn schedule_key(beneficiary: &Pubkey, id: u64) -> Pubkey {
        sim_find_pda(
            &[engine::SEED_SCHEDULE, &MINT, beneficiary, &id.to_le_bytes()],
            &PROGRAM,
        )
        .0
    }
    pub fn vault_key(schedule: &Pubkey) -> Pubkey {
        sim_find_pda(&[engine::SEED_VAULT, schedule], &PROGRAM).0
    }

    pub fn create_metas(source: Pubkey, beneficiary: Pubkey, id: u64) -> Vec<Meta> {
        let s = Self::schedule_key(&beneficiary, id);
        let v = Self::vault_key(&s);
        vec![
            ws(AUTH),
            w(source),
            r(beneficiary),
            w(s),
            w(v),
            r(MINT),
            r(TOKEN_PROGRAM_ID),
            r(SYSTEM_PROGRAM_ID),
        ]
    }

    pub fn create(
        &mut self,
        source: Pubkey,
        beneficiary: Pubkey,
        id: u64,
        p: Params,
    ) -> Result<(), E> {
        let m = Self::create_metas(source, beneficiary, id);
        self.send_ix(
            &m,
            &Instruction::CreateSchedule {
                schedule_id: id,
                params: p,
            },
        )
    }

    pub fn claim_metas(beneficiary: Pubkey, id: u64, dest: Pubkey) -> Vec<Meta> {
        let s = Self::schedule_key(&beneficiary, id);
        let v = Self::vault_key(&s);
        vec![ws(beneficiary), w(s), w(v), w(dest), r(TOKEN_PROGRAM_ID)]
    }

    pub fn claim(&mut self, beneficiary: Pubkey, id: u64, dest: Pubkey) -> Result<(), E> {
        let m = Self::claim_metas(beneficiary, id, dest);
        self.send_ix(&m, &Instruction::Claim)
    }
}

impl Host for Sim<'_> {
    fn now(&self) -> i64 {
        self.clock
    }
    fn find_pda(&self, seeds: &[&[u8]], program_id: &Pubkey) -> (Pubkey, u8) {
        sim_find_pda(seeds, program_id)
    }
    fn create_pda(&self, seeds: &[&[u8]], program_id: &Pubkey) -> Option<Pubkey> {
        sim_create_pda(seeds, program_id)
    }

    fn create_account(
        &mut self,
        a: &mut [AccountView],
        payer: usize,
        new: usize,
        space: usize,
        owner: &Pubkey,
        seeds: &[&[u8]],
    ) -> Result<(), E> {
        assert!(
            a[payer].is_signer && a[payer].is_writable,
            "payer must sign and be writable"
        );
        assert!(a[new].is_writable);
        assert_eq!(
            sim_create_pda(seeds, &PROGRAM),
            Some(a[new].key),
            "program must sign for the exact PDA"
        );
        assert!(
            a[new].data.is_empty() && a[new].owner == SYSTEM_PROGRAM_ID,
            "system allocate needs an empty system account"
        );
        let need = RENT_PER_BYTE * (space as u64 + 128);
        let top = need.saturating_sub(a[new].lamports);
        if a[payer].lamports < top {
            return Err(E::TokenProgramFailure);
        }
        a[payer].lamports -= top;
        a[new].lamports += top;
        a[new].data = vec![0; space];
        a[new].owner = *owner;
        Ok(())
    }

    fn init_token_account(
        &mut self,
        a: &mut [AccountView],
        account: usize,
        mint: usize,
        owner: &Pubkey,
    ) -> Result<(), E> {
        if a[account].owner != TOKEN_PROGRAM_ID
            || a[account].data.len() != TOKEN_ACCOUNT_LEN
            || a[account].data[108] != 0
        {
            return Err(E::TokenProgramFailure);
        }
        if a[mint].owner != TOKEN_PROGRAM_ID {
            return Err(E::TokenProgramFailure);
        }
        a[account].data = token_account_bytes(&a[mint].key, owner, 0, 1);
        Ok(())
    }

    fn token_transfer(
        &mut self,
        a: &mut [AccountView],
        from: usize,
        to: usize,
        authority: usize,
        amount: u64,
        seeds: &[&[u8]],
    ) -> Result<(), E> {
        let signed = if seeds.is_empty() {
            a[authority].is_signer
        } else {
            sim_create_pda(seeds, &PROGRAM) == Some(a[authority].key)
        };
        if !signed || !a[from].is_writable || !a[to].is_writable {
            return Err(E::TokenProgramFailure);
        }
        let (f, t) = match (
            baal_vesting_core::token::parse_token_account(&a[from].data),
            baal_vesting_core::token::parse_token_account(&a[to].data),
        ) {
            (Ok(f), Ok(t)) => (f, t),
            _ => return Err(E::TokenProgramFailure),
        };
        if a[from].owner != TOKEN_PROGRAM_ID || a[to].owner != TOKEN_PROGRAM_ID {
            return Err(E::TokenProgramFailure);
        }
        if f.owner != a[authority].key
            || f.mint != t.mint
            || f.state != 1
            || t.state != 1
            || f.amount < amount
        {
            return Err(E::TokenProgramFailure);
        }
        a[from].data[64..72].copy_from_slice(&(f.amount - amount).to_le_bytes());
        a[to].data[64..72].copy_from_slice(
            &(t.amount
                .checked_add(amount.saturating_sub(self.fee))
                .ok_or(E::TokenProgramFailure)?)
            .to_le_bytes(),
        );
        Ok(())
    }

    fn set_return_data(&mut self, data: &[u8]) {
        *self.ret = data.to_vec();
    }
}
