/// Stable error codes. Numbers are part of the public interface: never renumber.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum VestingError {
    InvalidInstruction = 1,
    MissingSigner = 2,
    WrongAuthority = 3,
    WrongBeneficiary = 4,
    WrongProgram = 5,
    WrongMint = 6,
    WrongAccountOwner = 7,
    WrongAddress = 8,
    MalformedAccount = 9,
    MintNotFinal = 10,
    AccountNotEmpty = 11,
    NotWritable = 12,
    InvalidSchedule = 13,
    InsufficientSource = 14,
    BadTokenAccountState = 15,
    NothingToClaim = 16,
    ArithmeticError = 17,
    NegativeClock = 18,
    InvariantViolated = 19,
    WrongDestination = 20,
    TokenProgramFailure = 21,
}
