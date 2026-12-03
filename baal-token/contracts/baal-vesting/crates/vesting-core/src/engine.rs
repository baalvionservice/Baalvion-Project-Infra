//! Instruction processing. Every authorization, address and state check is here; the
//! on-chain crate contributes only account mapping and the CPIs behind [`Host`].
//!
//! Instructions (the complete list, there are no others):
//!   0 CreateSchedule  creation authority only; creates and funds one immutable schedule
//!   1 Claim           beneficiary only; releases exactly `vested - claimed` to them
//!   2 Inspect         read-only; returns the schedule's numbers as return data

use crate::config::{Config, MINT_DECIMALS};
use crate::error::VestingError as E;
use crate::math::{self, Params};
use crate::state::{Schedule, SCHEDULE_LEN};
use crate::token::{self, STATE_INITIALIZED, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID};
use crate::Pubkey;

pub const SEED_SCHEDULE: &[u8] = b"schedule";
pub const SEED_VAULT: &[u8] = b"vault";

#[derive(Clone, Debug)]
pub struct AccountView {
    pub key: Pubkey,
    pub owner: Pubkey,
    pub is_signer: bool,
    pub is_writable: bool,
    pub lamports: u64,
    pub data: Vec<u8>,
}

/// Effects the program needs from the runtime. Implemented by the on-chain crate with
/// real syscalls/CPIs and by the test harness with a simulated ledger. After each call
/// that changes accounts, the implementation must leave `accts` reflecting the result.
pub trait Host {
    fn now(&self) -> i64;
    fn find_pda(&self, seeds: &[&[u8]], program_id: &Pubkey) -> (Pubkey, u8);
    /// `None` if the seeds do not yield a valid off-curve address.
    fn create_pda(&self, seeds: &[&[u8]], program_id: &Pubkey) -> Option<Pubkey>;
    /// Make `new` (a system-owned, empty, possibly pre-funded PDA) a rent-exempt account
    /// of `space` bytes owned by `owner`, paid for by `payer`. Must tolerate pre-funding.
    fn create_account(
        &mut self,
        accts: &mut [AccountView],
        payer: usize,
        new: usize,
        space: usize,
        owner: &Pubkey,
        signer_seeds: &[&[u8]],
    ) -> Result<(), E>;
    /// Token program `InitializeAccount3` on `account` for `mint` with owner `owner`.
    fn init_token_account(
        &mut self,
        accts: &mut [AccountView],
        account: usize,
        mint: usize,
        owner: &Pubkey,
    ) -> Result<(), E>;
    /// Token program `Transfer`. `signer_seeds` empty means `authority` signed the
    /// transaction; non-empty means a PDA authority signing via these seeds.
    fn token_transfer(
        &mut self,
        accts: &mut [AccountView],
        from: usize,
        to: usize,
        authority: usize,
        amount: u64,
        signer_seeds: &[&[u8]],
    ) -> Result<(), E>;
    fn set_return_data(&mut self, data: &[u8]);
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Instruction {
    CreateSchedule { schedule_id: u64, params: Params },
    Claim,
    Inspect,
}

impl Instruction {
    /// Strict: exact length for each tag, no trailing bytes.
    pub fn unpack(d: &[u8]) -> Result<Self, E> {
        let (tag, rest) = d.split_first().ok_or(E::InvalidInstruction)?;
        match (*tag, rest.len()) {
            (0, 32) => Ok(Instruction::CreateSchedule {
                schedule_id: u64::from_le_bytes(rest[0..8].try_into().unwrap()),
                params: Params {
                    allocation: u64::from_le_bytes(rest[8..16].try_into().unwrap()),
                    start: i64::from_le_bytes(rest[16..24].try_into().unwrap()),
                    end: i64::from_le_bytes(rest[24..32].try_into().unwrap()),
                },
            }),
            (1, 0) => Ok(Instruction::Claim),
            (2, 0) => Ok(Instruction::Inspect),
            _ => Err(E::InvalidInstruction),
        }
    }

    pub fn pack(&self) -> Vec<u8> {
        match self {
            Instruction::CreateSchedule {
                schedule_id,
                params,
            } => {
                let mut v = vec![0u8];
                v.extend_from_slice(&schedule_id.to_le_bytes());
                v.extend_from_slice(&params.allocation.to_le_bytes());
                v.extend_from_slice(&params.start.to_le_bytes());
                v.extend_from_slice(&params.end.to_le_bytes());
                v
            }
            Instruction::Claim => vec![1],
            Instruction::Inspect => vec![2],
        }
    }
}

pub fn process(
    cfg: &Config,
    program_id: &Pubkey,
    accts: &mut [AccountView],
    data: &[u8],
    host: &mut dyn Host,
) -> Result<(), E> {
    match Instruction::unpack(data)? {
        Instruction::CreateSchedule {
            schedule_id,
            params,
        } => create_schedule(cfg, program_id, accts, schedule_id, params, host),
        Instruction::Claim => claim(program_id, accts, host),
        Instruction::Inspect => inspect(program_id, accts, host),
    }
}

fn require_len(accts: &[AccountView], n: usize) -> Result<(), E> {
    if accts.len() == n {
        Ok(())
    } else {
        Err(E::InvalidInstruction)
    }
}

fn all_distinct(accts: &[AccountView], idx: &[usize]) -> Result<(), E> {
    for (i, a) in idx.iter().enumerate() {
        for b in &idx[i + 1..] {
            if accts[*a].key == accts[*b].key {
                return Err(E::WrongAddress);
            }
        }
    }
    Ok(())
}

pub mod create {
    pub const AUTHORITY: usize = 0;
    pub const SOURCE: usize = 1;
    pub const BENEFICIARY: usize = 2;
    pub const SCHEDULE: usize = 3;
    pub const VAULT: usize = 4;
    pub const MINT: usize = 5;
    pub const TOKEN_PROGRAM: usize = 6;
    pub const SYSTEM_PROGRAM: usize = 7;
    pub const COUNT: usize = 8;
}

pub mod claim_ix {
    pub const BENEFICIARY: usize = 0;
    pub const SCHEDULE: usize = 1;
    pub const VAULT: usize = 2;
    pub const DESTINATION: usize = 3;
    pub const TOKEN_PROGRAM: usize = 4;
    pub const COUNT: usize = 5;
}

fn schedule_seeds<'a>(mint: &'a Pubkey, beneficiary: &'a Pubkey, id: &'a [u8; 8]) -> [&'a [u8]; 4] {
    [SEED_SCHEDULE, mint, beneficiary, id]
}

fn must_be_uninitialized(a: &AccountView) -> Result<(), E> {
    if a.owner != SYSTEM_PROGRAM_ID || !a.data.is_empty() {
        return Err(E::AccountNotEmpty);
    }
    if !a.is_writable {
        return Err(E::NotWritable);
    }
    Ok(())
}

fn create_schedule(
    cfg: &Config,
    program_id: &Pubkey,
    accts: &mut [AccountView],
    schedule_id: u64,
    params: Params,
    host: &mut dyn Host,
) -> Result<(), E> {
    use create::*;
    require_len(accts, COUNT)?;

    // Who may create.
    if !accts[AUTHORITY].is_signer {
        return Err(E::MissingSigner);
    }
    if accts[AUTHORITY].key != cfg.creation_authority {
        return Err(E::WrongAuthority);
    }
    if !accts[AUTHORITY].is_writable {
        return Err(E::NotWritable);
    }

    // Programs.
    if accts[TOKEN_PROGRAM].key != TOKEN_PROGRAM_ID
        || accts[SYSTEM_PROGRAM].key != SYSTEM_PROGRAM_ID
    {
        return Err(E::WrongProgram);
    }
    all_distinct(accts, &[AUTHORITY, SOURCE, SCHEDULE, VAULT, MINT])?;
    if accts[BENEFICIARY].key == [0u8; 32]
        || accts[BENEFICIARY].key == *program_id
        || accts[BENEFICIARY].key == accts[SCHEDULE].key
        || accts[BENEFICIARY].key == accts[VAULT].key
    {
        return Err(E::WrongBeneficiary);
    }

    // Parameters.
    math::validate(&params)?;
    let now = host.now();
    if now < 0 {
        return Err(E::NegativeClock);
    }
    if params.start < now {
        return Err(E::InvalidSchedule);
    }

    // Mint: exactly the configured one, classic program, supply sealed, no freeze.
    if accts[MINT].key != cfg.mint {
        return Err(E::WrongMint);
    }
    if accts[MINT].owner != TOKEN_PROGRAM_ID {
        return Err(E::WrongAccountOwner);
    }
    let mint = token::parse_mint(&accts[MINT].data)?;
    if !mint.initialized || mint.decimals != MINT_DECIMALS {
        return Err(E::WrongMint);
    }
    if mint.has_mint_authority || mint.has_freeze_authority {
        return Err(E::MintNotFinal);
    }

    // Funding source: the authority's own BAAL token account, enough balance.
    if accts[SOURCE].owner != TOKEN_PROGRAM_ID {
        return Err(E::WrongAccountOwner);
    }
    if !accts[SOURCE].is_writable {
        return Err(E::NotWritable);
    }
    let source = token::parse_token_account(&accts[SOURCE].data)?;
    if source.mint != cfg.mint || source.owner != accts[AUTHORITY].key {
        return Err(E::WrongAddress);
    }
    if source.state != STATE_INITIALIZED {
        return Err(E::BadTokenAccountState);
    }
    if source.amount < params.allocation {
        return Err(E::InsufficientSource);
    }

    // Addresses.
    let id_le = schedule_id.to_le_bytes();
    let beneficiary = accts[BENEFICIARY].key;
    let (schedule_key, schedule_bump) =
        host.find_pda(&schedule_seeds(&cfg.mint, &beneficiary, &id_le), program_id);
    if schedule_key != accts[SCHEDULE].key {
        return Err(E::WrongAddress);
    }
    let (vault_key, vault_bump) = host.find_pda(&[SEED_VAULT, &schedule_key], program_id);
    if vault_key != accts[VAULT].key {
        return Err(E::WrongAddress);
    }
    must_be_uninitialized(&accts[SCHEDULE])?;
    must_be_uninitialized(&accts[VAULT])?;

    // Effects. Schedule account first, so the id can never be created twice.
    let sb = [schedule_bump];
    let sched_signer: [&[u8]; 5] = [SEED_SCHEDULE, &cfg.mint, &beneficiary, &id_le, &sb];
    host.create_account(
        accts,
        AUTHORITY,
        SCHEDULE,
        SCHEDULE_LEN,
        program_id,
        &sched_signer,
    )?;
    let schedule = Schedule {
        schedule_bump,
        vault_bump,
        beneficiary,
        mint: cfg.mint,
        vault: vault_key,
        schedule_id,
        params,
        claimed: 0,
    };
    accts[SCHEDULE].data = schedule.encode().to_vec();

    let vb = [vault_bump];
    let vault_signer: [&[u8]; 3] = [SEED_VAULT, &schedule_key, &vb];
    host.create_account(
        accts,
        AUTHORITY,
        VAULT,
        token::TOKEN_ACCOUNT_LEN,
        &TOKEN_PROGRAM_ID,
        &vault_signer,
    )?;
    host.init_token_account(accts, VAULT, MINT, &schedule_key)?;
    host.token_transfer(accts, SOURCE, VAULT, AUTHORITY, params.allocation, &[])?;

    // Post-conditions: the vault holds exactly the allocation and nothing else is wired.
    let vault = token::parse_token_account(&accts[VAULT].data)?;
    if vault.amount != params.allocation
        || vault.mint != cfg.mint
        || vault.owner != schedule_key
        || vault.has_delegate
        || vault.has_close_authority
        || vault.state != STATE_INITIALIZED
    {
        return Err(E::BadTokenAccountState);
    }
    Ok(())
}

/// Load and fully authenticate a schedule account (not the caller).
fn load_schedule(program_id: &Pubkey, schedule: &AccountView) -> Result<Schedule, E> {
    if schedule.owner != *program_id {
        return Err(E::WrongAccountOwner);
    }
    Schedule::decode(&schedule.data)
}

fn verify_schedule_address(
    program_id: &Pubkey,
    host: &dyn Host,
    key: &Pubkey,
    s: &Schedule,
) -> Result<(), E> {
    let id = s.schedule_id.to_le_bytes();
    let bump = [s.schedule_bump];
    let derived = host
        .create_pda(
            &[SEED_SCHEDULE, &s.mint, &s.beneficiary, &id, &bump],
            program_id,
        )
        .ok_or(E::WrongAddress)?;
    if derived != *key {
        return Err(E::WrongAddress);
    }
    let vbump = [s.vault_bump];
    let vault = host
        .create_pda(&[SEED_VAULT, key, &vbump], program_id)
        .ok_or(E::WrongAddress)?;
    if vault != s.vault {
        return Err(E::WrongAddress);
    }
    Ok(())
}

fn claim(program_id: &Pubkey, accts: &mut [AccountView], host: &mut dyn Host) -> Result<(), E> {
    use claim_ix::*;
    require_len(accts, COUNT)?;
    if accts[TOKEN_PROGRAM].key != TOKEN_PROGRAM_ID {
        return Err(E::WrongProgram);
    }
    let mut s = load_schedule(program_id, &accts[SCHEDULE])?;
    verify_schedule_address(program_id, host, &accts[SCHEDULE].key, &s)?;

    // Only the beneficiary, and only by signature.
    if !accts[BENEFICIARY].is_signer {
        return Err(E::MissingSigner);
    }
    if accts[BENEFICIARY].key != s.beneficiary {
        return Err(E::WrongBeneficiary);
    }
    if !accts[SCHEDULE].is_writable || !accts[VAULT].is_writable || !accts[DESTINATION].is_writable
    {
        return Err(E::NotWritable);
    }
    all_distinct(accts, &[SCHEDULE, VAULT, DESTINATION, BENEFICIARY])?;

    // Vault: the one recorded in the schedule, token-owned, owned by the schedule PDA.
    if accts[VAULT].key != s.vault {
        return Err(E::WrongAddress);
    }
    if accts[VAULT].owner != TOKEN_PROGRAM_ID {
        return Err(E::WrongAccountOwner);
    }
    let vault = token::parse_token_account(&accts[VAULT].data)?;
    if vault.mint != s.mint
        || vault.owner != accts[SCHEDULE].key
        || vault.state != STATE_INITIALIZED
    {
        return Err(E::BadTokenAccountState);
    }

    // Destination: a BAAL token account owned by the beneficiary.
    if accts[DESTINATION].owner != TOKEN_PROGRAM_ID {
        return Err(E::WrongAccountOwner);
    }
    let dest = token::parse_token_account(&accts[DESTINATION].data)?;
    if dest.mint != s.mint || dest.owner != s.beneficiary {
        return Err(E::WrongDestination);
    }
    if dest.state != STATE_INITIALIZED {
        return Err(E::BadTokenAccountState);
    }

    // Arithmetic.
    let now = host.now();
    let amount = math::claimable(&s.params, s.claimed, now)?;
    if amount == 0 {
        return Err(E::NothingToClaim);
    }
    if vault.amount < amount {
        return Err(E::BadTokenAccountState);
    }
    let new_claimed = s.claimed.checked_add(amount).ok_or(E::ArithmeticError)?;
    if new_claimed > s.params.allocation {
        return Err(E::InvariantViolated);
    }

    // Effects before interaction.
    s.claimed = new_claimed;
    accts[SCHEDULE].data = s.encode().to_vec();
    let sb = [s.schedule_bump];
    let id = s.schedule_id.to_le_bytes();
    let signer: [&[u8]; 5] = [SEED_SCHEDULE, &s.mint, &s.beneficiary, &id, &sb];
    host.token_transfer(accts, VAULT, DESTINATION, SCHEDULE, amount, &signer)?;

    // Post-conditions.
    let vault_after = token::parse_token_account(&accts[VAULT].data)?;
    let dest_after = token::parse_token_account(&accts[DESTINATION].data)?;
    if vault_after.amount != vault.amount - amount || dest_after.amount != dest.amount + amount {
        return Err(E::InvariantViolated);
    }
    Ok(())
}

/// Return data: vested, claimed, claimable, allocation (u64 LE), start, end, now (i64 LE).
fn inspect(program_id: &Pubkey, accts: &mut [AccountView], host: &mut dyn Host) -> Result<(), E> {
    require_len(accts, 1)?;
    let s = load_schedule(program_id, &accts[0])?;
    verify_schedule_address(program_id, host, &accts[0].key, &s)?;
    let now = host.now();
    let vested = math::vested(&s.params, now)?;
    let claimable = math::claimable(&s.params, s.claimed, now)?;
    let mut out = Vec::with_capacity(56);
    out.extend_from_slice(&vested.to_le_bytes());
    out.extend_from_slice(&s.claimed.to_le_bytes());
    out.extend_from_slice(&claimable.to_le_bytes());
    out.extend_from_slice(&s.params.allocation.to_le_bytes());
    out.extend_from_slice(&s.params.start.to_le_bytes());
    out.extend_from_slice(&s.params.end.to_le_bytes());
    out.extend_from_slice(&now.to_le_bytes());
    host.set_return_data(&out);
    Ok(())
}
