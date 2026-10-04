//! On-chain glue for the BAAL vesting program. AUDIT STATUS: NOT AUDITED.
//!
//! This file contains no business rules. It maps `AccountInfo`s to the core's
//! `AccountView`s, executes the CPIs the core asks for, and copies program-owned account
//! data back. All checks are in `baal-vesting-core::engine`.
#![forbid(unsafe_code)]

use baal_vesting_core::config::{hex_to_pubkey, Config};
use baal_vesting_core::engine::{self, AccountView, Host};
use baal_vesting_core::error::VestingError;
use baal_vesting_core::token::{self, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID};
use solana_program::{
    account_info::AccountInfo,
    clock::Clock,
    entrypoint::ProgramResult,
    instruction::{AccountMeta, Instruction},
    program::{invoke, invoke_signed, set_return_data},
    program_error::ProgramError,
    pubkey::Pubkey,
    rent::Rent,
    sysvar::Sysvar,
};

#[cfg(not(feature = "no-entrypoint"))]
solana_program::entrypoint!(process_instruction);

// The binary commits to its mint and creation authority. A production build must set
// both; there is deliberately no default.
#[cfg(feature = "test-config")]
const MINT_HEX: &str = "1111111111111111111111111111111111111111111111111111111111111111";
#[cfg(feature = "test-config")]
const AUTHORITY_HEX: &str = "2222222222222222222222222222222222222222222222222222222222222222";
#[cfg(not(feature = "test-config"))]
const MINT_HEX: &str = match option_env!("BAAL_VESTING_MINT_HEX") {
    Some(v) => v,
    None => panic!("set BAAL_VESTING_MINT_HEX (64 hex chars) to build; no default exists"),
};
#[cfg(not(feature = "test-config"))]
const AUTHORITY_HEX: &str = match option_env!("BAAL_VESTING_AUTHORITY_HEX") {
    Some(v) => v,
    None => panic!("set BAAL_VESTING_AUTHORITY_HEX (64 hex chars) to build; no default exists"),
};

pub const CONFIG: Config = Config {
    mint: hex_to_pubkey(MINT_HEX),
    creation_authority: hex_to_pubkey(AUTHORITY_HEX),
};

fn to_view(a: &AccountInfo) -> AccountView {
    AccountView {
        key: a.key.to_bytes(),
        owner: a.owner.to_bytes(),
        is_signer: a.is_signer,
        is_writable: a.is_writable,
        lamports: a.lamports(),
        data: a.try_borrow_data().map(|d| d.to_vec()).unwrap_or_default(),
    }
}

fn err(e: VestingError) -> ProgramError {
    ProgramError::Custom(e as u32)
}

struct Chain<'a, 'b> {
    infos: &'a [AccountInfo<'b>],
    program_id: &'a Pubkey,
}

impl Chain<'_, '_> {
    /// Copy program-owned account data from the views into the runtime accounts.
    fn flush(&self, views: &[AccountView]) -> Result<(), VestingError> {
        for (info, view) in self.infos.iter().zip(views) {
            if info.owner == self.program_id
                && info.is_writable
                && info.data_len() == view.data.len()
            {
                let mut d = info
                    .try_borrow_mut_data()
                    .map_err(|_| VestingError::MalformedAccount)?;
                d.copy_from_slice(&view.data);
            }
        }
        Ok(())
    }

    fn refresh(&self, views: &mut [AccountView]) {
        for (info, view) in self.infos.iter().zip(views.iter_mut()) {
            view.owner = info.owner.to_bytes();
            view.lamports = info.lamports();
            if let Ok(d) = info.try_borrow_data() {
                view.data = d.to_vec();
            }
        }
    }
}

impl Host for Chain<'_, '_> {
    fn now(&self) -> i64 {
        Clock::get().map(|c| c.unix_timestamp).unwrap_or(-1)
    }

    fn find_pda(
        &self,
        seeds: &[&[u8]],
        program_id: &baal_vesting_core::Pubkey,
    ) -> (baal_vesting_core::Pubkey, u8) {
        let (k, b) = Pubkey::find_program_address(seeds, &Pubkey::new_from_array(*program_id));
        (k.to_bytes(), b)
    }

    fn create_pda(
        &self,
        seeds: &[&[u8]],
        program_id: &baal_vesting_core::Pubkey,
    ) -> Option<baal_vesting_core::Pubkey> {
        Pubkey::create_program_address(seeds, &Pubkey::new_from_array(*program_id))
            .ok()
            .map(|k| k.to_bytes())
    }

    fn create_account(
        &mut self,
        accts: &mut [AccountView],
        payer: usize,
        new: usize,
        space: usize,
        owner: &baal_vesting_core::Pubkey,
        signer_seeds: &[&[u8]],
    ) -> Result<(), VestingError> {
        self.flush(accts)?;
        let rent = Rent::get().map_err(|_| VestingError::ArithmeticError)?;
        let needed = rent.minimum_balance(space);
        let owner = Pubkey::new_from_array(*owner);
        let (p, n) = (&self.infos[payer], &self.infos[new]);
        // A PDA can be pre-funded by anyone; create_account would then fail forever.
        // Top up, allocate and assign instead, which works for any starting balance.
        let top_up = needed.saturating_sub(n.lamports());
        let system = Pubkey::new_from_array(SYSTEM_PROGRAM_ID);
        let call =
            |data: Vec<u8>, metas: Vec<AccountMeta>, infos: &[AccountInfo], seeds: &[&[&[u8]]]| {
                let ix = Instruction {
                    program_id: system,
                    accounts: metas,
                    data,
                };
                invoke_signed(&ix, infos, seeds)
            };
        let r: ProgramResult = (|| {
            if top_up > 0 {
                call(
                    token::system_transfer_data(top_up).to_vec(),
                    vec![
                        AccountMeta::new(*p.key, true),
                        AccountMeta::new(*n.key, false),
                    ],
                    &[p.clone(), n.clone()],
                    &[],
                )?;
            }
            let metas = || vec![AccountMeta::new(*n.key, true)];
            call(
                token::system_allocate_data(space as u64).to_vec(),
                metas(),
                std::slice::from_ref(n),
                &[signer_seeds],
            )?;
            call(
                token::system_assign_data(&owner.to_bytes()).to_vec(),
                metas(),
                std::slice::from_ref(n),
                &[signer_seeds],
            )
        })();
        r.map_err(|_| VestingError::TokenProgramFailure)?;
        self.refresh(accts);
        Ok(())
    }

    fn init_token_account(
        &mut self,
        accts: &mut [AccountView],
        account: usize,
        mint: usize,
        owner: &baal_vesting_core::Pubkey,
    ) -> Result<(), VestingError> {
        self.flush(accts)?;
        let ix = Instruction {
            program_id: Pubkey::new_from_array(TOKEN_PROGRAM_ID),
            accounts: vec![
                AccountMeta::new(*self.infos[account].key, false),
                AccountMeta::new_readonly(*self.infos[mint].key, false),
            ],
            data: token::initialize_account3_data(owner).to_vec(),
        };
        invoke(
            &ix,
            &[self.infos[account].clone(), self.infos[mint].clone()],
        )
        .map_err(|_| VestingError::TokenProgramFailure)?;
        self.refresh(accts);
        Ok(())
    }

    fn token_transfer(
        &mut self,
        accts: &mut [AccountView],
        from: usize,
        to: usize,
        authority: usize,
        amount: u64,
        signer_seeds: &[&[u8]],
    ) -> Result<(), VestingError> {
        self.flush(accts)?;
        let ix = Instruction {
            program_id: Pubkey::new_from_array(TOKEN_PROGRAM_ID),
            accounts: vec![
                AccountMeta::new(*self.infos[from].key, false),
                AccountMeta::new(*self.infos[to].key, false),
                AccountMeta::new_readonly(*self.infos[authority].key, true),
            ],
            data: token::transfer_data(amount).to_vec(),
        };
        let infos = [
            self.infos[from].clone(),
            self.infos[to].clone(),
            self.infos[authority].clone(),
        ];
        if signer_seeds.is_empty() {
            invoke(&ix, &infos)
        } else {
            invoke_signed(&ix, &infos, &[signer_seeds])
        }
        .map_err(|_| VestingError::TokenProgramFailure)?;
        self.refresh(accts);
        Ok(())
    }

    fn set_return_data(&mut self, data: &[u8]) {
        set_return_data(data);
    }
}

pub fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    data: &[u8],
) -> ProgramResult {
    let mut views: Vec<AccountView> = accounts.iter().map(to_view).collect();
    let mut chain = Chain {
        infos: accounts,
        program_id,
    };
    engine::process(
        &CONFIG,
        &program_id.to_bytes(),
        &mut views,
        data,
        &mut chain,
    )
    .map_err(err)?;
    chain.flush(&views).map_err(err)
}
