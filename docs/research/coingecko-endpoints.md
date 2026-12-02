# CoinGecko endpoints for the hackathon-check items (read 2 Dec 2026)

Read from docs.coingecko.com (the `.md` pages listed in https://docs.coingecko.com/llms.txt). Field and parameter names are quoted as the docs write them. Nothing here has been called with our key yet; the data job will confirm.

## Dead pools and inactive tokens

- The onchain guide: "Set `include_inactive_source=true` on supported endpoints. Read `last_trade_timestamp` for last swap time."
- `include_inactive_source` is documented on two endpoints we use:
  - `/onchain/networks/{network}/tokens/multi/{addresses}`: "Include tokens from inactive pools using the most recent swap."
  - `/onchain/networks/{network}/tokens/{token_address}/ohlcv/{timeframe}`: "Include token data from inactive pools using the most recent swap."
- It is not on megafilter, the single token, the single pool, pools/multi or the pool OHLCV pages.
- `last_trade_timestamp` (Unix seconds, as a string) appears in the tokens/multi response, on tokens and on included pools.
- Megafilter (`/onchain/pools/megafilter`):
  - Up to 20 pools a page.
  - Age filters: `pool_created_hour_min` and `pool_created_hour_max` (pool age in hours).
  - Also `reserve_in_usd_min/max`, `h24_volume_usd_min/max`, `tx_count_min/max` with `tx_count_duration` (`5m`, `1h`, `24h` by default).
  - `sort` includes `pool_created_at_desc`.
  - `dexes` needs a single `networks`.
  - There is no inactive-source flag. Whether old windows hold dead pools is what `data/deadpool-test.json` measures.

## Labels from CoinGecko's own signals (token card, never to drop launches)

- Megafilter rows, which we already fetch for every launch, carry:
  - `community_sus_report`: GeckoTerminal community suspicious reports count
  - `sentiment_vote_positive_percentage`
  - `sentiment_vote_negative_percentage`
- GT Score is not in megafilter's response. Megafilter only filters on it: `checks=good_gt_score` means "GT Score of at least 75".
- `/onchain/networks/{network}/tokens/{address}/info` has, one token per call:
  - `gt_score` ("GeckoTerminal trust score"), `gt_score_details`, `gt_verified`
  - `mint_authority`, `freeze_authority`, `is_honeypot`
  - `holders` (count and `distribution_percentage`; beta)
  - `developer_address`, `developer_holding_percentage`
- tokens/multi and pools/multi carry `launchpad_details` ("Launchpad details for pump-style tokens"): `graduation_percentage`, `completed`, `completed_at`, `migrated_destination_pool_address`. This can tell a graduated token without guessing from the mint suffix. pools/multi also has `locked_liquidity_percentage`.

## Wallet endpoints (Analyst plan and above)

- `/onchain/networks/{network}/wallets/{address}/trades`
  - Pages with `cursor` (pass `meta.next_cursor` back unchanged; `null` on the last page). `per_page` is 1 to 300, 100 by default.
  - `from` and `to` must come together, at most 30 days apart; with neither, you get the last 7 days. A 60-day wallet needs two windows.
  - `token` filters to one token. `include_anomalous` is false by default.
  - Each trade has:
    - `pool_address`, `pool_dex`, `block_timestamp`, `tx_hash`, `tx_from_address`
    - `kind` (`buy` or `sell`), `from_token_address`, `to_token_address`, `from_token_amount`, `to_token_amount`
    - `price_from_in_usd`, `price_to_in_usd`, `volume_in_usd`, `is_anomalous`
  - `pool_dex` names the launchpad directly (for example `pump-fun`), so a wallet's launchpad tokens can be found from its trades, including tokens it bought and sold.
- `/onchain/wallets/{address}/balances?networks=solana`: top holdings, priced.
- `/onchain/wallets/{address}/pnl?networks=solana`: PnL. We don't need it: SHED describes what happened and gives no trading advice.
- `/onchain/networks/{network}/wallets/{address}/transfers`: raw token transfers.
