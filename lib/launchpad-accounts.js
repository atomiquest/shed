// The launchpads' own accounts that hold a Token-2022 transfer fee's authority (atomiquest, 6 Dec: "a fee whose fee
// authority is the launchpad itself is not a warning sign"). One list, read by lib/onchain-mint.js, so the scene's data
// job (scripts/fetch-snapshot.mjs) and the census (scripts/census.mjs) judge a fee by the same accounts. api/wallet.js
// and api/info.js compute no warning signs and import nothing from here; if one ever does, it imports this file rather
// than copying it. Plain ESM, no imports.
//
// A transfer fee whose fee authority (transferFeeConfigAuthority) is one of these accounts is a fact about the
// launchpad, told in How we count under that launchpad, never the warning sign authority. A fee anyone else can still raise stays a
// sign; a fee no one can change stays a fact (feefix). An account goes in only with proof on Solana that the launchpad
// controls it: a PDA of the launchpad's program with known seeds, the launchpad's own platform config naming it, or a
// transaction in which an account so named hands it the authority. Never from how often it turns up. How each was
// checked (6 Dec, read-only, public RPC): docs/METHOD.md, "Warning signs", "The launchpad's own fee setting".
//
// Fields: account (base58); lp, the CoinGecko launchpad id whose account it is (snapshot launchpads[].id); curve, true
// when the account is the launchpad program's own address that holds the setting while the token is on its bonding
// curve (the program has no instruction that changes a fee, so the rate can't change until the token leaves its
// curve); proof, one line.

// Raydium LaunchLab's program (StonkFun, Bonk.fun and the launches CoinGecko files under Raydium LaunchLab run on it).
export const LAUNCHLAB_PROGRAM = 'LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj';

export const LAUNCHPAD_FEE_ACCOUNTS = [
  { account: 'WLHv2UAZm6z4KyaaELi5pjdbJh6RESMva1Rnn8pJVVh', lp: 'raydium-launchlab', curve: true,
    proof: 'the PDA of the Raydium LaunchLab program with the seed "vault_auth_seed" (its "authority" account in the program\'s on-chain IDL). The IDL\'s PlatformConfig.transfer_fee_extension_auth: "When initializing mint, withdraw_withheld_authority and transfer_fee_config_authority both belongs to the contract. Once the token is migrated to AMM, the authorities will be reset to this value"; no instruction of the program changes a fee' },
  { account: '5KXDF6QnqhBj72hDtJNkkpFaQVUfbFXNybMsp3DiK6tD', lp: 'stonkfun', curve: false,
    proof: 'transfer_fee_extension_auth in each of the four LaunchLab platform configs named "StonkFun" (web https://www.stonkfun.xyz; accounts of the LaunchLab program, discriminator a04e8000f853e6a0) behind the launches in data/registry.json on 6 Dec, which the program makes a token\'s fee authority when it leaves its curve' },
  { account: 'C4Ly47vCPNNyG24uMcAHhAWGCDyh7sAJAmKgRpj87Xfe', lp: 'stonkfun', curve: false,
    proof: 'vault 0 of a Squads v4 multisig (a PDA of the Squads program, 2 of 3 signers); StonkFun\'s account above signed a transaction on 5 Dec 2026, 10:09 UTC that moved the fee authority of 12 mints to it, all made by LaunchLab and all keeping that account as their withheld-fee authority' },
];

const BY_ACCOUNT = new Map(LAUNCHPAD_FEE_ACCOUNTS.map(e => [e.account, e]));

// The list's entry for a fee authority, or null when it isn't a launchpad's own account.
export const launchpadFeeHolder = authority => (typeof authority === 'string' && BY_ACCOUNT.get(authority)) || null;
