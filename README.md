# Oracle

Oracle is a prediction journal with time capsules, Battles and Oracle ID. The Rewards section adds a free daily forecasting league. Anyone can play. The league never checks token holdings or asks for a deposit.

**Pilot only.** Points and simulated SOL have no cash value. The server has no treasury signing key, withdrawal endpoint or transaction sender. No token or program is deployed.

## Play the shared league

Open [Oracle Rewards](https://shutdwn.github.io/oracle/rewards/index.html). Choose Yes or No, confirm your prediction and open **League** to see the weekly and all-time boards. **Players today** counts distinct profiles with sealed answers in the current round. Each correct answer earns 100 points. Scores are computed in Postgres. Players appear on the board before their first results arrive.

- A new guest profile is saved on the first prediction, name change, proposal or vote. Open your @name and save your recovery code privately before clearing site data or changing devices. Anyone holding it can use your profile. Profiles cannot be merged.
- Daily questions use SOL, BTC and ETH against USD. Answers close at 23:55 UTC. Each target is compared with the next 00:00 UTC opening price on Coinbase Exchange. Equal means No. A missing price delays settlement. The database retries every five minutes and processes missed days in order.
- Sealed answers stay private from other players until settlement. The operator can read database records. The public ledger shows the last 30 settled days with aliases and answers. All-time scores persist across weekly resets.
- The daily pool is a simulation. The shared league never connects a wallet, reads real fees or sends funds. Points carry no promise of a future allocation. Guest profiles do not establish unique human identity.
- Select **Practice** to try fictional prices and example players. Practice, Classic and Battles remain separate and cannot add points to the shared leaderboard.

## Shared service

The GitHub Pages build calls the Supabase function in [supabase/functions/oracle-league](supabase/functions/oracle-league). The browser generates a random 32-byte key, stores it locally and sends it over HTTPS to the function. The function hashes it and passes only the digest and allowed action fields to a service-only Postgres RPC. Never log request bodies. The same-origin browser storage is shared with other pages under this GitHub Pages host. Use a dedicated origin and stronger identity and anti-abuse controls before considering anything of value.

[The schema snapshot](supabase/schema.sql) documents the installed objects for a fresh Supabase database. The scheduled job runs in Postgres. The Edge Function uses runtime credentials, with guest authentication in the function itself. Keep server credentials out of the browser. Only the Pages origin is allowed by CORS. The included [rollback check](tests/shared-db.sql) exercises two guests and settlement against an isolated database with an open round. It rolls back sample data.

The database intentionally has [no client RLS policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) on the private tables. Only the backend has access. Review [unused index reports](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) after representative traffic.

## Offline practice and optional Node pilot

- For a single offline practice file run `node scripts/offline.mjs`. Open the generated HTML in your browser.
- For an independent Node pilot use Node.js 24 or newer and run `node service/server.mjs`. Open [the local league](http://127.0.0.1:4173/rewards/). Start a second browser profile to try a second guest. The service also serves the original home page. Classic and Battles retain their existing data paths.
- Run `node --test tests/*.test.mjs` from this directory. Tests include a temporary SQLite database, an HTTP server on loopback, generated signature fixtures and a minimal DOM for the offline build.

The optional Node service requires a Node host at the root of its own origin, with persistent storage and a continuously running scheduler. Use HTTPS, forward the original Host header and configure ORIGIN to match the public origin exactly. Do not host the repository or database directory as a public file server.

## Node pilot competition rules

Every UTC day, SOL/USD, BTC/USD and ETH/USD start with a reference price. The question is whether the price at the next UTC midnight will be strictly greater than that level. Equal means No. A participant can propose one relative price target and move one vote per day. The highest voted proposal adds a fourth question the next day. Ties use the sorted proposal ID.

The server accepts one immutable entry per profile and question until 18:00 UTC. It ignores client clocks, local votes, browser backups, personal time capsules and friendly Battles. Results are withheld from the public API until settlement. The operator can read answers in storage. These are server records, not encrypted commitments.

Each correct answer earns 100 points. Weekly rankings start on Monday UTC. The test fund takes 80% of confirmed receipts, development takes 15%, and the reserve takes the rest, including rounding. Each daily award is the floor of available lamports times the player's daily points divided by all daily points. Unallocated lamports roll over, including the full fund on days without winners. Costs to execute a future distribution would be paid separately by the sponsor.

Treasury shows the fund, receipts, historical allocations and a JSON export. The shared audit feed is available at `/api/rewards/audit`. It contains up to 31 rounds, including settled entries under aliases, prices, timestamps and payment calculations. Wallet mappings and session tokens are private. The shared league assigns a separate server alias. A local Oracle ID is not proof of identity.

## Node server settings

| Environment | Purpose |
| --- | --- |
| HOST, PORT, ORIGIN | Defaults are loopback, port 4173 and the matching HTTP origin. |
| SQLITE_FILE | SQLite pilot file, default oracle.sqlite. Use a private persistent volume outside the web root. |
| DATABASE_URL | Optional PostgreSQL connection string. Install the optional pg dependency with npm install first. |
| PYTH_API_KEY | Enables [Pyth historical prices](https://docs.pyth.network/api-reference/historical-prices/price). Without this key, shared rounds use simulated prices. |
| SOLANA_RPC, PUMP_MINT, FEE_TREASURY | Set all three with Pyth to enable read-only fee monitoring over an HTTPS Solana RPC. Without them the example gross fund is 10 simulated SOL per day. |

Use separate databases for simulations and monitored runs. Set secrets only in the server environment. The pilot serializes the league book under one database write lock. Use one server instance. For high traffic, migrate to normalized records, per-event unique constraints, retention policies and distributed rate limits.

The scheduler checks every minute and recovers one missed UTC round per tick. Pyth mode resolves numeric feed IDs from the [symbol catalog](https://docs.pyth.network/api-reference/price-feeds/symbols) and reuses them for subsequent rounds. It requests the first real-time update at or after midnight within 60 seconds. Missing, nonpositive or low-quality updates pause scoring. A confidence interval over 1% of price is rejected. Prices are rounded to the nearest micro-dollar. This relies on the HTTPS provider and server, without on-chain verification of the price data.

## Read-only fee monitoring

The adapter recognizes a specific [Pump creator fee sharing](https://github.com/pump-fun/pump-public-docs/blob/main/docs/instructions/CREATOR_FEE_SHARING.md) configuration. A SOL-paired mint must already use a sharing configuration with the dedicated treasury as a shareholder. Pool trading volume and accrued but uncollected fees are never counted. This application does not configure fee sharing, sweep fees or change token settings.

Use a separate payer for finalized transactions containing only compute budget instructions and one top-level Pump distribute_creator_fees_v2 instruction. The reader checks the program, instruction, configured mint, wrapped SOL quote, recipient and positive balance delta. It deduplicates transaction signatures. Plain transfers, direct creator withdrawals, bundles and unsupported routes are ignored. Settlement waits an additional two minutes in monitored mode. A scan beyond 2,000 signatures pauses progress. Reconcile provider history, late finalization and unsupported transactions independently before relying on any figures. The reader does not automatically reopen closed days.

## Wallets and local program

A guest session lasts 30 days. Phantom or Solflare can sign a short-lived login message on the shared service. The server verifies Ed25519 signatures and rotates the session. Linking a new wallet retains the guest profile. Logging into an existing wallet switches profiles without merging scores. A session or wallet is not proof of a unique human.

Run `node service/plan.mjs YYYY-MM-DD` for a settled day to print an unsigned local rehearsal. Treat this output as private. It contains wallet addresses, integer lamports and separate pending balances for guests who had no verified wallet at settlement. It does not connect to a validator or submit transactions. No automatic guest redemption path exists.

The prototype under `chain/` targets an isolated local validator with Anchor 0.31.1. Use a disposable program ID and sync keys before local builds. The checked-in ID is a placeholder. Run `cargo check` and `anchor build` from that directory with the matching toolchain. For a local integration test register the day number (UTC days since the Unix epoch) and the computed cap, then use the same sponsor to pay each listed wallet. Round seeds are round, authority and little-endian day. Receipt seeds are receipt, round account and winner. The sponsor pays SOL, account rent and transaction fees. The program checks the cap and prevents duplicate recipient payments within that sponsor's round. It trusts the sponsor for eligibility and award amounts. It does not attest to the source of funds.

## Before real funds

This is a test league. Guest profiles can be recreated, and a person may own multiple wallets. Before any paid competition, address multi-account abuse, wallet ownership at the cut-off, disputes, prize eligibility, applicable jurisdiction and compliance, and unclaimed guest rewards. Independently reconcile fees and review result integrity. Test the PostgreSQL path, wallet providers, Pyth and Pump against real fixtures. Compile, test on a local validator, and independently review the program, custody, authorization, execution and transaction reconciliation before considering any live transfers.
