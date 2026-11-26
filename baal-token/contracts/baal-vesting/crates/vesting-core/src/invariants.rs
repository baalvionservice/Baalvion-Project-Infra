//! The acceptance properties as executable predicates (see the security spec, section
//! "Invariants"). Each returns `Ok(())` or the name of the violated property. Tests
//! evaluate them after every step of every simulated run.

use crate::math::{self, Params};

/// Per-schedule state checks at one instant.
/// I1 conservation, I4 claimed<=vested, I5 vested<=allocation, I6 final vested==A.
pub fn check_point(
    p: &Params,
    claimed: u64,
    vault_balance: u64,
    released_total: u64,
    now: i64,
) -> Result<(), &'static str> {
    let vested = math::vested(p, now).map_err(|_| "vested errored")?;
    if vested > p.allocation {
        return Err("I5 vested <= allocation");
    }
    if claimed > vested {
        return Err("I4 claimed <= vested");
    }
    if claimed > p.allocation {
        return Err("I1 claimed <= allocation");
    }
    if released_total != claimed {
        return Err("I1 tokens that left the vault == claimed");
    }
    if vault_balance.checked_add(released_total) != Some(p.allocation) {
        return Err("I1 conservation: vault + released == allocation");
    }
    if now >= p.end && vested != p.allocation {
        return Err("I6 final vested == allocation");
    }
    Ok(())
}

/// I2 monotonic vested over a pair of instants, `t1 <= t2`.
pub fn check_vested_monotonic(p: &Params, t1: i64, t2: i64) -> Result<(), &'static str> {
    debug_assert!(t1 <= t2);
    let a = math::vested(p, t1).map_err(|_| "vested errored")?;
    let b = math::vested(p, t2).map_err(|_| "vested errored")?;
    if a <= b {
        Ok(())
    } else {
        Err("I2 vested monotonic")
    }
}

/// I3 monotonic claimed across one step.
pub fn check_claimed_monotonic(before: u64, after: u64) -> Result<(), &'static str> {
    if before <= after {
        Ok(())
    } else {
        Err("I3 claimed monotonic")
    }
}
