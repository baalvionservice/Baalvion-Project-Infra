//! Read-only parsing of classic SPL Token accounts and mints, plus the exact wire
//! encodings of the three token-program instructions the program issues. The program
//! links no `spl-token` crate: fewer dependencies, and every byte is visible here.

use crate::error::VestingError;
use crate::Pubkey;

/// TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA (classic SPL Token; NOT Token-2022).
pub const TOKEN_PROGRAM_ID: Pubkey = [
    6, 221, 246, 225, 215, 101, 161, 147, 217, 203, 225, 70, 206, 235, 121, 172, 28, 180, 133, 237,
    95, 91, 55, 145, 58, 140, 245, 133, 126, 255, 0, 169,
];
/// 11111111111111111111111111111111
pub const SYSTEM_PROGRAM_ID: Pubkey = [0u8; 32];

pub const TOKEN_ACCOUNT_LEN: usize = 165;
pub const MINT_LEN: usize = 82;

pub const IX_TRANSFER: u8 = 3;
pub const IX_INITIALIZE_ACCOUNT3: u8 = 18;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TokenAccount {
    pub mint: Pubkey,
    pub owner: Pubkey,
    pub amount: u64,
    pub has_delegate: bool,
    pub state: u8,
    pub has_close_authority: bool,
}

pub const STATE_INITIALIZED: u8 = 1;

pub fn parse_token_account(d: &[u8]) -> Result<TokenAccount, VestingError> {
    if d.len() != TOKEN_ACCOUNT_LEN {
        return Err(VestingError::MalformedAccount);
    }
    let coption = |at: usize| -> Result<bool, VestingError> {
        match u32::from_le_bytes(d[at..at + 4].try_into().unwrap()) {
            0 => Ok(false),
            1 => Ok(true),
            _ => Err(VestingError::MalformedAccount),
        }
    };
    let state = d[108];
    if state > 2 {
        return Err(VestingError::MalformedAccount);
    }
    Ok(TokenAccount {
        mint: d[0..32].try_into().unwrap(),
        owner: d[32..64].try_into().unwrap(),
        amount: u64::from_le_bytes(d[64..72].try_into().unwrap()),
        has_delegate: coption(72)?,
        state,
        has_close_authority: coption(129)?,
    })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Mint {
    pub has_mint_authority: bool,
    pub has_freeze_authority: bool,
    pub decimals: u8,
    pub initialized: bool,
}

pub fn parse_mint(d: &[u8]) -> Result<Mint, VestingError> {
    if d.len() != MINT_LEN {
        return Err(VestingError::MalformedAccount);
    }
    let coption = |at: usize| -> Result<bool, VestingError> {
        match u32::from_le_bytes(d[at..at + 4].try_into().unwrap()) {
            0 => Ok(false),
            1 => Ok(true),
            _ => Err(VestingError::MalformedAccount),
        }
    };
    let init = match d[45] {
        0 => false,
        1 => true,
        _ => return Err(VestingError::MalformedAccount),
    };
    Ok(Mint {
        has_mint_authority: coption(0)?,
        has_freeze_authority: coption(46)?,
        decimals: d[44],
        initialized: init,
    })
}

/// Token `Transfer`: tag 3 followed by the amount, little-endian.
pub fn transfer_data(amount: u64) -> [u8; 9] {
    let mut b = [0u8; 9];
    b[0] = IX_TRANSFER;
    b[1..].copy_from_slice(&amount.to_le_bytes());
    b
}

/// Token `InitializeAccount3`: tag 18 followed by the owner (no rent sysvar account).
pub fn initialize_account3_data(owner: &Pubkey) -> [u8; 33] {
    let mut b = [0u8; 33];
    b[0] = IX_INITIALIZE_ACCOUNT3;
    b[1..].copy_from_slice(owner);
    b
}

/// System program `Transfer` (index 2): u32 LE index, u64 LE lamports.
pub fn system_transfer_data(lamports: u64) -> [u8; 12] {
    let mut b = [0u8; 12];
    b[0..4].copy_from_slice(&2u32.to_le_bytes());
    b[4..].copy_from_slice(&lamports.to_le_bytes());
    b
}

/// System program `Allocate` (index 8): u32 LE index, u64 LE space.
pub fn system_allocate_data(space: u64) -> [u8; 12] {
    let mut b = [0u8; 12];
    b[0..4].copy_from_slice(&8u32.to_le_bytes());
    b[4..].copy_from_slice(&space.to_le_bytes());
    b
}

/// System program `Assign` (index 1): u32 LE index, 32-byte owner.
pub fn system_assign_data(owner: &Pubkey) -> [u8; 36] {
    let mut b = [0u8; 36];
    b[0..4].copy_from_slice(&1u32.to_le_bytes());
    b[4..].copy_from_slice(owner);
    b
}
