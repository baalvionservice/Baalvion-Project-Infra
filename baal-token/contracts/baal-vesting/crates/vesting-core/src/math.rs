//! Option A arithmetic (ADR-013). All integer, all checked, no floating point.
//!
//!   D = e - c          r = floor(A / D)          R = A - r*D
//!   W(t) = 0           t <= c
//!   W(t) = r*(t - c)   c < t < e
//!   W(t) = A           t >= e

use crate::config::{MAX_ALLOCATION, MAX_DURATION};
use crate::error::VestingError;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Params {
    pub allocation: u64,
    pub start: i64,
    pub end: i64,
}

/// Parameters accepted at creation. Rejects everything outside the documented domain:
/// zero allocation, negative or inverted timestamps, zero-length schedules, windows
/// longer than `MAX_DURATION`, allocations above `MAX_ALLOCATION`, and schedules whose
/// per-second rate would be zero (`A < D`, which would degenerate into a single lump
/// sum at `e`).
pub fn validate(p: &Params) -> Result<(), VestingError> {
    if p.allocation == 0 || p.allocation > MAX_ALLOCATION {
        return Err(VestingError::InvalidSchedule);
    }
    if p.start < 0 || p.end <= p.start {
        return Err(VestingError::InvalidSchedule);
    }
    let d = duration(p)?;
    if d > MAX_DURATION as u64 {
        return Err(VestingError::InvalidSchedule);
    }
    if p.allocation < d {
        return Err(VestingError::InvalidSchedule);
    }
    Ok(())
}

/// `D = e - c` in seconds. Errors if the window is empty or inverted.
pub fn duration(p: &Params) -> Result<u64, VestingError> {
    let d = p
        .end
        .checked_sub(p.start)
        .ok_or(VestingError::ArithmeticError)?;
    if d <= 0 {
        return Err(VestingError::InvalidSchedule);
    }
    Ok(d as u64)
}

/// `r = floor(A / D)`, base units released per second.
pub fn per_second(p: &Params) -> Result<u64, VestingError> {
    Ok(p.allocation / duration(p)?)
}

/// `R = A - r*D`, released together with the last second at `t >= e`.
pub fn remainder(p: &Params) -> Result<u64, VestingError> {
    let d = duration(p)?;
    Ok(p.allocation % d)
}

/// `W(t)`. `now` must be non-negative (the caller rejects a negative clock). For
/// `c < t < e` the product `r * (t - c)` is below `r * D <= A`, so it fits in `u64`
/// whenever `A` does; the multiplication is still checked.
pub fn vested(p: &Params, now: i64) -> Result<u64, VestingError> {
    if now < 0 {
        return Err(VestingError::NegativeClock);
    }
    let d = duration(p)?;
    if now <= p.start {
        return Ok(0);
    }
    if now >= p.end {
        return Ok(p.allocation);
    }
    let elapsed = (now - p.start) as u64; // 0 < now - start < d, no overflow
    debug_assert!(elapsed < d);
    (p.allocation / d)
        .checked_mul(elapsed)
        .ok_or(VestingError::ArithmeticError)
}

/// `claimable = vested - claimed`. Errors, never saturates, if `claimed > vested`: that
/// state is unreachable and must not be papered over.
pub fn claimable(p: &Params, claimed: u64, now: i64) -> Result<u64, VestingError> {
    vested(p, now)?
        .checked_sub(claimed)
        .ok_or(VestingError::InvariantViolated)
}
