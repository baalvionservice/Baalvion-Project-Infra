mod common;
use baal_vesting_core::config::hex_to_pubkey;
use baal_vesting_core::math::Params;
use baal_vesting_core::state::*;
use baal_vesting_core::token::*;
use common::*;

fn base58(s: &str) -> [u8; 32] {
    const A: &[u8] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    let mut out = [0u8; 32];
    for ch in s.bytes() {
        let mut carry = A.iter().position(|c| *c == ch).unwrap() as u32;
        for b in out.iter_mut().rev() {
            carry += *b as u32 * 58;
            *b = carry as u8;
            carry >>= 8;
        }
        assert_eq!(carry, 0);
    }
    out
}

#[test]
fn program_ids_are_the_published_addresses() {
    assert_eq!(
        TOKEN_PROGRAM_ID,
        base58("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
    );
    assert_eq!(
        SYSTEM_PROGRAM_ID,
        base58("11111111111111111111111111111111")
    );
    assert_ne!(
        TOKEN_PROGRAM_ID,
        base58("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"),
        "Token-2022 must never be accepted"
    );
}

#[test]
fn hex_config_decoding() {
    let k = hex_to_pubkey(&format!("{}{}", "00ff".repeat(8), "A5b6".repeat(8)));
    assert_eq!(&k[..4], &[0x00, 0xff, 0x00, 0xff]);
    assert_eq!(&k[16..20], &[0xa5, 0xb6, 0xa5, 0xb6]);
}

#[test]
#[should_panic(expected = "64 hex")]
fn hex_config_rejects_wrong_length() {
    hex_to_pubkey("abcd");
}

#[test]
#[should_panic(expected = "invalid hex")]
fn hex_config_rejects_non_hex() {
    hex_to_pubkey(&"g".repeat(64));
}

#[test]
fn cpi_wire_encodings_are_exact() {
    assert_eq!(
        transfer_data(0x0102030405060708),
        [3, 8, 7, 6, 5, 4, 3, 2, 1]
    );
    let o = [9u8; 32];
    let d = initialize_account3_data(&o);
    assert_eq!((d[0], &d[1..]), (18, &o[..]));
    assert_eq!(
        system_transfer_data(1),
        [2, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]
    );
    assert_eq!(
        system_allocate_data(224),
        [8, 0, 0, 0, 224, 0, 0, 0, 0, 0, 0, 0]
    );
    let a = system_assign_data(&o);
    assert_eq!((a[0..4].to_vec(), &a[4..]), (vec![1, 0, 0, 0], &o[..]));
}

#[test]
fn token_layouts_parse_at_the_documented_offsets() {
    let mut d = token_account_bytes(&key(1), &key(2), 77, 1);
    assert_eq!(
        parse_token_account(&d).unwrap(),
        TokenAccount {
            mint: key(1),
            owner: key(2),
            amount: 77,
            has_delegate: false,
            state: 1,
            has_close_authority: false
        }
    );
    d[72] = 1;
    d[129] = 1;
    let t = parse_token_account(&d).unwrap();
    assert!(t.has_delegate && t.has_close_authority);
    d[72] = 2; // invalid COption tag
    assert!(parse_token_account(&d).is_err());
    assert!(parse_token_account(&d[..164]).is_err());
    let m = parse_mint(&mint_bytes(true, true, 9, true)).unwrap();
    assert_eq!(
        m,
        Mint {
            has_mint_authority: true,
            has_freeze_authority: true,
            decimals: 9,
            initialized: true
        }
    );
    assert!(parse_mint(&[0u8; 81]).is_err());
}

#[test]
fn schedule_layout_offsets_are_stable() {
    let s = Schedule {
        schedule_bump: 254,
        vault_bump: 253,
        beneficiary: key(1),
        mint: key(2),
        vault: key(3),
        schedule_id: 0x1122334455667788,
        params: Params {
            allocation: 1_000_003,
            start: 10_000,
            end: 11_000,
        },
        claimed: 42,
    };
    let b = s.encode();
    assert_eq!(SCHEDULE_LEN, 224);
    assert_eq!(&b[0..8], b"BAALVST1");
    assert_eq!((b[8], b[9], b[10]), (1, 254, 253));
    assert_eq!(
        (&b[16..48], &b[48..80], &b[80..112]),
        (&key(1)[..], &key(2)[..], &key(3)[..])
    );
    assert_eq!(b[112..120], 0x1122334455667788u64.to_le_bytes());
    assert_eq!(b[120..128], 1_000_003u64.to_le_bytes());
    assert_eq!(b[128..136], 10_000i64.to_le_bytes());
    assert_eq!(b[136..144], 11_000i64.to_le_bytes());
    assert_eq!(b[OFF_CLAIMED..OFF_CLAIMED + 8], 42u64.to_le_bytes());
    assert_eq!(Schedule::decode(&b).unwrap(), s);
}
