use crate::Pubkey;

/// Build-time configuration. It is compiled into the program bytes, so the deployed
/// binary itself commits to the mint and the schedule-creation authority. There is no
/// `Initialize` instruction and therefore no initialization race.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Config {
    pub mint: Pubkey,
    pub creation_authority: Pubkey,
}

/// Required decimals of the vested mint (BAAL, ADR-001).
pub const MINT_DECIMALS: u8 = 9;

/// Hard cap on one schedule: the whole BAAL supply, 1,000,000,000 x 10^9 base units.
pub const MAX_ALLOCATION: u64 = 1_000_000_000_000_000_000;

/// Longest permitted schedule, in seconds (about 20 years).
pub const MAX_DURATION: i64 = 20 * 366 * 86_400;

/// Decode 64 hex characters into 32 bytes at compile time. Panics (a compile error when
/// used in a `const`) on any other input, so a mistyped key can never silently build.
pub const fn hex_to_pubkey(hex: &str) -> Pubkey {
    let b = hex.as_bytes();
    assert!(b.len() == 64, "expected exactly 64 hex characters");
    let mut out = [0u8; 32];
    let mut i = 0;
    while i < 32 {
        out[i] = (nibble(b[2 * i]) << 4) | nibble(b[2 * i + 1]);
        i += 1;
    }
    out
}

const fn nibble(c: u8) -> u8 {
    match c {
        b'0'..=b'9' => c - b'0',
        b'a'..=b'f' => c - b'a' + 10,
        b'A'..=b'F' => c - b'A' + 10,
        _ => panic!("invalid hex character"),
    }
}
