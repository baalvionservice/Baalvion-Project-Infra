//! Core of the BAAL vesting program (Option A, ADR-013). AUDIT STATUS: NOT AUDITED.
//!
//! Everything that decides whether tokens may move lives here, free of any Solana
//! dependency, so it can be tested exhaustively on a host machine. The on-chain crate
//! (`programs/baal-vesting`) only maps `AccountInfo`s into [`engine::AccountView`]s and
//! performs the cross-program invocations requested through [`engine::Host`].
#![forbid(unsafe_code)]

pub mod config;
pub mod engine;
pub mod error;
pub mod invariants;
pub mod math;
pub mod state;
pub mod token;

pub type Pubkey = [u8; 32];
