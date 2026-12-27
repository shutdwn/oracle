//! Local-validator prototype. The round authority funds every transfer directly.
//! The sponsor must independently review eligibility. There is no public deposit instruction.
use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

declare_id!("66qBFqnmQAYBDCX35gmY4Du9TY3VLgvAu2M7s3e6YYfA");

#[program]
pub mod oracle_rewards {
    use super::*;

    pub fn register(ctx: Context<Register>, day: u64, cap: u64) -> Result<()> {
        require!(cap > 0, RewardsError::Amount);
        let record = &mut ctx.accounts.round;
        record.authority = ctx.accounts.authority.key();
        record.day = day;
        record.remaining = cap;
        Ok(())
    }

    pub fn pay(ctx: Context<Pay>, lamports: u64) -> Result<()> {
        require!(lamports > 0, RewardsError::Amount);
        require_keys_neq!(
            ctx.accounts.authority.key(),
            ctx.accounts.winner.key(),
            RewardsError::SelfPayment
        );
        let round = &mut ctx.accounts.round;
        round.remaining = round.remaining.checked_sub(lamports).ok_or(RewardsError::OverCap)?;
        let receipt = &mut ctx.accounts.receipt;
        receipt.round = round.key();
        receipt.winner = ctx.accounts.winner.key();
        receipt.lamports = lamports;
        system_program::transfer(
            CpiContext::new(ctx.accounts.system_program.to_account_info(), Transfer {
                from: ctx.accounts.authority.to_account_info(),
                to: ctx.accounts.winner.to_account_info(),
            }),
            lamports,
        )
    }
}

#[derive(Accounts)]
#[instruction(day: u64)]
pub struct Register<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 8 + 32 + 8 + 8,
        seeds = [b"round", authority.key().as_ref(), &day.to_le_bytes()], bump)]
    pub round: Account<'info, Round>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Pay<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority,
        seeds = [b"round", authority.key().as_ref(), &round.day.to_le_bytes()], bump)]
    pub round: Account<'info, Round>,
    #[account(mut)]
    pub winner: SystemAccount<'info>,
    // init plus a unique round/wallet PDA prevents duplicate awards in this round.
    #[account(init, payer = authority, space = 8 + 32 + 32 + 8,
        seeds = [b"receipt", round.key().as_ref(), winner.key().as_ref()], bump)]
    pub receipt: Account<'info, Receipt>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Round {
    pub authority: Pubkey,
    pub day: u64,
    pub remaining: u64,
}

#[account]
pub struct Receipt {
    pub round: Pubkey,
    pub winner: Pubkey,
    pub lamports: u64,
}

#[error_code]
pub enum RewardsError {
    #[msg("A positive amount is required")]
    Amount,
    #[msg("Daily budget exceeded")]
    OverCap,
    #[msg("The round sponsor cannot receive a payment")]
    SelfPayment,
}
