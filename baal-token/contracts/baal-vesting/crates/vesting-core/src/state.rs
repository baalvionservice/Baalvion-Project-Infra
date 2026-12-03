//! Schedule account layout: fixed 224 bytes, little-endian, no padding games.
//!
//! | off | len | field                                  |
//! |-----|-----|----------------------------------------|
//! |   0 |   8 | discriminator "BAALVST1"               |
//! |   8 |   1 | version (1)                            |
//! |   9 |   1 | schedule bump                          |
//! |  10 |   1 | vault bump                             |
//! |  11 |   5 | reserved, must be zero                 |
//! |  16 |  32 | beneficiary                            |
//! |  48 |  32 | mint                                   |
//! |  80 |  32 | vault                                  |
//! | 112 |   8 | schedule_id (u64)                      |
//! | 120 |   8 | allocation (u64)                       |
//! | 128 |   8 | start (i64)                            |
//! | 136 |   8 | end (i64)                              |
//! | 144 |   8 | claimed (u64)  <- the ONLY mutable field |
//! | 152 |  72 | reserved, must be zero                 |

use crate::error::VestingError;
use crate::math::Params;
use crate::Pubkey;

pub const DISCRIMINATOR: [u8; 8] = *b"BAALVST1";
pub const VERSION: u8 = 1;
pub const SCHEDULE_LEN: usize = 224;
pub const OFF_CLAIMED: usize = 144;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Schedule {
    pub schedule_bump: u8,
    pub vault_bump: u8,
    pub beneficiary: Pubkey,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub schedule_id: u64,
    pub params: Params,
    pub claimed: u64,
}

impl Schedule {
    pub fn encode(&self) -> [u8; SCHEDULE_LEN] {
        let mut b = [0u8; SCHEDULE_LEN];
        b[0..8].copy_from_slice(&DISCRIMINATOR);
        b[8] = VERSION;
        b[9] = self.schedule_bump;
        b[10] = self.vault_bump;
        b[16..48].copy_from_slice(&self.beneficiary);
        b[48..80].copy_from_slice(&self.mint);
        b[80..112].copy_from_slice(&self.vault);
        b[112..120].copy_from_slice(&self.schedule_id.to_le_bytes());
        b[120..128].copy_from_slice(&self.params.allocation.to_le_bytes());
        b[128..136].copy_from_slice(&self.params.start.to_le_bytes());
        b[136..144].copy_from_slice(&self.params.end.to_le_bytes());
        b[OFF_CLAIMED..OFF_CLAIMED + 8].copy_from_slice(&self.claimed.to_le_bytes());
        b
    }

    /// Strict decode: exact length, discriminator, version, zero reserved bytes, and
    /// `claimed <= allocation`. Anything else is `MalformedAccount`.
    pub fn decode(b: &[u8]) -> Result<Self, VestingError> {
        if b.len() != SCHEDULE_LEN || b[0..8] != DISCRIMINATOR || b[8] != VERSION {
            return Err(VestingError::MalformedAccount);
        }
        if b[11..16].iter().any(|x| *x != 0) || b[152..].iter().any(|x| *x != 0) {
            return Err(VestingError::MalformedAccount);
        }
        let s = Schedule {
            schedule_bump: b[9],
            vault_bump: b[10],
            beneficiary: b[16..48].try_into().unwrap(),
            mint: b[48..80].try_into().unwrap(),
            vault: b[80..112].try_into().unwrap(),
            schedule_id: u64::from_le_bytes(b[112..120].try_into().unwrap()),
            params: Params {
                allocation: u64::from_le_bytes(b[120..128].try_into().unwrap()),
                start: i64::from_le_bytes(b[128..136].try_into().unwrap()),
                end: i64::from_le_bytes(b[136..144].try_into().unwrap()),
            },
            claimed: u64::from_le_bytes(b[OFF_CLAIMED..OFF_CLAIMED + 8].try_into().unwrap()),
        };
        crate::math::validate(&s.params).map_err(|_| VestingError::MalformedAccount)?;
        if s.claimed > s.params.allocation {
            return Err(VestingError::MalformedAccount);
        }
        Ok(s)
    }
}
