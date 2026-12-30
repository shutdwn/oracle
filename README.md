# Oracle

Oracle is a prediction journal with time capsules, Battles and Oracle ID. The Rewards section adds a free daily forecasting league. Anyone can play. The league never checks token holdings or asks for a deposit.

**Pilot only.** Points and simulated SOL have no cash value. The server has no treasury signing key, withdrawal endpoint or transaction sender. No token or program is deployed.

## Prediction Arena · Season Zero

[Play Oracle](https://shutdwn.github.io/oracle/) opens the shared arena. The earlier Rewards link goes to the same game. The original journal, Battles and Oracle ID live in [Classic](https://shutdwn.github.io/oracle/classic.html). Practice stays local and separate.

| Mode | Duration | Entry window | XP per correct call |
| --- | --- | --- | --- |
| Flash | 15 minutes | First 10 minutes | 10 |
| Hourly | 60 minutes | First 45 minutes | 25 |
| Daily | 24 hours | First 18 hours | 100 |
| Weekly | Monday through Sunday UTC | First five days | 500 |

The opening price of the next Coinbase Exchange candle must exceed the target. Equality is No. The daily community question and its votes lock at 18:00 UTC. The database checks for new rounds every 30 seconds and allows a short delay for opening trades, requesting prices only at new boundaries or for missing data. Missing prices delay settlement. Each answer is final. Players see the vote split only after sealing their own choice. The operator can see stored entries. Results are public after settlement.

Season Zero includes the initial pilot. Existing aliases, daily picks, recovery codes, points and allocations remain. Your profile shows rank, accuracy, streaks, achievements and up to 80 of your latest predictions. The first 100 badge uses the first submitted prediction per profile. A streak counts consecutive correct calls sorted by settlement time, mode and event. Weekly scores reset Monday UTC. A round finishing at midnight credits the previous day. Previous allocations used XP. The Season Zero update assigns 10 Reward Points (RP) per correct choice in the first three submissions for each mode and credited UTC day. A correct daily community question adds another 10 RP. Simulation shares use RP only. Closed calculations stay unchanged. The Rewards screen shows the last 30 settlements. Its JSON export gives daily totals and daily game choices. Details shows all modes.

Keep your recovery code private. It controls your profile, including on a second device. Save it before clearing site data. Use the optional one-time Solana message link only for wallet ownership verification. A wallet can be attached to one profile and cannot sign you in or authorize payments. Public profiles show a verified indicator and omit the address. The network limits, one entry per question, expiring challenges and unique wallet links reduce abuse. They cannot enforce one person per account. The presence counter counts browsers seen in the last two minutes. Activity refreshes once a minute. Share images are rendered locally. X text and image attachment require the player's participation.

## Player rooms

[My room](https://shutdwn.github.io/oracle/#room) opens a cosmetic editor. Select a cloak, choose a pet and its side, and place or swap objects in three display positions. Seven items are free. Seven unlock through existing wins, settled picks, best streak and XP. No inventory changes affect points or funds. Save makes the current design visible via the player's profile and a public room link. Only the visitor session owning the room can save it.

Install [studio.sql](supabase/studio.sql) after hub.sql and then deploy the updated oracle-league handler. The layout is versioned to reject concurrent edits, and achievements are checked against profile_stats on each save. [Studio integration tests](tests/studio-db.sql) run in a transaction and roll back. The separate oracle.rooms table still belongs to duels.

## Oracle 2.0

Install [hub.sql](supabase/hub.sql) after events.sql on a fresh project. Deploy the matching oracle-league function and web assets. [The SQL checks](tests/hub-db.sql) run in a transaction and roll back. Use Node 22 or newer to run `node --test tests/*.test.mjs`.

- [Trending](https://shutdwn.github.io/oracle/#play/trending) sorts open events by real entry counts and then by deadline. Live NHL scores are fetched every two minutes during the scheduled game, expire after five minutes and never reopen entries. The NHL schedule and NOAA roll over twice an hour. A pending feed never counts as a loss. The new Dota 2 challenge uses the last 100 pro games per [OpenDota](https://api.opendota.com/api/proMatches) snapshot every 15 minutes. Rules specify the sampling window and thresholds. The first three recorded qualifying games determine each result. A hit is worth 100 XP. Partial coverage can miss games. Official organizer questions still need evidence from a moderator.
- [Championship](https://shutdwn.github.io/oracle/#cup) counts the first seven settled results each UTC day by settlement time, mode, then event ID. Each correct call is one point. Ties favor fewer counted calls, then lower player ID. Joining a team locks a weekly roster slot through Sunday. The team score includes eligible entries made after joining. RP calculations are unchanged.
- Followers, watchlists, teams, proposals and event comments use the same server profile. Public profiles graph up to 30 recent hit or miss results without exposing the actual choices. Predictor Score uses 100 × (wins + 2) / (settled + 4) rounded to the nearest integer. Prestige badges unlock from wins and best streak. The XP rank controls the frame. In-app alerts require an open session.
- [Event administration](https://shutdwn.github.io/oracle/#admin) checks the server-side staff list. Only a project owner may add verified numeric profile IDs to oracle.staff. Never grant by nickname alone. Staff cannot change account permissions, rewards or player balances. Staff submissions are validated by a separate one-minute job. Manually verify each source, including user proposals. Reject unclear deadlines. Review cancellations as void. Do not follow untrusted links. Public text is escaped and throttled. Guest abuse limits do not prove uniqueness.
- Install from More → Install Oracle. The worker stores a static offline notice and logo only. Network access is required to load scores or submit picks. Keep your recovery code private and store it safely before changing devices or switching browsers.

## World, esports and sports predictions

[Global Events](https://shutdwn.github.io/oracle/#play/world) and [Esports & Sports](https://shutdwn.github.io/oracle/#play/sports) use the same profile and rating as crypto. Standard events earn 50 XP. Daily Challenges earn 100 XP. Event scoring updates wins, streaks and weekly rank on the UTC settlement date. These events do not increase RP, crypto quest counts, referral progress or test-pool shares. The public interface exposes aggregate totals and the viewer's answer. Vote splits remain hidden until entry or settlement.

Apply [the event schema](supabase/events.sql) after season.sql. The separate half-hourly job oracle-event-board reads the official NHL score feed and NOAA planetary Kp data. To populate immediately after setup run `select oracle.event_tick();`. A schedule change voids a hockey question. NOAA requires eight distinct readings. An unavailable source delays settlement, and unanswered results expire as void after seven days. Run [the transactional checks](tests/events-db.sql) to test event access and XP.

Curated events require organizer verification. After the review time, an operator with database owner access reads the event rule, verifies the organizer's published result, and runs `select oracle.resolve_fixture(item, verdict, note, proof);` using the event ID, 'yes' or 'no', a concise result and its HTTPS evidence URL. Use 'void' for cancellations or inconclusive results. There is no player-facing settlement action. A settlement is final. Add future fixtures with a unique slug, explicit UTC lock before the event and a review time after the expected result.

## Season Zero features

- Daily quests award 25 XP for five submissions, 50 XP for a daily streak of three settled hits, 10 XP for voting, 75 XP across all available modes and 100 XP for finishing all four. Saturday and Sunday exclude Weekly. XP automatically unlocks 30 levels at 100 XP each. Each group of five adds an avatar, frame, banner, title and share-card palette.
- Profile referrals qualify after three different completed rounds, independent of outcomes. The inviter earns 50 XP. Only a new profile can set its inviter. Referrals do not affect RP or confer any financial benefits.
- Private and targeted duels use independent picks on an upcoming Flash round. Both players seal three directions before it opens. Score comparisons are server-side and based on the same three close prices. The separate PvP board awards three for a win and one for a draw.
- Price cards use the Coinbase Exchange public WebSocket and recent minute candles as a fallback. A scheduled refresh runs once per minute when players are active. The ticker is informational. Only verified opening prices settle a round. Intelligence includes settled picks over 30 UTC days.
- Notifications are local to each device while the page is open. The theme, notification history and referral preference live in browser storage. The token screen has no mint, treasury or payment controls.

## Shared service

The GitHub Pages build calls the Supabase function in [supabase/functions/oracle-league](supabase/functions/oracle-league). The browser generates a random 32-byte key, stores it locally and sends it over HTTPS to the function. The function hashes it and passes the digest and allowed action fields to a service-only Postgres RPC. For rate limiting, write requests also carry a server-derived network digest. Expired counters are removed by the scheduled job. Never log request bodies. The same-origin browser storage is shared with other pages under this GitHub Pages host. Use a dedicated origin and stronger identity and anti-abuse controls before considering anything of value.

[The schema snapshot](supabase/schema.sql) documents the installed objects for a fresh Supabase database. Apply [the arena extension](supabase/arena.sql) after the original schema on a fresh project. It replaces the scheduled job with oracle.arena_tick(). Then apply [the Season Zero update](supabase/season.sql) and run [the rollback suite](tests/season-db.sql) against an isolated copy. See [the arena checks](tests/arena-db.sql) for a transaction that rolls back sample records. The Edge Function uses runtime credentials, with guest authentication in the function itself. Keep server credentials out of the browser. Only the Pages origin is allowed by CORS. The original [daily test](tests/shared-db.sql) exercises the initial schema before the arena extension. It rolls back sample data.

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

## Orbi · Oracle's mascot

Orbi is the keeper of the observatory. Keep the violet hood folded to the viewer's left, a mint four-point star on the viewer's right, two mint capsule eyes inside a dark face, and a pink scarf held by a round gold clasp. The ball is a prop. Player cloaks can vary in the room.

- Use `arena/mark.svg` in navigation and in browser tabs. The eyes and star are enlarged for small sizes.
- Use the square `arena/orbi-512.png` for profile pictures. The default avatar uses `arena/orbi-192.png` and retains the original seer ID.
- Use `arena/orbi.png` for the transparent character and `arena/orbi-cover.jpg` for the 3:1 banner. Equipped season banners take priority.
- Open **Meet Orbi** from the arena footer for the downloadable artwork.

## Challenges, divisions and the gallery

Install `supabase/orbits.sql` once after studio.sql. Deploy the matching handler and index for oracle-league before publishing the arena. The dispatcher continues to serve older clients. Test with `node --test tests/*.test.mjs` and run `tests/orbits-db.sql` in a populated installation. The database test rolls its temporary profiles and picks back.

- [Orbi Challenge](https://shutdwn.github.io/oracle/#challenge) freezes five contiguous historical Coinbase windows at the first launch each UTC day. Each uses 17 Flash opening prices and one hidden finish, with a ten-second deadline per chart enforced in Postgres. Reloading keeps the same run. No XP, RP or standing changes. Accuracy totals include submitted answers only.
- [My Predictions](https://shutdwn.github.io/oracle/#picks) serves the signed-in player’s paginated timeline across all sources, active timers, settled picks, wins, and accuracy by category. Void and pending calls stay out of accuracy. From an open sealed pick, the owner can issue a single-seat Beat My Prediction link. Only participants get the two answers after settlement. The guest entry is a separate friendly comparison, with no additional XP or RP.
- [Leagues](https://shutdwn.github.io/oracle/#cup) use the existing seven-eligible-results-per-day weekly standings. The last completed UTC week selects Bronze, Silver (5 points), Gold (10), Diamond (17) or Oracle (25). Earlier qualifying weeks keep prizes available. Save a [room](https://shutdwn.github.io/oracle/#room) to enter the gallery. A profile can like another published room once, or remove its like. Ambient light follows device time.
- [Oracle Wrapped](https://shutdwn.github.io/oracle/#wrapped) presents this week or the previous Monday–Sunday UTC recap. Prediction XP excludes referral and quest bonuses. Streaks are counted within the selected week. The placement is the actual cup position. Weekly, friendly and challenge cards are drawn locally. Sharing is always initiated by the player.
