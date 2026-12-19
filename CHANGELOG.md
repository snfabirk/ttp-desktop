# Internal Changelog

## 6.34.2 - 2026-12-19
- Fix (a friend saw a server drop while on a working Discord call): one failed check was enough to show "Server unreachable"/"Offline" for 15+ s. While connected, cloud.js now needs three failed checks in a row (3 s apart) and concurrent checks share one run. Failure reasons are logged locally in ttp-data/connection.log (100 KB, one .old file).
- Fix (server only, supabase/015): opening 90 boosters at once (630 stickers) hit the plausibility guard (400 stickers/day) and the upload was refused. Opening owned boosters no longer uses sticker budget; budgets now 200 boosters / 1400 stickers a day (Arena split chests did not fit either). Rejected uploads are also written to connection.log.
- Economy fix (user + friend): selling dupes of regular sets paid back ~140 coins per all-dupe pack, but a 5-pack costs 120 per booster = endless coins. Dupe prices are now per set type (stickers.dupeRefund(set)): regular 2/4/25/150/200 (~72 = 60 %), special unchanged 3/8/50/300/400 (~140 of 240 = 58 %). Applies to dupes already owned. Album + shop read the values from the set (boosterSetsView.dupeRefund).

## 6.34.1 - 2026-12-16
- AFK protection never applies when I was AFK myself (`wasAfk` on me) - Riot could also set hadAfkTeammate on an AFK player's teammates and in theory on me. Recent games tag now reads "🛡 AFK · ±0 LP"; tooltip/hint say it only counts for AFK teammates.

## 6.34.0 - 2026-12-16
- Arena AFK protection (user): a game counts as AFK when Riot sets `challenges.hadAfkTeammate` on me or `wasAfk` on anyone in my subteam (duo or trio, queue 1740/1750). AFK game with a loss (base <= 0): 0 LP, skipped by the streak (doesn't break it) and by the form window. AFK wins count normally. History entries carry `afk: true`; "Recent Arena Games" shows "🛡 ±0 LP" with a tooltip; rank hint explains it. Only new games - already processed games are never recalculated.

## 6.33.0 — 2026-12-16

- Arena split rewards (user): chest per finished split = 3 boosters x rank step of the peak (Iron 1 ... Challenger 10) of EVERY released set incl. special (progression.claimSplitReward, state.arenaSplitRewards[splitId], once per split per account; POST /api/arena/split-reward validates via arenaRank.splitReward on the stored archive). Fits the Supabase booster budget (60/day, 3 days).
- Ladder promos P13-P16 (ladder-gold/platinum/diamond/master) in the free 2x2 of the promo binder: earned by the best Arena rank in any split (arenaRank.bestTier over linked summoners, promoCtx.arenaLadder). Art: theme-lab/promo-binder.html "The Ladder" (ponies centered per card, user), ported into public/promos.js. Promo binder is now full (16/16).
- arena.html: Split History card (tiles current + past splits, claim button, chest overlay with shake/open, packs fly to the Album tab), placed under the rank card (with a run: under the top row). profile.html: widget "Arena Splits" (2x1 / 2x2 with best split).
- Feedback round (user): split intro says "Arena split" everywhere; with a running Arena challenge the intro shows a green note that the challenge keeps going (count/target) - only the rank resets. Split History scrolls sideways when it overflows (arrows + edge fades + mouse wheel, ResizeObserver because the card is laid out while hidden). Widget shows current + 3 past; with more than 4 splits current + 2 past + "+N older" chip (list in tooltip).
- Layout round 2 (user): top row = rank 40 % / challenge 40 % / current-split tile 20 % (without a run: rank 80 % / tile 20 %, #rankRow); the tile shows only split + days left; unclaimed split chests = gold count badge on its corner (reward so far lives in the history's NOW tile), click = Split History as a modal (moved to body - .content is transformed). Final/current rank is the showpiece everywhere (history tiles + widget emblem/label), peak only small below; widget "best split" = best FINAL rank; 2x1 widget compact.
- Set announcement: Ranked Climb announced (popup) 2026-12-18, releases Fri 2026-12-25 00:00 Berlin. ANNOUNCED rows are now just { id, release }: popup/shop card/sign-up start exactly 7 days before, or right with the update if the date is closer. Lock In stays in the pool (12-week fallback).
- Test hooks (only TTP_TEST_NO_PUSH): demo summoner 'ttp-demo-arena' (no Riot calls, shown in /api/auth/me when no Riot account is linked, used for profile stats); scripts/test-account.js `arena demo|clear`.

## 6.32.1 — 2026-12-16

- Fix (user): promo binder - hover tips of empty promo slots in the left column reached left under the binder rings (rings z-index 3 above the right page's stacking context). album.html: tips in the first column now align left (open to the right), last column align right. Also fixed theme-lab/promo-binder.html init order (render() ran before `owned` existed -> TypeError, grid empty).

## 6.32.0 — 2026-12-16

- Arena splits (user): 3 splits/year by Berlin calendar (Jan-Apr, May-Aug, Sep-Dec). arenaRank.js: state gets split/splitGames/splits(archive: id, final, peak, games; max 24)/boostTarget. rollover() runs persistently only in addGame (driven by game time, so a late game of the old split still counts there if no new-split game came first; games older than the current split are ignored) and virtually in view(now). New split -> Iron IV 0, peak reset, boostTarget = start value of the TIER the last split ended in (only if games were played that split). Split boost = base placement LP x (1 - value/target) on gains only (100 % at Iron IV 0, linear to 0 at the target tier). Old states: splitGames = games, split = split of since. view(): split {year,n,endsAt,games}, boost %, boostUntil, pastSplits. arena.html: rank sub "Split n · year (x days left)", gold boost line (split boost/streak/hot form), "New split" overlay once per split (reuses promotion overlay with custom text), rank anim starts from Iron IV across a split change, LP tooltip shows split boost. Sim (user's distribution, ended Gold): back in Gold after ~36 games (48 without boost). Split rewards: NOT built yet, waiting for the user's pick (must not be missable).

## 6.31.0 — 2026-12-16

- Arena rank (user: 140 games -> Gold III, too slow/too much RNG): analysis of the user's 137 games (avg place 3.31) showed the LP table works as designed (random = Gold, Gold EV ~+2/game for them) but feels too strict. Added two bonuses in server/lib/arenaRank.js (bonusDelta): streak bonus (consecutive positive-LP games: +4/+8/+12 extra from the 2nd) and form bonus (last 15 places incl. current, min 8, better than per-tier FORM_NEUTRAL -> gains x(1+f), losses x(1-0.6f), f<=0.5). LP_TABLE unchanged. Only new games - already processed games are never recalculated (user decision: no rank recalculation for anyone). History entries now store base/form/streak/streakBonus; view() exposes bonuses/streak/form. Sim (800 runs): random 3.5 -> Plat II (was Gold I), user 3.31 -> Emerald IV (was Plat II), avg 2.58 -> Master ~200 (was Master ~36), weak 3.92 -> Gold IV (was Silver I). arena.html: rank sub shows streak/hot form, 🔥 + tooltip breakdown on LP tags, hint explains bonuses.

## 6.30.2 — 2026-12-14

- Fix (user): taskbar showed the Electron icon instead of the default/equipped app icon. The app never set an AppUserModelID, so the installed app and dev test instances (electron.exe) shared Electron's default ID and Windows cached the Electron icon for it. electron-main.js now sets app.setAppUserModelId('com.fabian.threetrickpony') when packaged (= appId of the installer shortcuts, so the taskbar uses the shortcut icon that updateShortcutIcons keeps in sync) and '...dev' for test instances.

## 6.30.1 — 2026-12-12

- Fix (user): Complete Sets / Master Sets widgets cut off the list at the bottom (e.g. 2x1) - and new sets keep coming. fitSetLists() now shows as many rows as fit the widget (sorted: done/master first, then most progress) and turns the rest into "+N more sets · X done - hover to see all"; hovering shows the full list as a card (outside the widget, above/below it). Re-fits after render, live resize and window resize.

## 6.30.0 — 2026-12-11

- Offline mode (user: internet drops / router resets must not sign you out, show "offline" in a corner, retry until the server is back, browsing allowed, no buying): cloud.js checks the connection every 15 s while offline/unreachable (5 min otherwise, replaces the fixed interval). Back online -> flushPending pushes the dirty progression + pending challenge runs, and a pending session restore reconnects immediately. Server middleware NEEDS_ONLINE refuses shop buy/spin/consumables, booster buy, selling dupes, set sign-up/claim, friends, gifts, trades, chat, account/summoner changes and challenge/arena starts with 503 {offline:true} while offline (the shop rotation follows the local clock, so offline buying could be abused). Equipping, opening owned boosters, claiming pass rewards and browsing keep working and sync later. nav.js: the old offline banner is now a small pill in the bottom-left corner (above every popup, tooltip explains what waits), it polls every 8 s while offline and shows "Back online" for 2.5 s, then republishes the public profile (force). The rejected-upload banner stays.
- Test tool: `node scripts/test-account.js offline on|off` simulates a connection drop in the test instance (flag file; only honoured with TTP_TEST_NO_PUSH=1). Tested: offline equip -> dirty -> pushed after reconnect (test account, real cloud); pill/back-online in the test instance; shop buy -> 503 offline.

## 6.29.1 — 2026-12-11

- Fix (user): after the v6.29.0 update the theme was reset to Classic. The saved session couldn't be restored at startup (likely the refresh token was revoked after a test instance reused a copied session), so the server ran without an account: progression = the empty local fallback state (a new progression.json in ttp-data), /api/theme-access answered "no themes" and checkThemeAccess() set the theme to Classic. The equipped cosmetics in the user's own progression file were untouched. /api/theme-access now answers 401 without a signed-in account, so the theme stays.
- Fix (user: "nach einem Update sollte ich mich nicht neu anmelden müssen, das möchte auch kein anderer erleben"): a network/server hiccup at startup (expired access token + refresh not reachable, e.g. right after the restart of an update) looked like "signed out" (supabase keeps the session but returns session: null + AuthRetryableFetchError) -> sign-in page. Now restoreSession goes on with the cached profile (offline) and retryRestore() reconnects in the background (every 65 s, supabase blocks repeated refreshes for 60 s after a failure). Tested with the test account: expired token + network down -> stays signed in, reconnects after the network is back. auth-session.json is now written atomically (temp + rename) with a .bak of the last good state, so closing mid-write (update installer) can't lose the session; the .bak is deleted on sign-out.

## 6.29.0 — 2026-12-11

- Smooth wind-down instead of abrupt stop (user: "nicht einfach unclean stockt, sondern auslaufen oder langsam aufhören", also all small animations). theme-fx.js: on idle every infinite CSS animation is braked via playbackRate over 1.8 s (smoothstep), only then `fx-paused` is set. Restart ramps back up over 0.7 s. SVG-SMIL (Ectoplasm) is stepped by hand via setCurrentTime. `window.TTPFxClock` (now()/speed) drives the canvas loops of borders/frames (shop-cosmetics, cosmetics-2027-01, Widow spider). `html.fx-calm` during wind-down: the Winter Village CSS snow keeps falling and fades out instead of braking. "Animations: Off" is still an instant stop.
- Theme scenes no longer fade out to the plain gradient on idle. Scene time brakes over 2.4 s (frame(dtScene, tScene, dtReal), ctx.idle()/ctx.calm()). Transient things stop spawning and run out in real time (holdOpen): Christmas Eve snow (shader uStop/uStart: no new flakes, the rest fall and fade over 5 s, snowfall restarts from the top), Aurora snow fades, Neon/Cyberpunk rain stops and gliders/cars fly out, Abyss bubbles rise out and the lure goes dark, Magma embers burn out, Starfall has no new shooting star, Koi ripples finish, Sky Isles birds fly on and fade, Haunted ghosts dissolve (they rematerialise on return) and there's no new lightning. Then the last calm frame stays (redrawn after a resize). Dragon Parade = selfSettle: after the dragon has left, the lanterns damp out to hanging and pearl/drum slow down before it sleeps.
- supabase/014-hidden-test-account.sql (user runs it): hidden_accounts. ttp_chattest is invisible to everyone except the developer and its friends (profiles RLS), can't be added and can't add anyone, and stays only in the developer's friend list.

## 6.28.0 — 2026-12-11

- Profile widgets (user: "130 games / 1100 kills - wo gehört das hin, seit es Arena und Solo/Duo gibt?"): mode tag (Solo/Duo blue dot, Arena orange dot; text in --text-dim, colour only on border/dot so it reads in every theme) on every mode-bound widget in every size - in the title row, above the number in 1x1, top-left corner on splash widgets, next to the rank. All 1x1/2x1 labels rewritten to stand alone ("Games played", "Kills in N games", "Challenge trophies", "Days since 1st challenge", "1st places in N games", "Champs with a 1st place", "Ø placement", "Profile level", "<Month> pass tier", LP Bank "64/100"). 2x1 rank = tier / LP / tag on separate lines (wrapped before), Pool 1x1 = 3 overlapping portraits + role. Groups renamed: Stats -> Solo/Duo (now incl. Trophies, Days, LP Bank), Progress -> Account; "On Plan" -> "Pool Games", "Current Pool" -> "Challenge Pool". Empty states checked (Most Played 1x1, Arena Titles without data).
- Includes 6.27.1 (avatar fix, below).

## 6.27.1 — 2026-12-11

- Fix (user): profile picture showed the January pass Lucky Pony outside the editor, the old picture inside it. The v6.27.0 preview test instance had written the avatar to the real Supabase profile (cloud.setAvatar was the only cloud write without the TTP_TEST_NO_PUSH guard); pages show profiles.avatar, the editor shows the local equipped.avatar. setAvatar now respects noPush, and activate() re-aligns profiles.avatar to the equipped avatar on every sign-in/start.

## 6.27.0 — 2026-12-11

- January 2027 pass "Lunar New Year" (user's theme pick 2026-12-11, drafts theme-lab/2027-01-spring.html + 2027-01-dragon.html approved after several feedback rounds), active from 2027-01-01: tier 5 border Red Envelope, 10 frame Paper Cut, 13 avatar Lucky Pony, 15 theme Spring Courtyard (courtyard with moon gate, red door; easter egg: knock 5x -> doors open + fireworks), 20 border Golden Coil (gold dragon circling the picture, canvas), 22 avatar Jade Steed, 25 frame Dragon Crest (gold dragon lying on the top edge, hover tilt, optional background), 30 animated theme Dragon Parade (alley at night, dancing dragon chases the pearl/cursor, lanterns, firecrackers; easter egg: drum 5x -> rear + roar + colourful fireworks above the UI + gold rain).
- New public/dragon-render.js (shared dragon renderer: tube body from pre-rendered scale tiles - the draft ran at 7 fps before that), cosmetics-2027-01.js, theme-2027-01.js; CSS in cosmetics.css / style.css; previews for pass/shop hovers.
- theme-fx.js: scenes may implement holdOpen() and read ctx.awake(); on idle ("only while using") the dragon first flies out and the cracker particles fade, then the scene sleeps; it flies back in when the cursor returns (user request).

## 6.26.1 — 2026-12-11

- Fix (user): Arena daily/weekly quests only updated after reloading the page. The live refreshes (3 s champ-select watcher on a new game, back-in-window, 2-min rank poll without a run) got `quests` from /api/arena/progress but ignored them; new applyQuests() in arena.html takes them over and re-renders.

## 6.26.0 — 2026-12-08

- Riot legal notice ("isn't endorsed by Riot Games ...", required for Riot API products; was only in README.md) now in the app: small text at the bottom of login.html and below Apply/Close in settings.html. Prep for presenting the project publicly (user plans: Riot Third Party Dev Discord etc.; code signing postponed - no paid cert until there are testers).

## 6.25.0 — 2026-12-08

- Support mailbox (user created support.threetrickpony@gmail.com): used as Supabase Custom SMTP sender (smtp.gmail.com:587, Gmail app password entered by the user in the dashboard) and as the public support address. login.html: "Forgot password?" visible again, reset form shows the support address for accounts without e-mail; "(coming soon)" removed from the e-mail hints (login + account). settings.html: new "Support" group with the address + Copy button. Reset mail template (must contain {{ .Token }}): supabase/email-templates/reset-password.html.
- Reset mail landed in GMX spam (user test 2026-12-08): reset form + "Code sent" button now mention the spam folder; template rebuilt as table layout with inline styles (it rendered as one block).
- Settings: "Contact & Support" group moved to the very top (user request).
- Fix (multi-monitor): the Settings window used center: true and always opened in the middle of the primary screen, even with the app on another monitor. New centerOnMain() in electron-main.js centers child windows over the app window, clamped to that monitor's work area; the update window uses it too.

## 6.24.0 — 2026-12-07

- Summoner linking UX (user: "5 mins alle 10 sekunden auf check now klicken ist abturnend"; RSO/third-party-code discussed and rejected - keep the icon method): the icon check now runs in the app process (cloud.js runVerifyCheck: every 10 s for the first 5 min, then every 20 s, until the 30-min expiry), independent of the account page; a Windows notification ("Summoner linked") fires on success. /verify/check without `manual` only returns the local state (no Riot call); `manual: true` forces a check (max every 5 s). New GET /api/riot-accounts/verify/status so the account page restores a running check after page changes. Account page: calm waiting box (spinner, elapsed timer, progress bar towards ~5 min, "This takes about 3-5 minutes", last check time, hint after 7 min), "Check now"/"Cancel" demoted to small buttons. Pending checks are cleared on sign-out.

## 6.23.0 — 2026-12-07

- Developer contact (user request: "alle Spieler sollen mich als Dev als Freund haben, nicht löschbar, zählt nicht als Freund sondern Rubrik Dev"): supabase/013 ttp_dev_id() (= the user's account) and is_friend() is true for any pair containing the dev, so profile visits, gifts, trades and chat work without a friendship row. listFriends returns it as `dev` (filtered out of friends/requests, no remove button, own "Developer" section); the dev himself gets "Player chats" (chat_partners() minus friends) instead. Privacy note: the dev can open every player's public profile snapshot.
- Chat (user request): table chat_messages (RLS read own / insert only to is_friend; no update/delete grants; created_at forced, read_at only via mark_chat_read(); 1-500 chars, no control characters; 15/minute + 500/day via ttp_rate_limits; Realtime). chat_unread() for badges. App: /api/chat (history, after=id), /api/chat/send; nav.js chat window (bottom right, Enter = send, Shift+Enter = new line, text only via textContent), "💬 Chat" in the friends detail view, 💬 button on a visited profile, unread counts per row + on the Friends tab, live via Realtime -> SSE chatPing and a 15 s poll while open.
- Chat window UX (user feedback in the test instance): starting a chat collapses the friends list; "–" minimizes to a name tag in a bottom bar (unread count, red border), "✕" closes (history stays online); bar order is fixed (first chat rightmost, new ones added to the left, a reopened chat returns to its slot); open/minimized chats survive page changes (localStorage ttp_chats, sanitized on read). Friends dock order: Developer, Requests, Sent, Friends. The dev stays addable as a normal friend (then also listed under Friends); the dev himself gets a collapsible "All players" list (profiles minus friends/requests, chat partners + unread first).
- Fix (server only, supabase/012): the plausibility guard counted the whole state as growth on the INSERT pass of the app's upsert ("items grew by 32"); now skipped when the row exists, budgets reset.
- PGlite suite now runs the app's real upsert: 66/66 (20 new chat/dev cases incl. spoofed sender, backdating, editing/deleting, reading others' chats, rate limit).

## 6.22.0 — 2026-12-07

- Anti-cheat (user chose "Icon + Auto" and "Plausibilitäts-Wächter"):
- Riot account ownership is verified server-side: Supabase Edge Function supabase/functions/riot-link (start: account-v1 + summoner-v4 with the product key from secret RIOT_API_KEY, random starter icon 0-28 != current, row in riot_verifications, 15 starts/hour; check: icon == target -> insert riot_accounts with the service key). 011 drops the "riot: insert own" policy, so clients can no longer link any puuid. App: cloud.riotLink() via supabase.functions.invoke (error body parsed from error.context); if the League client is logged into that account, lcu.setProfileIcon(target) sets the icon automatically and restoreIcon() puts the original back on success/cancel/expiry (only if the client still shows the target icon). New /api/riot-accounts/verify/cancel. Linking no longer needs the user's own Riot key. The old instant "client is logged in" link is gone (cannot be proven to the server without sending Riot tokens); Riot's summoner-v4 can lag >5 min.
- Plausibility guard (011): BEFORE INSERT/UPDATE trigger on progression for JWT role anon/authenticated (read from request.jwt.claims - current_user is the owner inside SECURITY DEFINER). Token buckets per user in progression_guard: per day xp 40k / pass 40k / coins 30k / stickers 400 / boosters 60 / items 20 / promos 10 (real best day: ~16.3k XP); catch-up 14 days for xp/pass/coins (games credited later), 3 days for the rest (in-app actions only); accounts younger than 2 days start with 1 day. Received gifts / decided trades since the last upload do not use budget. Types/ranges checked, updated_at forced to now(). Rejection -> 'TTP_IMPLAUSIBLE: ...', cloud.js keeps the state dirty and nav.js shows a banner ("tell the developer") instead of failing silently.
- Ownership: gift insert trigger (online boosters[set] minus gifts sent since the last upload >= qty, created_at forced), trade insert trigger and decide_sticker_trade (now plpgsql) check stickers per (set, n, fa) SUMMED over all lines (first draft checked line by line - 10+9 of an 18-stock passed) minus own open offers / accepted trades since the last upload. cloud.js withPushHold(): no progression upload while a gift/trade is being checked (otherwise the already-reduced state could reach the server first).
- Tested in PGlite (Postgres WASM) with a Supabase-like setup (roles, auth.uid, JWT claims, all migrations, 010+011 re-runnable): 36/36 scenarios (cheats rejected, normal days/catch-up/decreases/dashboard/received gifts fine). ttp_metrics on the real progression: xp 192079, pass 186359, coins 2177, stickers 372, boosters 7, items 32, promos 1.

## 6.21.0 — 2026-12-07

- Security pass before going public (user: "ALLES durchgehen und sicher machen"). Found and fixed:
- Local server listened on ALL interfaces (app.listen(PORT) without host) - anyone in the same (even public) Wi-Fi could call the whole API: change password/e-mail (account takeover), wipe progression, send away boosters. Verified live: the installed v6.20.1 answered on 192.168.178.22:3000, and Windows has inbound firewall rules for it on "Public". Now binds 127.0.0.1 + ::1 only.
- CSRF / DNS rebinding: any website open in a browser could fire POSTs at localhost:3000 (no-cors) or rebind a domain to 127.0.0.1 and read responses. New middleware: Host must be localhost/127.0.0.1/[::1]:PORT, /api rejects foreign Origin and Sec-Fetch-Site other than same-origin/none (electron-main's Node fetch sends neither -> still allowed). Plus nosniff, X-Frame-Options DENY, no-referrer, CORP same-origin, x-powered-by off.
- XSS from other players: friend snapshots (public_profiles.data), activity, trade/gift messages and profiles.avatar are freely writable by any account via the REST API and were put into innerHTML -> script in the victim's app with full access to its local API. Fixes: (1) strict CSP with per-request nonce (server injects nonce into every <script> of served .html; script-src 'self' 'nonce-...', no inline handlers, object/base/frame none); the 6 inline onerror/onload handlers replaced by data-fallback / data-loaded-class + capture listeners in nav.js. (2) cloud.js cleans all foreign data (cleanForeign strips < > " ` recursively, cleanAvatar/cleanName/cleanMsg, needId UUID check on every id from the pages - also closes PostgREST .or() filter injection in sendFriendRequest). Verified in the test instance: injected <img onerror>, javascript: link and inline <script> all blocked (3 CSP reports), all 14 pages load without a single CSP violation.
- Gift from a malicious friend with set_id "constructor"/"__proto__" would corrupt the local progression (boosters[set] += n on a prototype key). receiveGiftBoosters now only accepts clean ids (known set or already owned) and qty 1-10.
- Electron: sandbox: true on all windows, navigation/redirects only within the app origin, window.open + <webview> denied, all permission requests/checks denied, every ipcMain.on/handle only answers frames from the app origin.
- Electron 32.3.3 -> 45.6.1 (13 majors of Chromium security fixes; 32 was in npm audit as vulnerable), electron-builder 25 -> 26.18, electron-updater 6.8.11, npm audit fix (ws DoS, body-parser DoS, qs). Production deps: 0 known vulnerabilities; remaining audit hits are build-time only (tar/glob inside electron-builder).
- Supabase migration 010-security-hardening.sql (user runs it): login_email returned ANY user's e-mail when called with pass = null (NULL comparison) -> fixed with "is distinct from" + null/empty check; brute-force lockout (10 wrong passwords / 15 min per real username, table login_failures, RLS without policies). Ownership columns frozen by trigger for anon/authenticated (friend-request addressee could rewrite requester = force a friendship with anyone; riot_accounts/challenge_runs puuid moves). challenge_runs insert only for puuids linked to the own profile. Rate limits (30 gifts/day, 20 open + 60/day trades, 30 pending friend requests), JSON size limits, avatar format, is_friend no longer callable by anon.
- Not fixable client-side (documented for the user): progression is client-authoritative (a modified client can give itself coins/stickers and gift/trade them to friends); Riot account ownership check runs in the app only, so the DB accepts any puuid (summoner squatting) - needs a Supabase Edge Function with a server-side Riot key.

## 6.20.1 — 2026-12-03

- Arena chain data in the cloud (user): titles + ever-won champions per summoner moved from the local ttp-data/arena-stats/<puuid>.json into progression.arenaChain[puuid] (= synced to Supabase with the account progression). progression.getArenaChain/mergeArenaChain (add-only, writes only on change). arenaStats reads the old local file once, merges it into the account and deletes it. Unit-tested with an isolated TTP_USER_DATA_DIR: migration, add-only merge, titles/unlocks unchanged.

## 6.20.0 — 2026-12-03

- Arena challenge chain (user: "die challenge dauert so schon unendlich, 74 games, 12x erster"): Riot God always open, Elder God needs Riot God cleared, Ultimate God needs Elder God (arena.unlockedVariants; cleared = arena-stats titles + run.cleared, which travels with the run to the cloud). Carry-over: arena-stats/<puuid>.json now also keeps won{} = every champion ever won in an arena challenge (survives resets); newRun(variant, champs, now, carried, prefer) builds the pool from carried first (shuffled, capped at target), then prefer, then random fill, and marks the carried ones as won (run.carried = count). Elder = 60 carried + 40 new, Ultimate = all champs with the 100 already won.
- Completed run card shows "Next: Elder/Ultimate God" with a Start button; /api/arena/start now allows replacing a completed run with its next step and refuses locked steps (409 "Clear X first."). Pick view: locked cards greyed with a lock line, "✓ N already won - carried over" on unlocked cards.
- Downgrade (user: friend started Ultimate God before the chain existed): loadArenaRun (used by /run, /progress, processArena, /start) moves a run on a locked step to Riot God in place (downgradeRun: since/processed/reroll kept, pool built from all won champions + the still-open rolled pair, played pair kept so its result is still evaluated) and sets run.downgraded. arena.html shows a centered overlay in the style of the Arena Rank demotion (old icon sinks, ⚡ drops in, red "Challenge moved down", chain line, green "✓ N carried over" box) until "Got it" -> POST /api/arena/downgrade-seen. Tested in an isolated test instance with the real arena run switched to Ultimate God: 12 won -> Riot God 12/60, overlay as intended.
- Last champion (user question): with one champion left only the left reel rolls; the right reel keeps its space (layout-shift pattern) and shows a dashed 'Last champion - nothing left to roll here' box. Reroll is now refused/disabled when nothing else is open besides the current pair (canReroll(run, today, champions); 1 or 2 left) - note 'No other champions left to reroll' (view.rerollUsed separates it from 'Reroll used today').

## 6.19.2 — 2026-11-29

- Arena results arrived late (user: "refreshed nicht mehr nach einer Runde"; real data: game ended ~04:01Z, evaluated only at 04:14Z). The page polls pause while the window is occluded (in game / League client in front) and the background scan runs every 15 min - and since v6.18.4 nothing happens server-side at game end anymore. New huntArenaResult in the LCU watcher (server.js): once the client says an Arena game is over, the server itself asks Riot after 45 s and then every 60 s (max 25 min) until the game is there - processArena (challenge) + processArenaRank. Works without an Arena challenge too (watcher now looks at all linked accounts). arena.html: when the window becomes visible again with a pending result, it fetches right away instead of waiting for the minute poll.
- Second half (user: Refresh button showed the data instantly, also in earlier rounds): the 3 s live poll only reloaded when roll seq/played changed - a newly evaluated game (other champion, or only the rank) never triggered a reload. /api/arena/live now returns a stamp (challenge processed count : rank processed count); the page quick-reloads when it changes, also without a running challenge. Tested in the test instance: game written into the rank data -> animation + new LP within ~3 s without reload.

## 6.19.1 — 2026-11-28

- Arena Rank LP animation (user: on a new result, short, goes away by itself): arena.html remembers the newest seen game per summoner (localStorage ttp_arena_rank_seen_<puuid>; first visit = no animation). New games -> playRankAnim(from = 'after' of the game before them, to = current, delta = sum): card glows green/red/gold, '+28 LP' pops top right (2.4 s, fades), LP counts and the bar runs; division change = bar to 100/0, emblem swap with a bump, then up to the new LP. Waits until the card is visible (window shown, view switched). recent[] in the rank view now carries 'after'. Rank card moves next to the challenge progress even when the quick reload answers first. Division/tier change (user): afterwards a centered overlay over the blurred page (blur 12px) that stays until 'Continue' - promotion: old emblem shakes and fades, flash, new emblem with rotating gold rays ('Promoted' / 'New tier'); demotion: red, old emblem sinks away grey, new one drops in ('Demoted'). LP per game moved out of the rank card (user: card = rank only) into 'Recent Arena Games' under the placement (rank view 'deltas' matchId -> LP; only games since the rank start). New 2-min poll while the arena page is visible (full progress) so results show up without reloading.

## 6.19.0 — 2026-11-28

- Arena Rank (user idea, "like TFT"): server/lib/arenaRank.js. Own ladder Iron IV..Diamond I (100 LP/division), Master open LP, GM from 200, Challenger from 500. LP per place 1..6 per tier (LP_TABLE): Iron/Bronze still + on 5th, Silver + down to 4th, Gold = TFT line (3rd +, 4th -), Emerald+ only top 2 gain. Simulated 300 games: random placements -> Gold, avg ~2.9 -> Emerald/Diamond, avg ~2.2 -> GM/Challenger, weak -> Silver/Bronze. Everyone starts at Iron IV 0 LP (user: no placement games, the climb is the point; first draft had 5 placements seeding up to Plat IV). TFT-like demotion shield (a loss floors at 0 LP; a loss at 0 LP demotes, landing at 100+delta). 8-team lobbies scaled onto the 6-slot table. Remakes ignored. Counts only from the first run of this version (since; no old match history), all Arena games independent of the Arena challenge. processArenaRank in server.js runs in the account scan + /api/arena/progress; view in arena payload (rank) and profile stats (arena.rank).
- arena.html: rank card (emblem, LP bar, peak, last 6 games as LP chips, "?" with the LP table of the current tier). With a running challenge it sits next to the challenge progress card (#topRow, user); without one it stands alone above the pick view.
- arena.html roll card more compact (user): reels left/right with a round 70 px Roll/Reroll button between them, tiles 76 -> 58 px, notes moved into the card header (card ~275 -> ~157 px tall).
- profile.html: Arena Rank widget (1x1, 2x1, 2x2 like Current Rank).
- Test-instance safety: cloud.publishProfile, settleTrades and claimBoosterGifts are now no-ops with TTP_TEST_NO_PUSH - a test instance could otherwise overwrite the real public profile or swallow real gifts/trades.

## 6.18.6 — 2026-11-27

- What's New pulse (user: keeps blinking although already viewed): stored last-seen was correct (6.18.5), but every release - even refinement/bug-fix-only ones (4 today) - restarted the pulse. Now it only pulses when a version newer than last-seen (up to the running app version) has notable text. Opening marks seen synchronously (CHANGELOG[0]) before the async app-version write; a storage listener stops the pulse in other open windows.

## 6.18.5 — 2026-11-27

- Arena (user): shrinking the window narrowed the roll reels, but the strip kept its pixel offset from render time, so the gold marker ended up over a different champion. Strip now anchored at left: 50% of the reel and stripX no longer depends on reel width (start position = reel width / 2).

## 6.18.4 — 2026-11-27

- Arena (user): the champ select watcher no longer rolls a new pair as soon as the game with the pair ends (removed v6.16.0 step 0 in arenaChampSelectTick). A played/spent pair now gets its successor only in the next Arena champ select (step 1, needsRoll); manual Roll button still works. In-game hint text updated.

## 6.18.3 — 2026-11-27

- Hotfix (user: column 2 of the promo binder narrower): the 14 px gap between the 2x2 pictures was a margin on the column-2/row-2 slots, which the grid subtracted from the card itself; empty slots were also content-box (padding + border made them 107 px vs 95 px for owned promos). Now track 2 / row 2 are 14 px wider/taller, every slot has fixed width/height + border-box -> all 16 slots 95x133 (measured).

## 6.18.2 — 2026-11-27

- Hotfix (user): profile editor Stickers tab (and the collection widgets) listed every set whose art ships in the app, incl. unreleased/unannounced ones (Lock In, Ranked Climb). profile.html now filters window.STICKER_SETS by the set ids /api/album returns (released/announced only; base until loaded).

## 6.18.1 — 2026-11-27

- Promo slots as big as the stickers in the other binders (user): enterPromo measures #albumGrid .album-slot width and sets --cw on #pbGrid (95 px at 1400 px window, was 74), promo book width max-content, rings placed via --ring-x.
- Promo pack opening like boosters (user): pack clone (two parts .pk-top/.pk-bot, cut 9 %) drawn at final size via CSS zoom (crisp - transform scale looked soft), starts scaled down at the pack slot; tear band drag; top strip flies off; a face-down promo back (narrower than the pack, 84 % width) rises out of the opening while the pack drops away; click flips it (scaleX) and hands over to the normal fresh single view, which then grows to the 340 px inspect size; click = fly into the slot. User found the first version unclean (card wider than the pack + blurry scaled pack).
- Binder <-> promo binder transition (user): promoSwap slides the old one out sideways (rotate/scale like swapBinder) and the new one in, tabs fade, wrap min-height animates; leaving promos to the other album kind waits for the slide and then runs the normal switchTo swap. Clicks are locked while promoAnimating.
- Promo binder pages equally wide (user): grid-template-columns 1fr 1fr on the max-content book. Cover + open animation like the other binders (user): own .binder-cover.promo (front 'PROMOS' + star logo, back = clone of the left page) over the right half, rotates around the ring spine (COVER_EASE, 1000 ms); while closed (.pb-closed) only the right half of the book is drawn; entering = slide in closed, then open; leaving = close, then slide out (cover removed afterwards so the next open clones a fresh left page).
- Promo binder color royal purple with gold edge (user: more eye-catching). Opening glitch fixed (user: left background first narrower, edge looked different during the animation): the shell is now two identical halves (::before left / ::after right, shared --pb-shell/--pb-edge), the cover's inner face uses exactly the left half's style + radius/border, and while closed only ::before is hidden - no jump at the end.
- Opening glitch, real cause (user: background still narrow then wide): the cloned left page on the cover's inner face had no width (~320 of 470 px) - now width 100% + border-box (verified paused at 75 %/95 %: 470 = 470). Binder switching (user: Promos->Special showed Special already open, Promos->Album went via Special): entering promos closes the normal binder's cover first, then slides out; leaving promos loads the TARGET set while the binder is invisible (visibility, not display:none - else layout measures 0 and the page breaks; promoQuiet skips page/binder animations in loadAlbum), then it slides in closed and openCover() opens it. Same kind = same set as before, other kind = first set (like the normal pick).

## 6.18.0 — 2026-11-27

- Promo binder (user): 12 earned-only promos (no dupes, not tradeable), 3 pictures a 2x2: Hall of Gods = Temple (P01-04: gods-riot/elder/ultimate/all from arenaStats titles of ANY linked summoner), Dragon's Hoard = Rayquaza-style winged wyrm (P05-08: lp-500/1000/2000/5000 = sum of positive lpBank event gains since promos.lpSince, set on first check after the update - no backfill, user), The Climb = Tower (P09-12: climb-easy/normal/hard/majestic from difficultyClears.ttp, i.e. LP goal + all trophies since v6.17.0; older recorded clears count). Art + card builder in public/promos.js, GENERATED from theme-lab/promo-binder.html (scratchpad build-promos.js; classes prefixed pr- because a-twinkle/.ns collide with stickers.js/album.html).
- Server: progression.state.promos { owned{id:at}, packs[], lpSince }; getPromos(ctx) turns newly earned promos into packs (idempotent), openPromoPack pops the first; GET /api/promos, POST /api/promos/open; runAccountScan calls getPromos every tick so lpSince starts right after the update.
- album.html: third binder-pick button '◆ Promos · n / 12' (+ gold badge with unopened packs); promo mode hides the regular binder + set tabs (albumTabs needs style.display, .album-tabs sets display:flex) and shows #promoBook (packs left, 4x4 right, bottom-right 2x2 'more promos later'). Empty slots show only the promo name (user: small text was unreadable; ✦ = already waiting in a pack); hovering shows a big tooltip (.pb-tip, below for the top rows, above for the bottom rows) with what to do + LP progress. No progress line under the pack (user). Single view edges looked pixelated when tilting (user): the pop/mid layers are cut at the card edge, so their 12/6 slab copies stacked into a stair-stepped wall at strong tilt - slab + shadow layers now fade out over the outer 5-6 % (mask-image), front layers stay crisp; plus outline: 1px transparent + backface-visibility on all planes. Elder God head in single view showed the individual slabs as stripes (user): single view rebuilds the card with 32 thinner slabs (PROMOS.card(id,{slabs}), --i scaled so total thickness stays), and each slab filter is now dilate + gaussian blur .9 + alpha cut at 50 % (slope 4, intercept -2) = smooth solid side wall with a crisp contour; dilate only .8 (pop) / .6 (mid) so the wall is barely wider than the figure and only shows on the tilted side (user: with -1.2 the blur grew the wall on all sides and the depth looked like an outline). Zoom overlay #prOv (z 210): group of owned cards at 60 % of the normal inspect size (340 px), correctly arranged with gaps, tilts as one unit (+-18/15 deg), click one = single at 340 px (+-24/20 deg); 3D like FAs (mid 6 slabs + pop 12 slabs, .pr-ns glows/particles excluded). Pack open: shake, card rises big with 'NEW PROMO', click -> flies into its slot. Album/Special button returns to the normal binder without changing the set.

## 6.17.0 — 2026-11-27

- Cleared = LP goal + all trophies (user): challengeHistory.entryCleared = goal-reached trophy && platinumUnlocked; entries started before CLEAR_RULE_V2_SINCE (2026-11-27 00:00 Berlin) keep goal-only (user chose 'old ones stay valid'; already recorded difficultyClears are never removed). Used by noteDifficultyClear (update/close) and the clearedLevelsAllSummoners backfill -> Majestic unlock. index.html Majestic lock texts say '(LP goal + all trophies)'.
- Tier-locked trophy tooltips were barely readable (user): the tooltip is a child of the slot, which has opacity .32 + grayscale (and .tier-locked beat :hover by source order). On hover the slot now goes opacity 1/filter none and only its non-tooltip children are dimmed; same for not-yet-unlocked slots (tooltip was at .85).
- Album 3D layers out of sync (user: #002 base set, the ponies of the layers did not match): lazySlabs inserts the slab layers only on first hover, so their CSS animations started then while the front face was already running. restoreSlabs now calls syncSlabAnimations(slot): every animation inside .slab gets the startTime of the same-named animation outside the slabs (verified with #002: aSpin slab 1000 ms vs front 3008 ms before, equal after).

## 6.16.2 — 2026-11-27 (folded into 6.17.0, never released)

- What's New did not open: the 6.16.1 entry had no notable array and changelog.js did e.notable.length -> TypeError. Entry gets notable: [] and both reads use (x.notable || []) now. Always give new entries notable: [].
- Window small after every update (user): mixed-DPI Electron bug - primary monitor 150 %, the two side monitors 100 %; new BrowserWindow({x,y,width,height}) on a side monitor came out 1088x807 instead of 1632x1210 (divided by the primary scale factor), then electron-window-state saved the shrunken size. Reproduced with a probe script. Fix: win.setBounds(saved bounds) right after creation (verified exact). Plus repairSavedWindowState() before windowStateKeeper: moves/clamps the saved rect onto the display with the largest overlap, because the library resets to the default size if the window sticks out even 1 px.

## 6.16.1 — 2026-11-26

- Fix (user: 'a 2nd pending replaces the first instead of pushing it down'): the earlier pending game (Kalista) had already been resolved by the 15-min background scan while arena.html was hidden; the page's quick reload (seq/played change) only merged roll/slots/waiting and kept the stale recent list, so the resolved game vanished. Now quick mode (/api/arena/progress?quick=1) builds the full games list from the local match cache via arenaGamesFromCache (run.processed ids, no Riot call; arenaGames() extracted from processArena) and skips the riotGod Riot call; the page takes the whole quick progress, and also quick-reloads on visibilitychange (back to the window).

## 6.16.0 — 2026-11-26

- Roll at game end (user): watcher step 0 - arena.awaitingResult(run) (roll.played && !spent) and the client phase is neither ChampSelect nor STILL_IN_GAME (GameStart/InProgress/Reconnect/FailedToLaunch) -> arena.roll (archives the played pair into pending) + notification 'game over - your next champions'. Runs before the arena-queue check (gameflow session often has no queue after the game). Champ select auto-roll stays as fallback (e.g. app was closed at game end).
- Pending placeholder (user): arena.view returns waiting [{key, champId, name, at}] from run.pending + current roll.played; arena.html renders them on top of Recent Arena Games (dashed row, 'result pending…'), quick reload keeps waiting, and while waiting is non-empty the page does a silent full loadProgress every 60 s (loadProgress(silent) skips the 'Loading…' text). Played note now 'In game - your next pair is rolled automatically when the game ends.'

## 6.15.0 — 2026-11-26

- Arena auto-roll in champ select (user): arenaChampSelectTick now runs for every linked summoner with an arena run (not only with an active pair) and uses lcu.clientState (gameflow phase + queue + cached current-summoner, champSelect details only in ChampSelect). In an arena champ select: needsRoll -> arena.roll + immediate replaceUnavailable against current bans/picks (replaced note cleared) + notification 'Your champions: A & B'; otherwise the v6.14.0 replace logic.
- Played marker (Riot lists games 1-5 min late, back-to-back queueing would otherwise keep the old pair and the next game would not count): own locked pick is remembered per champ select (arenaLastPick); when the phase becomes GameStart/InProgress/Reconnect and it is one of the pair -> arena.markPlayed sets roll.played {key, at}. livePair = active && !played; needsRoll/canReroll/replaceUnavailable use livePair, so a played pair gets re-rolled (also manual Roll button) and cannot be rerolled. rollPair archives a played-but-unspent pair into run.pending (max 5, pruned after 24 h) and avoids its champs + all pending champs. advanceRun matches a game against pending pairs first (gameCreation >= p.at && champ in pair -> rolled, 1st = won, entry removed), then the current pair. Remake (< MIN_GAME_SECONDS) drops the matching pending entry or clears roll.played (pair playable again). cleanRun keeps roll.played + pending. view exposes roll.played {key,name}; slot.rolled false while played.
- arena.html: played pair shown like spent (grey reels, check on the champ, '<name> · result pending', note 'your next pair is rolled automatically in your next champ select'); /api/arena/live also returns played, page quick-reloads on seq OR played change (animation only on seq change, also from null = first auto roll). Hint texts mention auto roll. Watcher: allChampions await moved before the arenaBusy check (no await between check and setRun -> processArena can't overwrite). Not live-tested in a real champ select yet.

## 6.14.0 — 2026-11-26

- Arena champ select watcher (user): server polls the LCU every 3 s (arenaChampSelectTick) while a linked summoner has an arena run with an active pair. lcu.champSelect (gameflow phase ChampSelect + /lol-champ-select/v1/session + disabled-champion-ids + current-summoner, creds cached, re-lookup max every 15 s) -> parseChampSelect: banned (completed bans of others + bans arrays + disabled ids), pickedByOthers (completed pick actions of other cells + theirTeam), myPick, hovered (teammates' in-progress picks/intents), ownBans. Only for the summoner logged into the client (sameRiotId vs game_name/tag_line) and arena queues/CHERRY. arena.replaceUnavailable swaps only the hit champ(s) for a random open one (never the current pair, unavailable or own bans; avoids hovered), seq+1, roll.at=now, roll.replaced [{from,to,reason}] (kept by cleanRun), rerollDay untouched. Nothing happens if the own locked pick is one of the pair or the pair is spent. Own bans never trigger (would be a free reroll). Electron Notification. arena.html polls /api/arena/live (champSelect + seq) every 3 s, on seq change loads /api/arena/progress?quick=1 (no Riot calls, keeps stats) and plays the reel animation; replace-note under the button. Skips a tick while processArena runs (no overwrite race). The tick also calls arena.availability() (self-throttled to 10 min) so the client-reported CHERRY queue ids stay fresh. Not live-tested in a real champ select yet.
- Arena games were never found: Riot moved Arena to queues 1740/1750 (CHERRY), the app only queried 1700/1710. ARENA_QUEUES now [1700, 1704, 1710, 1740, 1750] (client lists 1750 as the live one on 2026-11-26) + arena.arenaQueues() also uses the CHERRY queue ids the client reports (stored as queueIds in mode-availability.json), so the next queue change fixes itself once the client is open.

## 6.13.0 — 2026-11-26

- Difficulties (user): 4 levels easy/normal/hard/majestic. Old very_hard = new majestic (same numbers), old majestic dropped; stored very_hard values map to majestic (TIER_INDEX, labels, localStorage). RATES arrays trimmed to 4.
- Majestic lock (user): greyed out in the level select until a challenge reached its LP goal on easy, normal AND hard (or an old very_hard/majestic clear). Stored per account in progression.difficultyClears[mode] (mode 'ttp' now, arena later), backfilled from all local challenge-history files via GET /api/challenge/difficulty-unlocks; /update + /close record new clears.
- Kill trophies per level (user): easy double only, normal +triple, hard +quadra (fixed 1), majestic +penta (1; quadra keeps the scaling rate). Unavailable slots come back as locked entries (greyed card "🔒 Hard+"), excluded from totalCount/Platinum. Support Guardian I-IV follow the same slots.
- First Strike jungle (user): own rates [0.025, 0.04, 0.06, 0.08]/game (real jungle FB rate in 125 cached ranked games: 0.048; top 0.13, mid 0.11, adc 0.15). Other roles unchanged.
- Flawless Victory (user): deaths allowed 2/1/0/0, kills 2/5/7/8.
- One challenge per summoner AND gamemode (user): challengeRuns.runKey(puuid, mode) - ranked keeps key = puuid, others "puuid:mode" (file <puuid>_arena.json, same challenge_runs table, no schema change; syncRuns syncs all mode keys).
- Arena (user): arena.html + Ranked|Arena switch (style.css .mode-switch). No difficulties, 3 steps: riot = 60 random hidden champions, elder = 100, ultimate = all (grows with new champs). Hidden pool drawn at start, client only gets null placeholders at their alphabetical slot. Always 2 rolled champs (case-style reel animation, 2 strips offset 450ms, plays once per new roll seq, ignores prefers-reduced-motion like style.css): only the next game with one of them counts, 1st place = done, after such a game a new pair is rolled; other champs dont count. 1 reroll per Berlin day. Engine arena.js newRun/advanceRun/reroll/view, state in the run (pool, won, roll, processed, rerollDay). Endpoints /api/arena/{availability,run,start,reset,progress,reroll}; background scan via runAccountScan -> processArena.
- Arena roll UX (user): rolling is button-driven - big Roll button (no active pair: at start and after a game with the pair = roll.spent), turns into Reroll while a pair is active and the daily reroll is unused (else greyed out + "Reroll used today", never hidden). Spent pair: both reels grey, green check + placement on the played champ, title "Roll your next champions". Reels: same duration/distance, 2nd starts+stops 380 ms later (ease-out-cubic, 4.6 s - the long tail of the old curve hid the end offset), lands anywhere on the tile (+-45%) then eases to center; filler tiles seeded per roll seq so Refresh/reload never re-rolls visually. Layout: 3 columns champions | quests | pass + recent games (content 1320px, 2 cols < 1180px); row height = quests column, champion grid scrolls inside its card (champ-scroll), columns bottom-aligned, recent games capped to the rows that fully fit (fitRecent + ResizeObserver).
- Arena profile widgets (user): arenaWins (1st places/top 4/games), arenaChamps (distinct with 1st / played), arenaAvg (avg placement), arenaTitles (riot/elder/ultimate badges, locked greyed). ONLY games from arena challenges (progression.arenaLifetime over ledger mode arena + puuid) - user explicitly does not want old match-history data. Titles per summoner in ttp-data/arena-stats (arenaStats.recordTitle when processArena sees the run completed). Friend profile: snapshot.arenaChallenge (variant, since, count, target - hidden pool never sent) shown as an extra line under the ranked challenge.
- Friend profile = exactly as configured (user): visit banner, gift/trade buttons and the current-challenge box removed from profile.html?u=. Clicking a friend in the friends dock now opens a detail view inside the panel (nav.js openDetail): Visit profile / Gift a booster / Trade stickers + ranked and arena challenge cards (/api/friends/profile snapshot). Gift dialog moved to nav.js (window.ttpOpenGiftDialog) + CSS to style.css. Back to own profile via a vertical "My profile" tab on the left edge (mirrors the Friends tab, appended to body so position:fixed works).
- Arena XP (user): arenaRolled 400 (level + pass) / arenaOther 400 (level only, pass false), win bonus = top 4. Basis: arena 26.2 min avg vs ranked 30.0 (53 vs 120 cached games) -> ~22.6 vs ~23.3 XP/min. Ledger entries get mode (arena excluded from ranked quests, reroll check and profile stats). Arena quests (ad:/aw: keys): daily play 2 (300) + top 4 (400), weekly play 10 (2000) + 5x top 4 (1500) + 1st place (2500). Pass is active with an arena run too (overview passActive).
- Arena availability: LCU /lol-game-queues/v1/queues (lcu.gameQueues), last known state in ttp-data/mode-availability.json; unknown = available. Unavailable -> selection hidden, a running challenge shows paused. Not live-tested yet (client was closed).
- RULES_VERSION stays 3 on purpose (average-trophy targets for easy/normal/hard unchanged, bumping would flag running challenges as outdated).

## 6.12.0 — 2026-11-22

- Godpack (user): 0.5% per booster (GOD_CHANCE, own roll before the rare slot) = 7 different random Full Arts of that set, all sets incl. specials. Shown in both "Pull rates" hovers.
- Set releases (user): the rolled schedule from 6.10.0 is replaced. Releases are announced by hand (server/lib/releases.js ANNOUNCED: id, announced, release); the announcement shows from its 'announced' day, however far ahead the release is.
- Fallback only: 12 weeks without a release -> a random set from POOL releases (Wednesday 00:00 Berlin, announced 7 days before). Same draw on every install (seeded). An announcement by hand before that takes its place; past draws stay stable when entries are added. Never print/log the draw.
- Full Art dupes 600 -> 400 coins (user): keeps the value of an all-dupe pack at the old level (141.5 -> 140.9) despite godpacks. Applies to dupes already owned, too.
- Fixed: Pull rates hover was cut off by the right shop column and album slot numbers showed through it.

## 6.11.2 — 2026-11-10

- Daily Goods (user): Try It On removed, replaced by Booster Deal (booster_deal, 150 coins, same weight 12, buff boosterDeal 7 days): next buyBooster costs 50% (applied after the 5-pack discount, so 5x base 600 -> 300), buff consumed by that purchase. Shop buttons show the halved price + discount badge. A today-rolled try_on slot is swapped to booster_deal; running rentals expire normally.

## 6.11.1 — 2026-11-10

- Pass 30+ cost (user): blocks of 5 steps - 2,000 XP each for steps 1-5, 3,000 for 6-10, 4,000 for 11-15 ... (OVERFLOW_XP_GROWTH now per block). Was 2,000 +300 per step (first 4-voucher block 13k XP ~11 games with quests, now 10k ~8). Only ever cheaper, so reached steps stay.

## 6.11.0 — 2026-11-10

- Background refresh (user): every full minute instead of every quarter hour (electron-main.js STATS_REFRESH_MS). A run without a new game costs ~5 Riot calls (match lists + rank; cached matches cost nothing).
- Riot ID (account-by-puuid) cached 1 h per puuid in server.js resolveRiotId - Account-V1 (1000/min) was the tightest limit at 3 calls per run.
- After each run the main process sends 'stats-refreshed'; nav.js window.ttpOnStatsChanged compares a progression signature (XP, recent games, LP Bank, reset times) and only then reloads - Overview (runScan, replaces its own quarter-hour timer) and Challenge/Pass (loadProfile + loadProgression). Hidden window: reload deferred until visible.
- Unified cadence (user): nav.js window.ttpEveryMinute = one central page tick with a fixed per-install random second (localStorage ttp_tick_offset); main process also uses a random per-start offset. Moved onto it: set-release check, cloud status, open friends panel (was 30 s, now only re-renders on change), Overview friend activity (was 5 min) + live-game check, Shop countdown render.
- Pass 30+ (user): every 5th overflow step gives 4 booster vouchers (pass.pendingOverflowVouchers, claimed with the overflow coins / Claim all / settleOldPasses), all other steps 100 coins (was 200). Cosmetic voucher at 30+5 no longer granted (an open one still expires normally). Reason: stickers never run out (grading later needs them), cosmetics are final.
- Lucky Wheel (user): 8 equal-weight fields - 4 dark = 100 coins, 3 light = 2 booster vouchers, 1 light = 1 special booster voucher (state.specialVouchers). Voucher fields show mini booster icons (special = purple with star). Special vouchers redeem on special sets any day (buying stays Sat/Sun); same /api/boosters/redeem endpoint picks the voucher type by set.
- Champion + Trophies (old own quarter-hour timers), Role and Profile (not while editing/dragging) now reload via ttpOnStatsChanged. Unchanged on purpose: update check 4 h (GitHub unauthenticated limit 60/h), cloud connection health 5 min (server side).

## 6.10.1 — 2026-11-10

- Safety: any launch with a custom --user-data-dir (test instances) never pushes progression/challenge runs to the cloud (TTP_TEST_NO_PUSH forced, read lazily in cloud.js). Reason: a test instance without the flag overwrote the real account's progression on 2026-11-10 (rebuilt by hand from the user's info).
- Profile editor: picking a new profile picture now shows it right away (identity widget read the saved avatar from localStorage, only updated on Save); Cancel restores the old one.

## 6.10.0 — 2026-11-10

- Set releases (user): upcoming regular sets (Lock In + 2 new) release on secret, randomly rolled dates (Wednesday 00:00 Europe/Berlin, >= 3 weeks apart, by end of Feb 2027). Schedule only stored obfuscated in server/lib/releases.js - never print/log/commit the dates.
- Time comes from the Supabase server (HTTP Date header, resync every 30 min / after clock jumps); offline = highest server time seen so far (persisted), so changing the PC clock does nothing.
- SETS is refreshed before every API request (app can run for weeks in tray/standby); nav.js checks /api/sets/release every minute + on visibility/focus.
- Teaser 1 week before: popup (pack with its 3 animated stickers, date, countdown) with "Sign me up for 3 free boosters"; Shop shows a "SOON" card with countdown + sign-up. Release popup: signed up -> claim 3 boosters (fly into the binder slot / Album tab, "Later" keeps it for 30 days); not signed up -> news only + "To the shop".
- Teaser/release popups say "50+ new stickers" (Full Arts); after signing up the teaser has no close button and fades out after 2 s (unsigned: "Not now"). Teaser date shown as a big plaque. Shop: newest regular set always first (left).
- Shop: Daily + Weekly show the same "you already own everything" note when nothing unowned is on offer (weekly used to show "Owned" cards).
- New sets: Worlds Stage (public/stickers-worlds.js, #1 Unkillable Demon King = Faker homage) + Ranked Climb (public/stickers-ranked.js, own tier emblems), 50 stickers each; Full Arts (user picks 2026-11-10): Worlds 1,7,11,19,20,23,33,34,44,48 / Ranked 1,3,9,17,18,22,27,38,48,49. Worlds card fronts + packs graphite/champagne (blue looked like Base), Demon King reworked (real glasses, mantle, eclipse throne), World Champion: cape + medal instead of laurel.
- Album booster picker: drag with the mouse held down anywhere (snaps to the nearest pack on release, a drag never picks), mouse wheel also scrolls - packs no longer get stuck off-screen with many sets.
- Ranked Season End FA: fireworks moved into the 3D mid layer (glows stay in the scene).
- Test env: TTP_TEST_TEASER=<id> (+ TTP_TEST_TEASER_SECS) simulates teaser -> release.
- Album fixes below were part of this version.


- Album: set/album switches are locked while the binder opens, closes or turns a page (and while the switch is still loading) - fast clicking during the animation caused visual glitches (user). Safety net: a lock older than 5 s is ignored.
- Album: cover open 900 -> 1000 ms, page turn 760 -> 840 ms, binder swap close/slide/in slightly longer (user: "einen Tick langsamer").
- Album/Dupes/Trades: sticker inspect flies from the clicked slot into the middle (lift + shadow, like the booster carousel) and back to the slot on close; the small card is hidden while it is "out".

## 6.9.3 — 2026-11-09

- Booster panel only inside the binder (user): Dupes/Trades no longer show the old "Your Boosters" card, the album box is full width there (dupe grid 10 columns so cards keep their size).
- Scroll performance (user): sticker CSS animations in the album box are held while scrolling and resume 180 ms after the last scroll event (~23 -> ~60 fps with everything unlocked).
- Fix: switching to the Album page briefly showed part of the booster / "Your Boosters" in the wrong place - the binder now starts hidden + closed ("booting") until the first render, then appears as the closed cover.

## 6.9.2 — 2026-11-09

- Album = open two-page binder (user): left page (#binderLeft, hangs outside #binder via right:100%, same width) holds the booster panel on top + a bottom grid; right page: progress + 5x4 grid (#1-20) + bottom grid. Bottom rows run across both pages (5 left + 5 right per row): regular 4 rows (60 slots = 50 + 10 FAs), special 2 rows (40). Rings in the middle (.spine-rings, 4 / 3). Spine corners square, outer corners round (also cover + ghost binder).
- Cover opening: the cover's inner side is a clone of the left page (shell via --shell var); right ring half under the cover, full ring on top from 90 degrees (RINGS_OPEN, z-index 7 -> 9), rings stay horizontal. Cover waits for smooth frames before opening (cold caches after first start/update).
- Page turn: the turning right page's back = new left page (pf-panel), old left page stays below until covered; backward mirrored. Carousel set pick: chosen pack dives toward the coming page, old pack stays in the slot (no floating pack).
- Progress: centered "COLLECTED x / y" + gold bar (shine when complete), rarity number ranges behind "?" (popup above stickers only while open).
- Dupes/Trades: booster panel moves back next to the album (placePack).
- Performance: sticker CSS animations held during flip/cover/swap (holdStickerFx, resume at same time) ~12 -> ~50 fps; flip waits until the new page is painted; hover-only .slab layers inserted lazily on first hover (12.9k -> 4.4k nodes in the binder); animRecord/animApply path-based on the subtree; rects measured before clones are inserted. Click block ~450 -> ~290 ms.
- Fixes: binder swap threw (copt used before definition) -> ghost binder stuck; safety net resetBinderFx() if a binder animation throws; master frame no longer cuts through the turning page (.binder z-index 3); left page without frame while opening; progress bar above the closed cover.
- Lock In still gated to test instances (not in What's New).

## 6.9.1 — 2026-11-09

- Album performance: floating pop figures animate on the layer divs (liftFloat -> class floaty, compositor-only) instead of inside every filtered slab; slab layers only shown on hover/tilt; animated-rare gold glow pulses via ::after opacity instead of box-shadow. Idle frame ~87 ms -> ~37 ms with everything unlocked.
- Binder button hover no longer clipped (#albumView padding/negative margin).
- loadAlbum robustness: only the newest response counts (loadSeq), snapshot taken after fetch and only on a real change, running flip/cover/shrink cancelled before a new one, ghost binder without frozen flip/cover parts, binder double-click guarded, pack not measured mid fly-in, set switches + Enter blocked while a booster is opening (until Done).
- Lock In still gated to test instances (not in What's New).

## 6.9.0 — 2026-11-09

- Album = binder (user): cover opens on page load (hinged at the ring spine), page flip around the rings when switching sets inside a binder (forward: old page turns left, backward: new page turns in from the left), live sticker animations carried onto the turning page (animRecord/animApply), SVG ids kept in clones (art looked different), fixed page height 8x8 slots (= 50 + max 14 FAs) for regular sets / 8x4 (25 + max 7 FAs) for special sets, no FA placeholders, 4 rings (3 in the Special Album), all slots border-box (rows no longer change height).
- Two binders (user): "Album" (regular) + "★ Special Album"; switching = smooth scroll up first, old cover closes + slides out, the other slides in closed and opens; opening a binder always starts at its 1st set; "More (special) sets coming later" tab. Layering: booster column behind, binder (turning pages, covers) always in front.
- Booster pack on the left swaps (old flies out, new flies in) on every set change except via the carousel.
- New set release (built, not used yet): set.releasedAt + 30 days -> big full-screen announcement on app start with 3 free boosters to claim, packs fly into the Album tab (public/set-release.js, /api/sets/release[/claim], state.releaseGifts). Test: TTP_TEST_RELEASE=<setId>.
- Set 2 "Lock In" (regular set, 50 stickers, 10 secret FAs) is finished but NOT released - only active in test instances (TTP_TEST_SET2=1). Art: public/stickers-lockin.js (role ponies, uses stickers.js KIT), dark-red card fronts/backs/pack.
- Profile Full Arts in real 3D (STICKER_FA.square3d: scene + mid layer + hologram figure, top-aligned crop, parts cut >25% at the bottom hidden). New optional FA layer faFx (one flat moving sheet at ~65% lift, crisp while spinning).
- Card backs per set while opening (Neon black/yellow, Lock In dark red).
- Set tabs: Complete = gold star, Master = rainbow star, no extra border; Master only for sets that have Full Arts (server setStatus).
- Shop wheel: clicking the big wheel spins too.

## 6.8.0 — 2026-11-08

- Profile editor widget moving (user): planMove() - target overlapping widgets either swap into the dragged widget's freed rect (same offset, must fit inside it: 3x1 onto three/two 1x1, two 1x1 onto 2x1; same-size widget under the pointer snaps exactly) or get pushed down (cascading). Applies to move, resize and new widgets/stickers from the side panels; no more invalid (red) positions. Live preview: displaced widgets semi-transparent + dashed at their new spot; committed on drop.
- Profile editor saves only on Save (user): avatar, app icon and theme are preview-only until Save (were saved on click); Cancel restores them. Save/Cancel moved from the widget panel into a fixed bottom bar with an "Unsaved changes" indicator.
- Album booster picker = carousel overlay (user design): current pack lifts from its slot to the center (FLIP), other sets slide in from left/right by order; click side pack = center it, click center = take it (flies into the slot, others slide out), click outside/Esc = put the old one back; arrow keys + Enter.
- Pass booster tiers (3,7,12,16,19,23,27,29) give a regular-booster voucher (type boosterVoucher -> boosterVouchers) instead of a base booster; claim flies to the Shop; unclaimed old months also become vouchers.
- Shop: daily cards - Developer's Choice tag moves below the type (no overlap with the rarity tag), buy buttons aligned at the bottom. Booster card keeps its size: voucher = gold ticket badge on the pack (was a button), buy confirmation = overlay over the buy buttons, click anywhere else cancels it. Booster card re-render only replaces the info part (pack foil + moving stickers keep running); foil/voucher glow phase tied to the clock.
- theme-fx.js holdLoops(): with Animations "only while using" (inactive) or "off", every infinite animation on the page is paused via the Web Animations API (not only the ones with fx rules); hallows/village scenes keep their own rules.
- Contrast audit (user: nothing may get lost in any theme): pixel-based scan of overview/profile/album/challenge/shop/trophies x 26 themes (text hidden, screenshot, background sampled behind each text range). Below 3:1 went from 977 to 162 spots (mostly scene text now with a halo the scanner ignores). Fixes: panel-bg .82 + brighter --text-faint for desert/skyisles/arctic/village/cherry/lanterns/christmas/koi (+aurora faint), koi gold #ff4b55, dark halo on text placed directly on bright scenes, dark backing for Developer's Choice/"Weekends only" yellow on Light, darker green "on sale" on Light, lighter Animated+ tag text, album sticker numbers on a dark chip, "More sets" tab and locked Platinum trophy less faded, rules status text-dim, trophy progress labels with halo, village nav badge darker.
- Christmas Eve: calm button bottom left (ttp_xmas_calm: on / no snow / still picture; xmas-scene setSnow), hidden in the profile editor; redraws immediately even while the scene sleeps.
- cloud.js: TTP_TEST_NO_PUSH=1 env disables progression/challenge-run pushes (isolated test instances only).
- Tried and reverted: wall-clock sync of theme animations across page switches (looked jerky) - parked with the single-page-app rebuild.

## 6.7.1 — 2026-11-07

- Profile stats summoner chosen in the profile editor (user): progression profileStatsPuuid; server statsSummoner(preview) = editor choice -> else active summoner; GET /api/profile-stats returns statsSummoner + statsAccounts (preview=<puuid> for the editor), POST /api/profile/stats-summoner (only linked accounts). Editor: "Stats from" select at the top of the widget list, live preview, applied on Save, reverted on Cancel. Snapshot stats/rank/summoner label use the chosen summoner; challenge/pool stay with the active one.

## 6.7.0 — 2026-11-07

- Profile stats per summoner (user: never mixed, only the summoner chosen in the top switcher): ledger entries and LP-bank events now store puuid; getLifetimeStats(puuid) filters games/LP to that summoner (no summoner = no game stats); level/XP/coins/pass/collection stay profile-wide.
- One-time backfill of older entries (progression.assignSummoners via server backfillSummoners): single linked account gets everything, otherwise matched through the cached match JSON (puuid or Riot ID for puuid drift); unresolvable -> 'unknown' (shown for no summoner).
- Friend snapshot carries summoner (Riot ID); visit banner shows 'stats of Name#TAG'.

## 6.6.1 — 2026-11-07

- Bug fix: profile-frame previews in the shop were drawn at 140x98 instead of 104x62 (.pframe brings padding: 18px, content-box) and stuck out over the card edge and the rarity tag. .pv-frame-live and the scaled big-frame inner .pframe use box-sizing: border-box; arcane/clock/cobweb/snowdrift/fireside added to BIG_FRAME_PV (phoenix/dragon scaled down a bit more); daily/weekly offers get a little more room under the rarity tag.

## 6.6.0 — 2026-11-07

- Album tab badge "+N" = boosters gained since the last Album visit (progression newBoosters, gainBoosters() for shop/pass/gifts/vouchers; GET /api/boosters/new, POST /api/boosters/seen on album load; nav.js TTPNav.refreshBoosters). Unopened count as big gold badge on the pack + in the booster picker, other sets with unopened boosters as quick-switch chips.
- LP Bank: 600 XP (was 1000) + 1 regular-booster voucher per fill (boosterVouchers, POST /api/boosters/redeem, not for special sets). 5 boosters = price of 4 (BUNDLE_SIZE) for every set.
- Dupes collection: stickers[set][n] now counts copies; duplicates are kept (opening stamps "DUPE"). Album view "Dupes": rarity groups (FA first), set filter, "Keep dupes" N setting (localStorage ttp_dupe_keep), sell per set+rarity or all shown (POST /api/stickers/sell-dupes, two-click confirm).
- Gift boosters (supabase/007-booster-gifts.sql + 008-gifts-realtime.sql): from a friend's profile, 1-10 own unopened boosters + optional message; sender removes locally, inserts row (RLS: friends only); recipient claims atomically (claim_booster_gifts). Live notice: Supabase Realtime (new dependency ws as Node WebSocket) -> SSE /api/events -> pulsing gift pill next to the summoner switch, click collects; 60 s fallback poll.
- Sticker trades (supabase/009-sticker-trades.sql): offer-based escrow (proposer reserves give + pays fee on send; partner gives want + pays fee on accept via decide_sticker_trade; proposer settles once via settle_sticker_trades, cancel/decline returns stickers + fee). Fee 50 coins per sticker in the whole trade, paid by each side. Album "Trades" view (offers for you / your offers / history), trade builder (fixed size, 5 per row, sticker numbers + rarity tags C/U/H/A/FA + per-side sums, NEED/NEW tags, "only what they/I need", last-copy and on-profile warnings; giving away the last copy removes it from the profile). Pulsing trade pill.
- Full Arts: secret per-set lists in server/lib/stickers.js (user's picks: base 3,4,10,12,18,25,27,30,31,49 - neon 1,5,6,11,16,22,25), rare slot 83 % holo / 10 % animated / 7 % FA, FA dupe 600. Separate fullArts collection; album shows an FA (#027FA) right next to its card only once pulled, counts stay x/50. FA art = full-bleed 120x168 scene + floating mid layer (background parts at ~45 % lift, user idea) + hologram figure; FA_ART/FA_MID/FA_POP in public/stickers.js and theme-lab/sticker-set-cyber.js (stickers-neon.js regenerated), shared rendering public/stickers-fa.js (seamless foil + glint). FAs work in dupes, trades, profile inventory/widgets.
- Complete Set (all normal stickers) = gold album frame + "✓ COMPLETE SET"; Master Set (incl. all FAs, computed server-side) = holo frame + "★ MASTER SET"; set tabs ✓/★; profile widgets "Complete Sets" and "Master Sets" (no FA count shown). Profile editor lists the Collectables group.
- Base #027 One More Game: clock hands now show 3:47.

## 6.5.0 — 2026-11-06

- Special Set #1 "Neon District" (user: cyberpunk, half the size, double the price): 25 stickers (2 animated, 4 holo, 7 uncommon, 12 common, rarest first), booster 300. Art source theme-lab/sticker-set-cyber.js (gallery: theme-lab/sticker-cyber.html), app copy public/stickers-neon.js generated from it (.front.cy -> .stk-front.cy, 'face front cy' -> 'stk-face stk-front cy').
- Special boosters only buyable Saturday + Sunday (local time): server/lib/stickers.js weekendWindow()/availableNow(), buyBooster refuses otherwise; /api/shop boosters carry special/available/opensAt/closesAt. Opening is always allowed. Pass booster vouchers stay Base Set.
- Shop: booster area split into 'Regular Boosters' and 'Special Boosters' (Weekends only tag, status line 'Only on weekends - available in Xd Xh Xm Xs' / 'On sale this weekend - ends in ...', ticking every second, reloads when the window flips; buy buttons replaced by 'Sat & Sun only' outside the weekend).
- Sticker sets registry window.STICKER_SETS (base from stickers.js, neon from stickers-neon.js). Album: per-set pack look (neon: yellow band, glitch title), fan of the set's animated rares, clickable set tabs, pull-rate counts and number ranges per set, special-set hint when empty. Profile: sticker inventory shows ONE set at a time via a set switcher (‹ name ▾ ›, menu lists all sets with progress, choice remembered in localStorage ttp_inv_sticker_set - scales to many sets), sticker widget renders config.set.
- Profile stickers (own + friends' profiles, same page): hover zooms in (1.6x small / 1.3x big), tilts toward the cursor (STICKERS.tiltTo, same depth as the album) with a glare spot; animated rares use square3d() = the album's hologram layers (shadow + 12 slabs + figure) so the figure lifts off the sticker; no filter on .sticker-w (would flatten the 3D chain); eases back on leave; off while editing or with Animations: Off.

## 6.4.0 — 2026-11-06

- December 2026 pass (designs approved in theme-lab/2026-12-winter.html + 2026-12-christmas-3d.html): tiers 5 border Frost Ring, 10 frame Snowdrift, 13 avatar Snow Pony, 15 theme Winter Village (refined) - 20 border Garland Ring, 22 avatar Yule Steed (animated), 25 frame Fireside (+ optional fireplace background), 30 theme Christmas Eve (animated).
- New files: public/cosmetics-2026-12.js (borders/frames via TTPCos.register, CSS in cosmetics.css; garland lights are CSS animations so 'Animations: Off' stops them; snowdrift/fireside garland are laid out in pixels via ResizeObserver so they don't stretch on wide profiles), public/theme-2026-12.js (village SVG scene + christmas wrapper, both registered with TTPThemeFx; mini previews for the pass hover), public/xmas-scene.js (Three.js scene as ES module: create(canvas) -> render/resize/click/dispose; frame-rate independent; one still frame when animations are off/idle; disposed on theme switch).
- Three.js r169 vendored in public/vendor/three (MIT); the addon files' bare 'three' import was rewritten to a relative path so no import map is needed (see VENDOR-NOTE.txt).
- Easter eggs: Winter Village - 5x on the church bell (windows go dark, relight one by one, snow thickens); Christmas Eve - 5x on the tree star (light cascade, golden spin, firework, reindeer sleigh). Clicks on boxes/controls never count.
- settings.html ensureOwnedTheme knows the two new pass themes.

## 6.3.0 — 2026-11-06

- Challenge page: .ch-main grid - quests left, right column (290px) of compact rows in the order Trophies, Pass, Roles & Picks (small donut), champ 1-3 (user).
- Trophies give no XP (user: 'flex reicht'): XP_PER_TROPHY and its XP-help row removed (it was never credited).
- Friends extended: trophyEvents.js records newly unlocked trophies per summoner (silent seed on first run / new challenge) from each achievements batch; progression keeps levelEvents on level-up (writeState). Snapshot activity = games + LP bank + level-ups + trophies; snapshot.challenge = run (pool, roles, level, goal) + start rank from history + trophy counts. Visit mode shows a 'Current challenge' card. Overview feed shows own + friends' level-ups/trophies (GET /api/activity/mine).
- Pass: AVATAR_TIERS 13 (simple/refined) + 22 (better/fancy) give the month's profile pictures (type avatar, passMonth + tier); months without them keep their normal coins. Pass tile shows the round picture, hover preview shows your profile with it.
- Pass coin tiers raised 240/300/360 -> 280/340/400 (user: tiers 13/22 are no longer coins). Pass page XP card lists 7 recent games (fills the taller pass card). Challenge pass tile bar fixed (inline spans had no height).
- Profile pictures are SVG now (avatars/<id>.svg, animated ones via SMIL); generator theme-lab/avatars/build-avatars.js (draft: 10 shop + 2 November pass).
- Cleanup: main-process background refresh reads the running challenge from the server (GET /api/challenge/active) instead of the window's localStorage (fallback kept for unlinked setups); removed the dead welcome-popup/setup-glow CSS and the dev-only bundles cleanup line.

## 6.2.1 — 2026-11-06

- Friends dock: the search bar opened with + now also closes when the list is folded in or out (user).

## 6.2.0 — 2026-11-06

- Friends' activity: the public snapshot carries activity (progression.getRecentActivity: last 10 games + LP Bank fills); GET /api/friends/activity (cloud.friendsActivity) merges all friends' events; overview feed mixes own + friends (friend name with avatar links to profile.html?u=), 8 rows when friends exist, refresh every 5 min; hint 'Add friends with the Friends tab' only without friends. Overview publishes the snapshot after each scan (10-min throttle).
- Rename: without a real e-mail the hidden placeholder address now follows the new username (set_my_email('')), otherwise the old name could not be registered again (address still taken). Account page stores the new name locally and republishes the friend snapshot right away. Tested: rename, old name free + no longer logs in, new name logs in, placeholder updated.
- E-mail add/change/remove later: auth.updateUser always wants a confirmation mail (fails for the placeholder address even with 'Secure email change' off), so cloud.updateAccount calls the DB function set_my_email (supabase/006-set-my-email.sql, security definer, only the caller's row; format + duplicate checks; empty = back to placeholder). Account page e-mail field + Save re-enabled. Tested: bad format rejected, add, re-login, duplicate rejected, remove.

## 6.1.0 — 2026-11-06

- Friends dock (nav.js + style.css .friends-dock): vertical 'Friends' tab fixed at the right edge, hover/open = gold; click slides a 250px panel (60vh, vertically centred) in/out; empty placeholder for now.
- Friends (supabase/005-friends.sql: friendships pending/accepted with one row per pair, is_friend(), public_profiles readable by self + friends): cloud.js searchUsers (TTP username prefix, not Riot names), listFriends (friends/incoming/outgoing + level from snapshot), send (auto-accepts a reverse request), accept, remove; routes /api/friends*, /api/public-profile/publish. Dock panel: + toggles search, requests with accept/decline, red badge with incoming count on the tab, friends clickable, remove needs a second click; polls every 30s while open.
- Friend search: small x inside the field clears it (shown only while there is text); closing/opening the dock and toggling + also clear the search (pending debounced searches are cancelled).
- Public profile snapshot = buildProfileStats (same as /api/profile-stats, incl. layout + equipped) + last rank-history point + current challenge pool + theme; published from nav.js at most every 10 min and immediately after profile save / avatar / theme change.
- profile.html?u=<userId>: visit mode - read-only (no edit button), banner with back link + last update, whole page in the owner's theme (data-visiting stops theme-fx from resetting it as 'not owned'), identity/pool widgets use the friend's data.
- Dock: tab 40x156, bigger text, body padding-right 52px so page content never touches it; hidden in the profile editor.
- New cosmetic type avatar (profile picture): prices in cosmetics.js, equipped.avatar, profile inventory tab 'Pictures' (Default = avatar-placeholder.svg, immediate equip like app icons), shop label/preview, equip also writes profiles.avatar online (cloud.setAvatar); window.ttpAvatar() uses ttp_avatar (from /api/auth/me). Images go to public/avatars/<id>.png. No items yet. App-icon note updated (shortcuts change too since 6.0).
- Password reset by e-mail hidden for now (user wants to set up SMTP + the {{ .Token }} template calmly later): 'Forgot password?' link hidden on login.html, account page e-mail is read-only (changing it would trigger a confirmation mail). Signup still stores an optional e-mail; the reset-by-code flow stays in the code.
- Password twice: account page (repeat field, live match, Change disabled until valid) and reset-by-code form on login.html.

## 6.0.0 — 2026-11-06 (bundles the never-released 5.32.0 + 5.33.0 below)

Regression pass before release (all pages in: logged out / no summoner + no challenge / active challenge / min window 1106x664 / packaged build):
- Stale 'set one on the Setup page' summoner texts (challenge, profile, role, trophies, champion, overview, setup checklist + rank error) now point to the summoner menu; overview links in muted text use the theme colour; champion page 'change on the Setup page' -> 'challenge details'.
- Narrow window: summoner switcher moves top-left below 1640px (it overlapped the centred nav); pass page games-today pips wrap below 1300px and the LP Bank hint popup is narrower (hidden popup caused 13px horizontal scroll).
- Packaged-build test found that a built copy (dist/win-unpacked) rewrote the REAL desktop/start-menu shortcuts to its own exe icon: appShortcuts() now only runs from the installed exe in %LOCALAPPDATA%/Programs/three-trick-pony-desktop and only touches Three-Trick-Pony.lnk whose target is that exe (reading our own .lnk is safe). User's shortcuts were restored by hand.
Step 3 of the restructure - the running challenge belongs to the summoner:
- server/lib/challengeRuns.js: run per puuid in ttp-data/challenge-runs/<puuid>.json ({ run|null, updatedAt }); routes GET /api/challenge/run, POST /api/challenge/run/set|clear|import. Online copy in table challenge_runs (supabase/004-challenge-runs.sql), pushed on every change (pending set retried when the connection is back), newer side wins in syncRuns() at sign-in, pulled on demand for a summoner unknown on this PC.
- Pages still read their ttp_* localStorage keys; nav.js mirrors the server run into them on every page load (reload if changed, max 2 mirror reloads/min) and uploads a pre-6.0 localStorage challenge once (import only if the server knows nothing about that summoner). Switching summoner fetches the new run before reloading. The dev-only ttp_challenge_bundles swap is gone.
Step 4 - XP split:
- POST /api/account-xp/scan (server.js runAccountScan): ranked games of the active summoner since its link time (verified_at) that are not in the ledger and not inside the running challenge get category noChallenge (XP_PER_GAME.noChallenge = 300, confirmed by the user) with pass:false -> level XP + coins, no pass. Called by overview runScan, challenge.html load and the main-process 15-min refresh (also without a challenge).
- Ledger entries carry pass (old entries = true); creditMatches adds pass XP only for pass entries. Quests: only with challengeActive (progressionContext asks challengeRuns for the active summoner via cloud.activeRiotAccount), progress only from pass games, keys per slot (firstwin/champ/role/bonus) so a slot done on one summoner is done on all; old per-id keys still count. Reroll also needs an active challenge.
- UI: overview Today card and pass page explain that quests/pass need a challenge; XP help lists the no-challenge value.
- index.html Start Challenge saves the run via /run/set; challenge.html Reset awaits /run/clear before the slow /challenge-history/close (which also clears it).

## 5.33.0 — 2026-11-06

Online profile accounts (Supabase, project in [[supabase-project]] memory; schema in supabase/schema.sql, run by the user in the dashboard):
- server/lib/cloud.js: supabase-js client in the local server (session in ttp-data/auth-session.json, realtime transport stubbed because Electron's Node 20 has no WebSocket). Username login via RPC login_email (returns the auth e-mail only with the right password); hidden placeholder e-mail <name>@users.three-trick-pony.app unless a real one is given (password reset by code via verifyOtp type recovery - needs {{ .Token }} in the reset e-mail template and custom SMTP for non-team addresses). Routes /api/auth/*, /api/cloud/*, /api/riot-accounts/*.
- progression.js: one file per profile (progression/<userId>.json), setUserScope/setOnWrite/export/importState; every write pushes the whole state to table progression (debounced 2s, dirty flag in <id>.sync.json, flushed when the connection is back). First login with an empty online account claims the old progression.json once (renamed to progression.claimed-by-<id>.json).
- Usernames 8-20 chars, passwords min 8 (user), live availability check (GET /api/auth/username-available) on sign-up and rename; DB constraint changed via supabase/002-username-length.sql. Riot summoner-v4 showed a changed icon only after >5 min, so ownership is now proven instantly via the local League client (server/lib/lcu.js: port + token from LeagueClientUx.exe command line, /lol-summoner/v1/current-summoner, compared by Riot ID because LCU puuids differ from API puuids); icon proof stays as fallback with auto-check every 15s + 10s cooldown on 'Check now'. First login: an unclaimed progression.json on this PC that is newer than the online copy wins.
- Riot accounts: ownership proof = change the profile icon to a random starter icon (0-28) different from the current one; puuid is unique across profiles; one active per profile; max 5 per profile (app check + DB trigger supabase/003-riot-account-limit.sql).
- nav.js: sync login gate (ttp_signed_in) + /api/auth/me check, summoner switcher pill replaces the Setup pill (challenge localStorage keys are swapped per puuid in ttp_challenge_bundles; first link adopts the existing challenge if the Riot ID matches), connection banner (offline / unreachable), welcome popup removed (login + account page onboard instead). window.ttpUsername/ttpAvatar; overview card, profile identity widget, cos-preview and shop previews use username + avatar-placeholder.svg.
- New pages login.html (sign in / create account / reset by code) and account.html (username, password, optional e-mail, sign out, link/switch/unlink summoners with icon check). Setup page summoner field is read-only (comes from the active summoner). Factory reset signs out first.
- App icon shortcuts: only Three-Trick-Pony.lnk is touched and only in the packaged app - shell.readShortcutLink crashes Electron (FATAL check.cc) on some foreign .lnk files, found in testing before release. Last applied icon/mtime per shortcut in userData/shortcut-icons.json.
- .github/workflows/keep-alive.yml pings Supabase every 3 days so the free project never pauses.

## 5.32.0 — 2026-11-06

Phase 1 of the hub/challenge restructure (user 2026-11-06: app = permanent hub, challenges = a mode inside it):
- challenge.html challenge view is an overview only: goal-progress card removed; settings strip (level, main/second role, start, locked, Reset Challenge); champs as small icon + W/L chips (still link to champion.html); quests (daily + weekly, moved from the pass view) in two columns; 3 tiles: Roles & Picks as SVG donut (role.html), Trophies x/y unlocked (live via /api/achievements/start, snapshot as placeholder), Pass tier + bar (pass view). No active challenge: only a 'Set up a challenge' card.
- Pass view: XP card (games-today pips moved there, LP bank, recent games) left, pass right; heading 'Pass'.
- Reset Challenge moved from index.html to challenge.html (same /api/challenge-history/close call, keepalive, then to index.html).
- index.html redirects to challenge.html while a challenge runs; after Start Challenge it goes to challenge.html. nav.js hides the Setup pill during a challenge.
- Bottom strip on the challenge view: champ 1-3 as square tiles + Roles & Picks (donut) + Trophies + Pass in one 6-column row (ponyRow is display:contents inside .ch-tiles). Quests: one 2x4 grid (Daily i / Weekly i share a row, so both sides are equally high); slot 4 = bonus quest from the shop goods or a dashed placeholder linking to shop.html.
- Pass view: pass big on the left (2.1fr, taller tiers), XP narrow on the right.
- Resets at 00:00 Europe/Berlin incl. DST (user): progression.js berlinDate/berlinMidnight via Intl replace questDay/RESET_HOUR=6; dayKey/weekKey formats unchanged (weekKey = Monday date as before). Covers quests, games-per-day, shop daily/weekly, goods, wheel. Side effect at switch time: between 00:00 and 06:00 the day key jumps to the new day once.
- Riot images: nav.js sets window.TTP_DDRAGON_VERSION from ddragon versions.json (cached in localStorage, refreshed every 12h; was hardcoded 16.17.1 -> new profile icon blank) and window.ttpProfileIcon(id) = CommunityDragon latest profile-icons/{id}.jpg; global img error handler falls back to Data Dragon / newest version.
- Trophies removed from the top nav (Challenge stays highlighted on trophies.html, back button to Challenge) and from the overview tile grid (now 3 tiles: Challenge, Pass, Shop; overview 'quests →' links to challenge.html).

## 5.31.0 — 2026-11-04

- Pass hover previews: the shop's hover preview moved into public/cos-preview.js (CSS injected, PALETTE, own-profile loading, show/hide, bind(container, selector, getItem)); shop.html and challenge.html (pass grid, tiers get data-tier) both use it.
- All Hallows + Haunted Night got live mini previews (window.TTPThemeLiveExtra in theme-fx.js): Hallows mounts the real scene markup (HALLOWS_BG, incl. CSS flames) scaled into the popup; Haunted runs the fog shader (one cached WebGL context) with ghosts fleeing a wandering lantern and the odd lightning + manor. HALLOWS_BG/HAUNTED_FS moved to the top of theme-fx.js (syncTheme runs at load), ghost drawing shared via drawGhostOn. Also fixes these two themes showing a flat colour when they appear in the shop as past-pass items.

## 5.30.1 — 2026-11-04

- Pass tiers whose cosmetic is already owned (extended October pass): no claim, no replacement (user chose "show honestly, nothing extra"). claimPassRewards puts such tiers into pass.ownedTiers instead of pendingTiers; readState migrates already-pending owned cosmetics the same way; claimPassCoins no longer reports an owned cosmetic as newly claimed (no fly-to-profile animation). getPassOverview sends alreadyOwned (reached + in ownedTiers, or not reached yet + in inventory); challenge.html greys the tier out with an "Owned" badge.

## 5.30.0 — 2026-11-04

- Pass extension (user couldn't grind in October, no November pass yet): cosmetics get an optional `passUntil` ('YYYY-MM'); the October Halloween cosmetics have passUntil '2026-11', so passCosmetic('2026-11', t) returns them. Helpers inPass/passLastMonth in cosmetics.js. Shop "past pass" pool uses the last pass month, Mystery/Try It On excludes anything in the running pass, profile inventory "Monthly Pass" group respects passUntil, and shop offers that already contain a running-pass item get rerolled.

## 5.29.8 — 2026-10-11

Cleanup pass (user: "veraltet oder ueberfluessig"):
- Texts: "Reset Account Progress" hint now lists cosmetics, app icon, stickers and boosters; profile coin pill tooltip no longer says coins only come from the pass.
- Dead code removed: album leftovers of the old inline set list (.set-picker/.set-opt), the pony logo that was immediately replaced by the top-hit fan (ponyHead/MANE/gid), TOP HITS + count-badge + tag-dupe CSS, no-op renderPicker; profile "Coming soon" fallback (all inventory tabs exist) + .inv-cnt; challenge .provisional-tag CSS; unused "provisional: true" fields in progression API responses; unused route POST /api/achievements/clear-state (the challenge close endpoint clears the state itself); stale nav.js comment.

## 5.29.7 — 2026-10-11 (incl. unreleased 5.29.1-5.29.6)

- Album: clicking the pack opens "Choose booster" as its own window over a dimmed background (each set as a mini pack with unopened count + album progress, "More sets - coming later" placeholder); it closes only via a booster or the X (inline set list removed).
- Booster pack: foil sheen as a seamless 45deg tile without blend mode (no restart, no glitches); "TOP HITS" label removed; "Three-Trick-Pony" + set name at the very top, top-hit fan below, set-switch badge moved next to the unopened count. Same layout for the shop mini pack.
- Fix holo shimmer: the huge rotated overlay layer broke GPU tiling (a rectangle bottom-right stopped rendering) and color-dodge produced pixel noise. Now a seamless 45deg tile (colour cycle twice per diagonal, 9em tile shifted by exactly one tile) with screen blend, clipped by clip-path round so corners stay rounded. Profile stickers: 12px rounded corners, drop shadow on the widget.
- Booster looks like a real foil pack: zigzag crimped seals (CSS mask), pillow shading, ribbed seams, "BOOSTER PACK · 7 STICKERS" band; drop shadow on a wrapper because the mask clips box-shadows. Shop thumbnail uses the same mini pack with the 3 top hits.
- Album pack: hovering shows "Choose booster" (a click opens the set picker, not the pack); the pack front shows the set's 3 animated rares fanned out as "TOP HITS" like real trading-card packs.
- Base Set renumbered rarest first (user): #1-3 animated, #4-10 holo, #11-25 uncommon, #26-50 common (server/lib/stickers.js, public/stickers.js, theme-lab/sticker-set.js). Stored collections and profile sticker widgets are migrated once in readState (state.stickerNumbering = 2, migrateBaseN).
- Big openings: slots never smaller than 78px, as many columns as fit the window, the grid scrolls beyond that (order no longer kept per pack).
- Duplicates -> coins: dupes grey out, get a "+X 🪙" stamp and coins fly into a "Duplicates: 🪙 N" counter. Server stores each sticker once (dupes don't increase the count); album/profile show no counts.
- Inspect: no light circle around the cursor; tilt starts only after hovering the sticker, and the card eases back when the cursor leaves the window (also for hover-tilt in the album grid).
- Holo shimmer loops seamlessly (rotated tiled band moved by exactly one tile) instead of jumping back.
- Fix: some stickers stayed invisible after "Show all" - Chrome kept a removed fill-forwards animation state (scaleX(0)); the flip now sets each step's end state inline instead of using fill:'forwards'.

## 5.29.0 — 2026-10-11

- Sticker system (user design, drafts in theme-lab/booster-album.html + sticker-set.js + sticker-gallery.html):
  - server/lib/stickers.js: Base Set (50: 25 common, 15 uncommon, 7 holo, 3 animated), pack = 4 common + 2 uncommon + rare slot (90 % holo / 10 % animated), NO pity. Dupe refunds 3 / 8 / 50 / 300.
  - progression: state.boosters { set: count }, state.stickers { set: { n: count } }; buyBooster (150 each, 1 or 5), openBoosters (server rolls, isNew/refund per card), getAlbum. API: GET /api/album, POST /api/boosters/buy, POST /api/boosters/open. Shop state carries boosters + rates.
  - Pass: tiers 3, 7, 12, 16, 19, 23, 27, 29 give a free booster (claimed by hand, flies to the Album tab; old months auto-credited). Pass coins per month drop accordingly.
  - public/stickers.js = app copy of the approved sticker art (classes prefixed stk- to avoid clashes like .shop-scene.front). Animated rares: hologram figure (centred, shadow on card, 12 dilated slab layers, tilt relative to the card, depth scaled to card size; no mix-blend-mode inside the 3D card).
  - public/album.html (new nav tab between Profile and Challenge): set picker on pack click, tear-to-open, click-through stack, Show all, album grid with inspect + hover tilt. Pull rates only behind "Pull rates ?".
  - Shop: "Boosters" section with all booster sets, owned count, 1× / 5× buy (two-click), pull rates behind "?".
  - Profile editor: "Stickers" inventory tab, drag stickers onto the board as frameless sticker squares (1×1 / 2×2, same sticker any number of times).
- Fix: saving the profile layout dropped the favourite-champion choice (config only kept text) - champId (and sticker set/n) are kept now.

## 5.28.0 — 2026-10-11

- App icon skins (user idea): new cosmetic type 'icon' - 10 shop icons (5 refined 250, 5 fancy 500) + base 'icon-base-classic' (original 3TP). PNGs rendered from theme-lab/shop-app-icons.html into public/app-icons/<id>.png. electron-main.js: currentAppIcon()/applyAppIcon() set window + tray icon from progression.getEquippedIcon() (server runs in-process); IPC 'apply-app-icon' after equipping. Profile inventory tab "Icons" (applies immediately like themes). Shop: "App icon" offers, no profile hover preview. Icons excluded from Mystery/Try It On (a rented icon would not switch back). Desktop shortcut/start menu/exe keep the original icon.

## 5.27.0 — 2026-10-11

- Economy (user: "man soll nicht einen Monat grinden, um sich eine Sache leisten zu koennen"): coinsForTier 80/100/120 -> 240/300/360 (pass 2,400 -> 7,200), FALLBACK_COSMETIC_COINS 900, COINS_PER_OVERFLOW_STEP 100 -> 200, wheel segments x3 (EV 25 -> 75/day), new COINS_PER_GAME 30 + COINS_WIN_BONUS 20 per credited ranked game (halved from game 6 of the day like XP; only games credited from now on). Regular player ~13,700 coins/month (was ~3,450). Boosters (planned) become the coin sink.
- Pass "Recent games" shows the coins per game; "How to earn XP" lists coins; pass hint 200 coins per 30+ step.

## 5.26.0 — 2026-10-11

- Backup (user): Settings > Backup "Save backup… / Load backup…". Main process (IPC backup-export / backup-import / reload-main-window, native file dialogs) bundles every file under ttp-data plus the renderer's ttp_* localStorage into one JSON ({kind:'three-trick-pony-backup', version 1}). Riot API key and ttp-cache are NOT included. Loading validates the kind and rejects absolute/'..' paths, first writes a safety copy of the current state to userData/ttp-backups/before-load-*.json, then wipes and restores ttp-data and localStorage and reloads the main window.
- theme-lab/shop-app-icons.html: Lucky Horseshoes + Ember 3TP replaced by Galaxy Pony, Sunset Pony, Royal Crest, Low-Poly Pony.

## 5.25.3 — 2026-10-10

Full bug rundown: 10 pages x (real data / long names / API errors) x (default / minimum size), 22 themes x 3 pages, isolated logic tests for shop/voucher/claim - no JS errors, no overlaps.
- Overview / Challenge / Profile show the stored summoner name immediately instead of "No summoner loaded yet" for the first seconds while the account loads ("No summoner set yet" only when none is set).
- Roles & Picks: shortened champion names (e.g. "Twisted F...") show the full name as a tooltip.

## 5.25.2 — 2026-10-10 (incl. unreleased 5.25.0/5.25.1)

- Pass coins are claimed by hand (user): claimPassRewards puts coin tiers into pass.pendingTiers and 30+ steps into pass.pendingOverflow instead of state.coins (cosmetics stay automatic). POST /api/pass/claim { tier } | { overflow } | { all }. Older months' pending coins are credited automatically in readState (settleOldPasses). Pass grid: pulsing claimable tiles with a "Claim" tag, "Claim all · 🪙 X" next to the balance (2+ pending), "Claim 🪙 X" in the 30+ row; coins fly into the balance (WAAPI) and it counts up. Only the app's own animation setting disables the flight (Windows reports prefers-reduced-motion on this machine).
- Pass cosmetics (tiers 5-30) are claimed by hand too: they wait in pendingTiers (readState no longer auto-adds pending cosmetic tiers), claiming adds them to the inventory and a copy of the tile icon flies to the "Profile" nav tab, which pings (the clone gets the tile icon's size/opacity inline and copies canvas pixels - border icons were unstyled outside .pass-tier and flew invisibly). Claim all label shows coins + item count.
- Challenge page "Closest next": average trophies (AVERAGE_TROPHY_IDS) excluded.
- Shop wording "Active buffs" -> "Active effects" (+ slot/remove messages).

## 5.24.1 — 2026-10-10

- Magma Heart+: rock and lava are shaded separately and blended near the lake surface (smoothstep on the rock hit height) instead of a hard per-pixel rock-or-lava choice - removes the stair edges where the side walls meet the lake.
- Magma Heart / Magma Heart+: cards 78% opaque (was 60%) and a lighter --text-faint, so small labels stay readable in front of the bright lavafall.

## 5.24.0 — 2026-10-10

- 4 daily offers (DAILY_OFFERS, user: more choice = deliberate decision). Same-day shops with fewer slots are topped up without re-rolling the existing ones; daily grid 4 columns (2 below 1000px).
- Unaffordable prices: offers and Daily Goods keep showing the price (goods used to say "Not enough coins") with a red .short style, tooltip "Not enough coins".
- Shop previews of the standing Refined/Basic frames (circuit, kintsugi, origami, carved, mosaic, linen, night) are scaled down like the creature frames (Kintsugi covered its own name); voucher texts stay on one line.

## 5.23.1 — 2026-10-10 (incl. unreleased 5.23.0)

- Profile editor inventory (user design): "Monthly Pass" group = ONLY the running month's pass items; everything else (older pass items, shop, base) grouped by rarity Animated+ > Animated > Fancy > Refined > Basic, owned first then locked. Default/No frame and the 8 base themes lead the Basic group. Empty groups are skipped.
- "Show locked / Hide locked" button next to the collected counter: locked items are HIDDEN by default and it resets every time the editor opens (user); counter row wraps in the narrow panel.

## 5.22.3 — 2026-10-10

- Profile editor inventory: the whole "Shop" group was missing in all three tabs (bought shop items counted in x/y but were not listed). The catalog sends the display label source "Shop", the grouping compared against "shop"; it now groups by !passMonth && !base.

## 5.22.2 — 2026-10-10

- Voucher (user): only for TODAY's daily offers, expires at the next daily reset (granted with expiresAt = nextDailyReset; the "24h from first shop open" logic is gone). Weekly offers no longer show the voucher button; server rejects non-daily ids.
- Pass 30+ row: label is always "30+" (endless), step pills stay; short tooltip on the +5 ticket.

## 5.22.1 — 2026-10-10

- Shop hover previews feel instant when moving from item to item: no second 250 ms delay while a preview is open / was closed <400 ms ago.
- Shader theme live previews (magma, magma+, aurora, lanterns, sky isles): one compiled WebGL context per theme, reused on every hover
  (before: a new context + ~140 ms shader compile on EVERY hover, never released - Chromium started dropping old contexts after ~16).
  Offered themes are pre-drawn once at preview size shortly after the shop loads (requestIdleCallback never fired on this always-animating page).

## 5.22.0 — 2026-10-10

- Voucher (user idea): at pass step 30+5 (once per month, pass.voucherGranted) state.voucher is granted; the 24h start on the first
  /api/shop call after that (expiresAt null until then) so it can't run out while the app sits in the tray. Own slot under the buffs
  (not one of the 3). Redeem: POST /api/shop/buy { id, voucher: true } - Refined/Fancy offers in daily AND weekly, price 0, coupon untouched.
- Pass 30+ row: label shows the current step (30+N), step pills +1..+5 with the ticket on +5 and a status note.

## 5.21.0 — 2026-10-10

- Pass balance (user: "auch mal abschalten können"): PASS_XP_PER_TIER 1500 -> 1200 (tier 30 = 36,000 XP, ~46 pool games / ~32 with quests);
  30+ steps OVERFLOW_XP_FIRST 2500 -> 2000, OVERFLOW_XP_GROWTH 500 -> 300 (30+5 = 13,000 XP). Coins per tier unchanged.
  Players mid-month jump tiers on update; claimPassRewards hands out every skipped tier once.

## 5.20.1 — 2026-10-10

Layout audit of every page in every state (full / empty / long names / API errors / live game) at default, 1280, 1000 and minimum size:
- Main window minWidth 1120 / minHeight 700 (capped to the screen); below that the Setup button overlapped the nav. Settings size sliders now start at the minimum (getWindowInfo returns minWidth/minHeight).
- Overview: status line no longer pushes into the Live card when it is long (single line, ellipsis, full text as tooltip); "Today" shows a message when quests fail to load; flush-column sync without 1px rounding drift; "View profile →" hidden below 1350px so the name is not cut at minimum size (name has a tooltip).
- Pass tile (overview + champion): "Tier x / y | LP Bank" wraps as whole segments instead of running into the card padding.
- Challenge: load error no longer sits on top of the Goal Progress card (fits the 14px gap, tooltip for full text).
- Profile: without profile data shows "–" instead of a fake Level 1 / 0 coins / 0 XP.
- Trophies: load error shows "–" + the message right under the summary instead of "0%" and a line at the very bottom.
- Shop: Animated+ is only offered when it was actually rolled (the "sold out, go one rarity higher" fallback skipped from Animated straight to Animated+).

## 5.20.0 — 2026-10-10

- 28 shop cosmetics ported from theme-lab (shop-cosmetics-2.js, shop-scenes-2.js, loaded by nav.js after the v1 files):
  themes Magma Heart+, Magma Heart, Neon Overdrive (dev), Aurora, Lantern Festival, Sky Isles, Cherry Blossom Night, Arctic Shore;
  borders Optic Scan (dev), Lantern, Hextech Prism, Bubble, Nacre, Sunburst, Bronze;
  frames Spirit Dragon, Kraken, Phoenix, Netrunner HUD (dev), Runic Vines, Circuit Board, Kintsugi, Origami, Carved Wood, Mosaic, Linen, Night.
  Every Animated item has its own click easter egg. Shop pool now 60 items.
- New rarity Animated+ (crimson, flickering glow; prices 2600/3000/4000; daily 0.5%, weekly 2%).
- Developer's Choice badge on homage items (offerView.devChoice).
- Shop: big creature frames preview scaled down so they fit their card.
- Overview: both columns start and end flush (status line floats above, shorter column's last card grows).

## 5.19.1 — 2026-10-09

- Theme hover preview: 460x270 mini app (nav, title, cards in theme colours) over the live scene (TTPThemePreviewLive; starfall/koi run their real scene scaled down, others still images). Fixed a console error when hovering a theme while a frame is equipped.

## 5.19.0 — 2026-10-09

- 33 shop cosmetics (cosmetics.js source 'shop'; designs from theme-lab/shop-*.html):
  5 Animated (Deep Abyss, Neon City, Storm Crown, Obsidian Crown, Arcane Circuit),
  8 Fancy, 14 Refined, 6 Basic. Placeholder SHOP_ITEMS removed; stale offers re-rolled.
- public/shop-cosmetics.js: canvas renderers for shop borders/frames, registered via
  TTPCos.register (cosmetics-fx.js), one shared loop, honours fx-off/fx-paused.
- public/shop-scenes.js: theme scenes registered via TTPThemeFx.register (theme-fx.js);
  TTPThemePreview for small stills. Theme colours appended to style.css.
- Buying: POST /api/shop/buy (only items in your current offers, 20% coupon consumed),
  two-click confirm, live previews in offers, hover preview on your own profile.
- Overview shop tile now links to the shop; editor inventory grouped Pass / Shop / Basic.

## 5.18.2 — 2026-10-09

- Buff removal (user design): ✕ on hover, two-click "Remove? Coins are lost",
  no refund, 24h cooldown (`state.lastBuffDiscardAt`,
  POST /api/shop/buff/discard); during the cooldown the ✕ shows the time left.

## 5.18.1 — 2026-10-09

- Max 3 active buffs (MAX_BUFFS, "Buff slots full"); the buff bar always
  shows 3 slots ("Free slot" placeholders) + "x / 3".
- Daily Goods: empty slot has the same height as a filled one (128px).
- Shop columns are flex columns stretched to equal height, so both end at
  the same line; the left cards share the extra height; preview note moved
  below the whole grid.

## 5.18.0 — 2026-10-09

- Consumables (progression.js CONSUMABLES): 2 daily slots under the wheel
  (30% each empty, no duplicates), bought = used immediately, one buff per
  kind at a time, buffs expire (`state.buffs`, pruned on read):
  Double XP (+100% LEVEL XP only, next 3 games, `ledger.levelBonus`),
  LP Bank Booster (+50% on the next full bank, level + pass), Fresh Stock /
  New Highlights (reroll daily/weekly offers, pity untouched), Bonus Quest /
  Bonus Weekly (`state.bonusQuests`, BONUS_WEEKLY_POOL, rendered as a dashed
  "Bonus" row), 20% Coupon (buff, applied once buying exists), Mystery
  Cosmetic (random unowned, not basic, not the running pass), Try It On
  (24h rental, auto-equipped; rented items usable but not counted as
  collected; /api/theme-access + theme-fx.js revert expired trial themes).
- POST /api/shop/consumable {slot, choice}; two-click "Use now?" confirm.

## 5.17.2 — 2026-10-09

- Shop: the "?" now reads "Prices & rates ?" (like "How to earn XP ?" on the pass page), right-aligned in the Weekly Highlights header.

## 5.17.1 — 2026-10-09

- Shop "?": rates section renamed "Rates", columns "Daily offer" / "Weekly
  highlight" + intro line (user read the old columns as Frame/Theme);
  earlier-pass chance explained as a sentence (any type, priced by rarity).

## 5.17.0 — 2026-10-09

- Quests live (XP only, no coins): runSummaryBatch stores per-game quest
  stats (role, duration, cs, damage, dragons, epic monsters, solo kills,
  vision, control wards, kill participation) in the ledger and calls
  progression.creditQuests; getOverview evaluates + credits too (only with
  role/champion context). questLedger keys `d:<day>:<id>` / `w:<week>:<id>`
  make every quest count once per period; done quests can't be rerolled.
  Older ledger entries have no stats -> stat quests can't be met by them.
- 16 Basic cosmetics (`border-base-<theme>`, `frame-base-<theme>`, base:
  true): owned by everyone (ownsCosmetic/ownedList), simple ring gradient /
  frame in the theme's colours; editor groups Monthly Pass vs Basic.
- Shop "?" (Weekly Highlights header): price table + base chances per
  offer (from /api/shop `prices` / `odds`).

## 5.16.0 — 2026-10-09

- Rarities Basic / Refined / Fancy / Animated (cosmetics.js `rarity`,
  `PRICES`, `priceOf`): border 0/500/1,000/1,600, frame 0/650/1,300/1,900,
  theme 0/900/1,600/2,400. October pass: t5/10/15 refined, t20/25 fancy,
  t30 animated. Colours as --rar-* in cosmetics.css; tags in the editor
  collection and on shop offers.
- Personal shop: offers rolled once per day/week and stored in
  progression state (`shop`), owned items never offered, daily and weekly
  never show the same item; rotation rules are intentionally not
  described anywhere user-facing (see the comment in progression.js).

## 5.15.0 — 2026-10-09

- Collection view (user is a completionist): /api/profile-stats returns the
  full `catalog` (with source text, e.g. "October 2026 Pass · tier 20");
  the editor lists all cosmetics, missing ones greyed out with a lock, not
  clickable (no data-* attribute), tooltip with the source; "Collected x / y"
  bar per tab + x/y in the tab labels (base themes count as owned; default
  border / no frame don't count).

## 5.14.0 — 2026-10-09

- Economy (user decisions): pass 30+ steps grow by 500 XP each
  (2,500 / 3,000 / 3,500 ...; still 100 coins, already claimed steps kept);
  quests give NO coins; placeholder shop prices ~doubled (border 500/1,000,
  frame 650/1,300, theme 900/2,000 simple/fancy).
- Wheel remembers today's result (`wheel.lastIndex`, `todayIndex` in
  /api/shop); the small wheel stays rotated onto it until the next spin.

## 5.13.1 — 2026-10-09

- Small visual tweak on the shop page.

## 5.13.0 — 2026-10-09

- Provisional shop (`public/shop.html`, nav "Shop" now live): daily 3 offers
  (rotate with the quest day, 06:00) + weekly 2 shop-exclusive highlights
  (Monday 06:00), seeded per day/week from placeholder pools in
  progression.js; items not purchasable yet, prices are placeholders.
- Lucky Wheel: small SVG wheel, click -> zooms to the screen centre (overlay),
  one free spin per quest day (server-side `wheel.lastSpinDay`, second spin
  -> 400), placeholder coin segments/weights; result credited to coins.
- One small private extra on the shop page.
- Pass coins per tier: 80 (1-10) / 100 (11-20) / 120 (21-30), total 2,400
  unchanged; already claimed tiers keep what they paid.

## 5.12.1 — 2026-10-09

- Profile identity widget (row sizes): CSS grid, picture always centered in
  the first grid cell, name always starts at the second cell; all borders
  share one picture size (70% of a cell, was up to 100px / 66px for the
  overhanging ones), overhanging borders may spill over the widget edge
  (widget overflow visible, z-index 2); pumpkin side margin disabled there.

## 5.12.0 — 2026-10-09

- Theme Lab designs ported into the app (user-approved demos in theme-lab/).
- `public/theme-fx.js` rewritten: scenes with mount/unmount.
  - hallows: static DOM scene behind content (moon mirrored, bats, hills,
    tree + lantern, graves, fence + cat, candles, pumpkins); cat easter
    egg via position click (5x).
  - haunted: WebGL fog/moon/stars + 2D canvas (lantern hole following the
    mouse, 9 ghosts fleeing the light, dimmed lightning + manor); ghost
    easter egg (5 ghosts -> boss BOO). Clicks on interactive elements
    never count.
  - Container opacity = animation level; old body::before/::after decor
    and .theme-fx-canvas removed.
- New `public/cosmetics-fx.js` (loaded via nav.js): MutationObserver
  decorates every `.cos-border` with its border deco (pumpkin shell +
  candle glow + side margin; Widow's Nest ring/webs/dew + dangling
  spider >=64px + crawler, one shared rAF loop that pauses with
  fx-off/fx-paused). `TTPCos.decorateFrame(wrap, id)` builds Cobweb
  (corner webs, sag thread, draft sway) and Ectoplasm Manor (ecto edge,
  hover/intro vines, subtle 3D tilt off in edit mode).
- Renamed: Haunted Halo -> Widow's Nest, Haunted Manor -> Ectoplasm Manor
  (ids unchanged, so ownership/equipped survive).
- Profile identity widget: smaller picture for the overhanging borders so
  they are no longer clipped top/bottom.

## 5.11.1 — 2026-10-09

- Profile identity widget: "Challenger since" -> "Pony since" (Challenger reads like the LoL rank).

## 5.11.0 — 2026-10-09

- Theme picker removed from Settings; all themes (8 basic + owned pass
  themes) live in the profile editor's inventory, tab order Themes /
  Borders / Frames / Stickers. Settings keeps "Animations" (off / while
  using / always) + ensureOwnedTheme after an account reset; settings
  window 772 -> 750px.
- theme-fx.js also toggles `html.fx-off` / `html.fx-paused`, cosmetics.css
  stops / pauses all border + frame CSS animations accordingly.

## 5.10.0 — 2026-10-09

- New monthly structure (user design): tiers 5/20 = profile picture border
  (simple/fancy), 10/25 = profile frame around the widget board
  (simple/fancy; fancy draws in once on open, pulses on click, optional
  background toggle), 15/30 = app theme (simple accents / animated).
  October 2026 = Halloween: Pumpkin Ring, Cobweb, All Hallows, Haunted
  Halo, Haunted Manor (+ night background), Haunted Night (animated).
  The old test borders are gone; readState re-grants the current
  cosmetic of every already-claimed cosmetic tier (idempotent) and drops
  unknown ids from inventory/equipped.
- `public/theme-fx.js` (loaded via nav.js): canvas at z-index -1 behind the
  content (haunted theme moves the page background to <html>, body
  transparent); ghosts, occasional bat, fog; 30fps; setting
  `ttp_theme_anim` off / active (mouse in window or < 5s since last input)
  / always, smooth fade in/out, nothing while hidden. Deliberately NOT
  tied to OS prefers-reduced-motion (the user's Windows has it on, which
  had silently disabled ALL cosmetic animations, incl. spinning borders).
- Settings: owned pass themes as "Monthly Pass" optgroup (fallback to
  Classic if not owned), "Theme animation" select replaces the hint line;
  settings window 760 -> 772px (fits 735/735).
- Profile editor inventory: Borders / Frames (+ "Show profile background")
  / Themes (personal, applied immediately) / Stickers (soon).
  equip types frame + frameBg. Pass tiles show frame/theme previews.
- Bug: "?" hint popups vanished behind the next glass box (each
  backdrop-filter box is its own stacking context) -> box with an open
  hint gets z-index 40 via :has().

## 5.9.0 — 2026-10-09

- Welcome popup (nav.js `maybeWelcome`): only if `ttp_welcome_seen`,
  `ttp_summoner_name` and `ttp_challenge_start` are all missing (fresh
  install / factory reset clears localStorage; existing users never see
  it). 4 short steps, Setup button glows above the dim overlay with a
  "Setup is always up here" bubble; button "Let's go" (on Setup) or "Go to
  Setup" (elsewhere) sets the flag.

## 5.8.2 — 2026-10-09

- Challenge page Roles & Picks legend: "Fill" -> "Off role / Fill".

## 5.8.1 — 2026-10-09

- Nav pill: when no item is active (Setup page), the pill no longer grows
  from the left edge (left 0 / width 0) to the target - it is placed at the
  target and pops in (opacity + scale 0.7 -> 1). Tab-to-tab still slides.

## 5.8.0 — 2026-10-09

- Nav items now Overview (home: icon + gold ring always) / Profile /
  Challenge / Pass / Trophies / Shop (disabled "soon"). Setup is a separate
  `.setup-btn` text pill top-right (right:188px, left of the changelog
  button). Trophies is top-level (no back link anymore); role/champion keep
  "← Challenge".
- Sliding `.nav-pill` behind the active item: on a nav click the pill
  animates (0.18s) to the target, navigation follows after 170ms; placed
  without animation on load, re-placed on fonts.ready/resize.
- Nav links more compact (padding 11px), static breakpoint raised to
  1640px (overlap with the title measured up to ~1560px).

## 5.7.2 — 2026-10-09

- nav.js global click guard (capture phase): links to the current page do
  nothing (active nav item also gets cursor:default), and once a navigation
  started, further internal link clicks are ignored (reset on pageshow).
  Tested: 4x Pass on Pass = 0 reloads, 4x Overview = 1 navigation.

## 5.7.1 — 2026-10-09

- Activity feed: player name (gameName without #tag, ready for friends) +
  colored won/lost / gained LP.
- nav.js: `PARENTS` map adds a "← Challenge" back link under the nav on
  trophies/role/champion (`.sub-back`).
- Full test pass (all 8 pages + settings window: no JS errors, no failed
  requests; reset+start challenge, changelog panel, quest reroll,
  opponent analysis + search, favorite champion widget, cancel, light
  theme, narrow widths). Fixes from it:
  - Bug: nav overlapped the page title between ~1150 and ~1450px width (and
    the trophies title, which sat over the left column only) -> nav goes
    static above the title below 1460px; trophies h1/subtitle span the
    full header grid.
  - Bug: in profile edit mode the side panels covered the board below
    ~1300px -> board shrinks to fit between the panels.
  - "Champion Selection page" texts renamed to "Setup page".
  - Last Game XP gets a backdrop (unreadable over bright splash art in the
    light theme).
  - Settings "Reset Account Progress" text now mentions coins, borders and
    profile layout (still fits without scrolling: 723/723px).

## 5.7.0 — 2026-10-09

- Old overview.html (pony selector, record, matchups, last 10, Load button
  with cooldown, opponent analysis) moved to `champion.html` (copy with the
  profile card/tile grid removed, null guards, `?champ=<id>` preselect).
  Pony cards on challenge.html link there; nav marks it as Challenge.
- New overview.html written from scratch as home screen: left profile card,
  2x2 tiles, Last Game (+ LP Bank bar); right Live Game, Today (game pips +
  dailies), Activity (own games + LP bank events, friends placeholder).
  Runs the summary scan on open and every quarter hour (W/L, matchups, XP
  credit) + achievements job for the trophy %.
- `GET /api/live-game` (spectator-v5 `getActiveGame`, 404 -> not in game):
  me/allies/enemies with smite flag; overview polls every 60s while visible,
  shows your record vs each enemy from the pony's matchups.

## 5.6.0 — 2026-10-09

- `public/nav.js` + `.top-nav` (style.css): fixed main nav top-left on all
  pages (Setup/Overview/Challenge/Pass/Profile; trophies+role count as
  Challenge). All back-arrow buttons removed. Static below 1150px width.
- challenge.html tabs replaced by views: `challenge.html` (Challenge) and
  `challenge.html?view=pass` (Pass & Quests). Overview grid now Challenge
  (Day N | role), Pass, Trophies, Shop; Roles & Picks card removed, the
  Roles card on the Challenge page links to role.html.
- Profile editor: 21 widgets in 5 groups (Stats, Champions, Progress,
  Personal + identity), many more sizes per widget (identity 6x1/4x1/3x2,
  bio 1x1..6x1/2x2/3x2, ...), live content preview while resizing, new
  widgets are dragged from the left panel (mini grid preview of the
  default size, ghost preview on the board, red if blocked). Size badge
  only on hover. New lifetime stats for widgets: pass, lpBank,
  recentGames, bestWinStreak, poolGames.

## 5.5.0 — 2026-10-09

- profile.html rebuilt as a widget board: 6-column grid (square cells via
  container query units), widget catalog `WIDGETS` with allowed sizes per
  type and size-aware render (identity 6x1 fixed; challenges/games 2x1,3x1,
  6x1; mostPlayed 1x1,2x1,2x2,3x2; rank 1x1,2x1; winrate/level 1x1;
  trophies 1x1,2x1; bio 2x1,3x1,6x1,3x2 with editable text).
- Edit mode ("Edit profile" text button below): slot outlines, drag to move
  (snap, overlap rejected), corner handle snaps to the nearest allowed
  size, x removes; left panel adds widgets / Save / Cancel / reset; right
  panel = cosmetics inventory with tabs (Borders live, Backgrounds/
  Stickers/Themes placeholders). Border equip applied on Save.
- Layout persisted in progression.json `profileLayout` via
  `POST /api/profile/layout` (validated: <=40 widgets, in bounds, bio text
  <=280 chars); returned by /api/profile-stats.

## 5.4.1 — 2026-10-09

- Challenge tab filled (user: looked bare): Goal Progress bar (start snapshot
  from /api/rank-history points[0] -> current -> LP goal), 3 pony cards with
  splash art (byChampion: W/L, KDA, CS/min, lane WR), Roles split (main /
  second / fill from roleBreakdown), Trophies mini card (closest 3 from
  ttp_last_trophy_snapshot, excluding provisional >=100% avg trophies).

## 5.4.0 — 2026-10-09

- challenge.html: tabs "Challenge" (account card + LP graph) / "Pass &
  Quests" (quests, XP, pass); last tab remembered in localStorage
  (`ttp_challenge_tab`). Level row removed (lives on the profile).
- Recent XP + LP Bank merged into one "XP" card.
- Pass bar now shows XP inside the current tier (tier count is visible in
  the grid); full when the pass is complete.
- `coinsForTier`: 50 (1-10) / 100 (11-20) / 150 (21-30), same 2,400 total.

## 5.3.1 — 2026-10-09

- Overview: profile card stays full width, Challenge & Pass / Trophies /
  Roles & Picks / Shop (placeholder, "Coming soon") now a 2x2 tile grid.

## 5.3.0 — 2026-10-09

- Monthly pass (progression.js): `state.passes['YYYY-MM'] = { xp, claimedTier,
  claimedOverflow }`, XP goes to the month of the game (LP bank: month of the
  fill). No challenge reset anymore. Tiers 5/10/../30 = that month's
  cosmetics from the new `server/lib/cosmetics.js` (fallback 300 coins if a
  month has none), other tiers 100 coins, 30+ = 100 coins per 2,500 XP.
  Rewards claimed once per tier per month. Old `passXp` state is migrated
  by rebuilding passes from the ledger + LP bank events.
- Coins, inventory, equipped border in progression state;
  `POST /api/cosmetics/equip`. 6 test borders for October 2026 in
  `public/cosmetics.css` (class `cos-<id>`, wrapper `.cos-border`).
- challenge.html: pass box shows month, ends-in, coin balance, reward per
  tier, 30+ bar; box fills the column height evenly (rows 1fr).
- profile.html: border shown on the profile icon, coin pill, "Borders" list
  to equip; overview profile card shows the equipped border.

## 5.2.2 — 2026-10-09

- Overview "Challenge & Pass" card: tier and LP Bank separated by a thin
  vertical divider instead of a dot (user: dot not enough).
- challenge.html: both progression columns stretch to equal height, the last
  card in each column fills the remaining space.

## 5.2.1 — 2026-10-09

- Level curve: `xpForLevel` = min(4000, 2000 + 100 x (level-1)) instead of
  2000 + 250 x (level-1) without cap (user: far too steep). Level 20 now
  ~85 games instead of ~135, level 50 ~270 instead of ~625. Pass stays
  linear at 1500/tier (user likes that).

## 5.2.0 — 2026-10-09

- profile.html renamed to challenge.html ("Challenge & Pass": account card,
  quests, pass, LP Bank, Recent XP) - user wants everything about the current
  challenge to stay together there. Tightened vertical spacing, right column
  now Recent XP -> LP Bank -> Challenge Pass, explanatory notes moved behind
  "?" hover hints (`.hint` / `.hint-pop`).
- New profile.html = real player profile built from scratch: icon (future
  border slot), name, level bar, lifetime stats from `/api/profile-stats`
  (challenge history + progression ledger), most played, locked cosmetic
  slots placeholder.
- Overview: profile card -> profile.html, new "Challenge & Pass" card below
  it -> challenge.html (shows pass tier + LP Bank).
- Ledger entries now also store champName (for "Most Played").

## 5.1.0 — 2026-10-09

- Games now actually award XP (first real XP source). `progression.creditMatches()`
  is called at the end of every `runSummaryBatch` scan (Overview/Profile/Role
  page + 15-min background refresh) with every non-remake ranked game since
  challenge start. Per game: category XP (pool 500 / main other 300 / second
  250 / off 50) + win 150 + 10 per kill + 5 per assist, halved from game 6
  of the quest day (06:00 reset). Each matchId credited once ever (ledger), so the user's
  pre-existing games since challenge start get their XP retroactively.
- Pass XP resets when the challenge start changes; level XP never does.
- XP multiplier (difficulty x LP distance, v5.0.0) removed completely: it was
  freely chosen at start and boosted every game without having to reach the
  goal (user: abusable). index.html badge, /api/progression/multiplier and
  ttp_xp_multiplier are gone.
- LP Bank (`progression.creditLp`): each scan compares the current comparable
  LP with the last seen value; only gains go into a 0-100 bank, overflow
  carries over, +1000 XP (level + pass) per fill. First run seeds from the
  challenge-start snapshot; account switch = new baseline, no credit. If
  several games happen between scans only their net gain counts.
- Profile: new "Recent XP" card (last 5 credited games, breakdown in tooltip),
  "games today" pips now real, kill/assist rows split. "How to Earn XP" card
  replaced by a hover popup in the Recent XP header; new LP Bank card.
  Quests and trophies still don't award XP.

## 5.0.3 — 2026-10-08

- Removed the temporary pass demo again (`DEMO_PASS_XP` gone). The v5.0.2
  GitHub release + tag were deleted on the user's request ("nicht update
  worthy, nur fuer mich"), and 5.0.2 is gone from the in-app What's New.
  The clearer unlocked/current tier styling from 5.0.2 stays (listed as a
  refinement under 5.0.3). Version continues at 5.0.3 because the user's
  own install already runs 5.0.2.

## 5.0.2 — 2026-10-08 (release deleted)

- TEMPORARY demo (user wants it removed again right after): `DEMO_PASS_XP`
  in server/lib/progression.js forces the pass to tier 15 + 900/1500 XP,
  "· DEMO" next to the tier count. Set it to null to remove.
- Pass grid styling: unlocked tiers stronger (30% gold fill, light text),
  the tier being worked on gets a gold frame/glow + a mini progress bar
  along the bottom (XP into that tier in the tooltip).

## 5.0.1 — 2026-10-08

- XP preview: win bonus added (user: "Sieg-Bonus ja"), placeholder +150 XP
  on top of the per-game XP, any category. Multiplier confirmed to apply
  to ALL XP; label now reads "Multiplier on all XP".

## 5.0.0 — 2026-10-08

- XP system, PROVISIONAL UI preview only (no XP is awarded yet, all at 0).
  `server/lib/progression.js`: placeholder numbers (per game 500/300/250/50
  for pool champ / main role other champ / second role / off-role, 10 per
  kill+assist, 750 per trophy, all XP halved after 5 games/day), level
  curve 2000 + 250*(level-1), pass 30 tiers x 1500 XP, difficulty
  multipliers (easy 1.0 .. majestic 1.5) x LP distance factor
  (1 + min(0.5, (dist-200)/2000)). Daily quests: First Win + Champion of
  the Day (seeded by date from the pool) + 1 role quest (1 reroll/day);
  weeklies: 2 wins with each champ, 3-win streak (any champ), +75 LP.
  Day boundary 06:00 local, week Monday 06:00. State in
  userData/ttp-data/progression/progression.json.
- API: GET /api/progression, POST /api/progression/reroll,
  GET /api/progression/multiplier, POST /api/progression/reset.
- profile.html: level badge + XP bar in the account card, Daily/Weekly
  Quests (progress bars, XP values, games-today pips 1-5 then "5+ · ½ XP"
  with hover explanation), Challenge Pass grid, "How to Earn XP" table and
  the challenge multiplier.
- index.html: "XP ×N" badge top-right in Summoner & Challenge (absolute,
  no extra row - page 1 still fits without scrolling); preview from level +
  LP distance, locked into localStorage `ttp_xp_multiplier` on start,
  removed on reset.
- settings.html: "Reset Account Progress" under the factory reset; window
  height 725 -> 760 so it still doesn't scroll.
- overview.html: "Lv N" pill on the compact profile card; "View profile"
  hidden below 760px width so the name has room.

## 4.29.0 — 2026-10-08

- Profile moved to its own page `public/profile.html` (full account card:
  icon/name/rank-note, W/L, rank, LP since, streak, LP goal, challenge
  timer, LP graph). Loads via /api/account + /api/summary-batch (cached
  matches) + /api/rank-history, like role.html.
- overview.html: account card replaced by a compact clickable card
  (`#profileCard`, trophies-card style): icon, name, W/L right next to
  it, "View profile →". Moved CSS/JS (rank helpers, LP graph, streaks,
  LP goal, challenge timer) removed from overview.html.

## 4.28.9 — 2026-10-05

- Fix: viewing a past challenge on trophies.html showed the role trophies
  of the CURRENT role (user switched Mid -> Jungle; past Mid challenges
  showed empty Jungle trophies, their Mid values had no slots). The grid
  was built once for the current role and `applyAchievementProgress()`
  only fills ids that exist. New `buildTrophyGrid(forRole)` /
  `resetTrophyGrid(forRole)`; past entries are rendered with their own
  role (`entry.role`, or inferred from the snapshot's role-trophy ids for
  old entries), incl. Support variants of universal trophies and the
  tooltip role tag. Role note says "the role this past challenge was
  played in"; restored when going back. History data itself was always
  complete (both Mid entries had all 5 Mid trophies stored).
- Verified in dev Electron with a copy of the user's data (current role
  Jungle, two past Mid challenges) using real mouse clicks.

## 4.28.8 — 2026-09-30

- Roles & Picks placeholder skeleton (`TTPRoleChart.renderSkeleton`),
  shown with no games AND while loading (replaces the empty card with
  "Loading …" / "No ranked games in this challenge yet"): same layout as
  the real chart - gridlines (no axis numbers, the ghost bars have no
  value), 4 dashed ghost bars with "0", role labels, the 3 pool champs
  dimmed under "your 3 picks", "no games yet" in the other columns. Status
  line: "No ranked games yet – your games will show up here" / scan
  progress. Verified in dev Electron with the user's data (0 and 46 games).

## 4.28.7 — 2026-09-30

- index.html: the challenge box heading reads "Your Challenge" instead of
  "Start Challenge" (it also holds timer, Reset and Go to Overview once a
  challenge runs; before that it no longer duplicates the button's text).

## 4.28.6 — 2026-09-30

- index.html: "Go to Overview →" moved into the Start Challenge box, in one
  row with "Reset Challenge" (only visible once a challenge runs). The
  floating gold pill beside the grid (4.26.x) looked foreign: the only
  element outside the grid, aligned to nothing, the only filled/glowing
  control on the page. Now same shape/font/size as the page's other
  buttons, filled with the theme gold as the primary action. Old
  `.overview-nav-btn` CSS removed from style.css; `.content` no longer
  needs position:relative. Same row -> box height unchanged, page still
  fits (1077px). Verified with real mouse click -> overview.html, in
  default/Freljord/Hextech.

## 4.28.5 — 2026-09-30

- Removed the temporary Roles & Picks test hook from 4.28.1 (agreed with
  the user): no more `debug-role-stats.json` override in `runSummaryBatch`,
  no "Simulated test data" badge on role.html, no "TEST DATA" prefix on the
  Overview card. server.js is byte-identical to 4.28.0 again. The test
  file itself was deleted from the user's `ttp-data`.

## 4.28.4 — 2026-09-30

- Overview "Roles & Picks" card: with no games (and before data loads)
  the mini chart shows 4 grey stubs (`TTPRoleChart.emptyMini()`, 10px,
  --text-faint at 75%) instead of the round empty-dot placeholder, so the
  icon always has the same shape (user request).

## 4.28.3 — 2026-09-30

- Bars: only the game count above each bar; win rate is a "NN% WR" badge
  sitting on the win/loss seam, green >50 / red <50 / neutral =50. Edge
  cases handled in role-chart.js with pixel geometry (plot area 228px):
  0 games -> no bar/badge, just "0"; wins-only / losses-only -> badge
  clamped inside the bar at the top/bottom edge; bar shorter than the
  badge (<24px) -> badge above the bar, count above it; "NW"/"NL" labels
  only when the segment is >=16px AND >=18px away from the badge.
  Verified 7 variants (1-game bars, 30 wins only, 200 games, one loss only,
  tiny counts, no games...) in dev Electron: no overlapping/clipped labels,
  no page scroll, no errors.
- Renamed "Role Balance" -> "Roles & Picks" (user disliked the old name);
  on role.html the heading now sits directly above the chart instead of in
  the page header. Overview card shows only the on-plan "NN% WR", colored.

## 4.28.2 — 2026-09-30

- role.html / role-chart.js, per user spec: 3 champs per bar (was 5), then
  "▾ N more"; clicking opens a panel in the same row style attached right
  under the list (visually separated, floating - no layout shift),
  max 10 rows then scrollable, "Show less" / click outside / Esc closes, one
  open at a time. Panel height is capped to the space left in the window;
  it opens downward if >= 5 rows fit, otherwise upward (70% window).
  Closed panels are display:none (a hidden absolute panel still counted
  toward page height and made the page scrollable).
- Each champ column is its own subtle box with wider gaps - the record on
  the right no longer reads as belonging to the neighbour column's champ.
- Chart card is vertically centered in the free area under the header.
- Verified in dev Electron (user data copy + 15-champ column) at 1077px and
  860px window height with real mouse clicks: no page scroll, no errors.

## 4.28.1 — 2026-09-30

- TEMPORARY test hook (user wanted to see the Role Balance chart with ~30
  games before having real ones): if `ttp-data/debug-role-stats.json`
  exists, `runSummaryBatch` replaces `roleStats` with its content and sets
  `roleStatsSimulated: true`; role.html shows a red "Simulated test data"
  badge, the Overview card prefixes "TEST DATA ·". The file only exists on
  the user's machine (written by hand: 30 games, Mid/Fizz-Akali-Anivia,
  Support second role) - inert for everyone else. To remove together with
  the user later: delete the file, then drop the hook in a later version.

## 4.28.0 — 2026-09-30

- Role Balance, designed together with the user: vertical stacked bar
  chart, x-axis = 4 categories (main role + pool champ "Ponys", main role
  + other champ, second role with any champ, off role), bar height = games,
  wins (bottom, --green) / losses (top, --red) stacked; label above each
  bar "games · WR%". Scaling: tallest bar ~full height, axis ends at the
  tallest value rounded up to a nice step (<=5 ticks: 8->8, 23->25,
  200->200) so the chart keeps its size from 8 to 200+ games. Under each
  bar the champs, most played first, "icon Name 5 (4W/1L)", top 5 + "+N
  more" (tooltip lists the rest). Segment labels hidden when <16px tall.
- Server: `runSummaryBatch` now also returns `roleStats` (per category
  wins/losses + sorted champ list with key/id/name/W/L). `roleBreakdown`
  kept for compatibility.
- New shared `public/role-chart.js` (`renderFull`, `renderMini`,
  `summaryText`, `niceAxis`); role.html (was a placeholder) renders the full
  chart via the same `/api/summary-batch` scan (matches are cached);
  overview.html's Role Balance card shows 4 mini stacked bars instead of the
  donut, text "X% on plan · Y% WR there". role.html header now centered.
- Verified in dev Electron with a copy of the user's data (13 and 46
  games) at the user's window size (fits without scrolling), Freljord +
  Hextech + default themes, no errors.

## 4.27.6 — 2026-09-30

- trophies.html: Current Challenge card no longer dashed; it is highlighted
  with `--live-accent` only while the live view is shown, a clicked past
  entry uses `--history-view-accent`. Both are now defined PER THEME in
  style.css (user: every theme has different colors, nothing may get lost) -
  e.g. Freljord's gold is orange (#e8935a, ~ the old fixed amber) -> past
  accent is ice blue there; Hextech's gold is teal (~ green) -> live accent
  is warm yellow, past accent pink. Checked visually in all 8 themes.
- Fix: `.history-entry:hover` (declared later, same specificity) overrode
  the `.active` border color, so the selected card lost its highlight
  while hovered / right after clicking.
- What's New button pulses (`.changelog-btn.has-news`) until What's New is
  opened after an update (same last-seen version as the "New since your
  last update" section). No prefers-reduced-motion opt-out on purpose: the
  user's Windows reports `reduce`, which would have hidden the requested
  blinking entirely; it's a slow color pulse, no motion.
- Verified in dev Electron with the user's data and real mouse events.

## 4.27.5 — 2026-09-30

- Root cause of "Back to current challenge does nothing" (4.27.3 and
  4.27.4): in the grid-stacked `.status-slot`, the hidden `.rules-status`
  (opacity 0 -> own stacking context) was painted ABOVE the non-positioned
  banner and swallowed every real mouse click on the button. My headless
  tests used `el.click()`, which bypasses hit-testing, so they passed.
  Reproduced in an isolated copy of the installed app with CDP
  `Input.dispatchMouseEvent` + `elementFromPoint` (returned `rulesStatus`).
- Per user request the button is gone: the "Current Challenge" card above
  Challenge History is now the way back (`showCurrentChallenge()`), marked
  `.active` while the live view is shown (no more muted/greyed style).
  Hidden slot children get `pointer-events: none`.
- Banner text: "Viewing challenge from X - Y · some numbers may differ"
  (older rules: "· older trophy list, some numbers may differ").
- Verified in dev Electron with a copy of the user's real data and real
  mouse events: past -> current -> past -> current, no errors.

## 4.27.4 — 2026-09-30

- Fix: "Back to current challenge" could leave the past challenge's
  trophies in the grid. `applyAchievementProgress()` only touches trophies
  present in the given data, and 4.27.3's back handler called it with `[]`
  when no live result existed yet (scan still running/failed) - so nothing
  was reset. Now the grid is restored from a pristine snapshot
  (`resetTrophyGrid()`) before EVERY switch (both directions, also fixes
  values leaking between challenges with different trophy sets), and a
  new scan is started if none is running and no live result exists.
- Gold frame now wraps only summary -> grid (`.trophies-frame`), not the
  notes/status lines below; spacing under the grid tightened and the
  bottom status line reserves 1 line instead of 2 (it is the last element,
  nothing below can shift). At the user's window (1796x1116, ~1077px inner
  height) the page was 1103px tall -> scrollable, frame cut off at the
  bottom; now exactly fits (1077), frame fully visible.
- Banner text: "Viewing challenge from X - Y · trophies and stats as they
  were back then" (or "· older trophy list - targets and stats may differ
  from today") instead of "read-only snapshot" wording.
- Verified headless at 1796x1077 inner: live -> past -> back, with and
  without a finished live scan; grid position constant, no exceptions.

## 4.27.3 — 2026-09-30

- trophies.html: switching into / out of a past challenge no longer moves
  anything (user: "das hin und her gespringe sieht so unsauber aus").
  The banner used to expand at the top (max-height animation) and push the
  whole column ~70px down; it now shares a grid-stacked `.status-slot` with
  the "rules status" line under the progress summary and just cross-fades.
  The gold outline now fades in (outline doesn't affect layout anyway).
  "Back to current challenge" used to `location.reload()` (empty re-render,
  full re-scan, jump to top); it now re-renders the cached last live result
  (`lastLiveResult`/`renderLiveResult`) in place. The 15-min auto-refresh
  no longer overwrites the grid while a past challenge is shown - it only
  updates the cache. Verified headless: trophy grid stays at the same page
  offset (484px) in live -> past -> back, no exceptions.

## 4.27.2 — 2026-09-30

- New `POST /api/challenge-history/close` (used by "Reset Challenge" in
  index.html instead of `/update` + `/achievements/clear-state`): recomputes
  the trophies from the matches via the new shared
  `computeAchievementProgress()` (extracted from `runAchievementsBatch`),
  then closes the entry and clears the finalized state. The localStorage
  snapshot is only a fallback if the recompute fails. Before, the closed
  entry got the last snapshot trophies.html happened to save (user's lost
  challenge had Win Streak 4/3 stored vs. 6/3 real), or 0/21 if the Trophies
  page was never opened - which the 0-trophy rule then deleted outright.
- `challengeHistory.startEntry()`: any still-open entry from an earlier
  challenge (reset couldn't close it, e.g. puuid not resolvable) is closed
  at the new start time with its last synced numbers (0-trophy rule applies)
  instead of dangling as "ongoing" forever.
- Tested against an isolated server with the real puuid: stale fallback
  (4/3) was replaced by the recomputed 6/3; safety-net close verified.

## 4.27.1 — 2026-09-30

- `build/installer.nsh` (`build.nsis.include`): `customInit` copies
  `$INSTDIR/resources/app/server/data` to `%APPDATA%/three-trick-pony-desktop/ttp-data`
  (only if that doesn't exist yet) BEFORE the old version is uninstalled.
  4.27.0's own migration in dataPaths.js could never see legacy data on an
  auto-update, because the update (driven by the old app) had already
  wiped it - this closes that gap for anyone updating from <=4.26.5 straight
  to 4.27.1+. Build verified (NSIS compiles); the real upgrade path from an
  old install was not exercised.
- What's New: consecutive versions without `notable` text are merged into
  one block ("v4.26.0 – v4.26.5", date range, combined Refinements/Bug Fixes
  labels). "5 older" / "Load 5 more" now count blocks, not versions; new vs.
  older are grouped separately so a block never spans that boundary.
- (Not a code change) The user's lost challenge (26.09. 17:41 – 30.09.
  09:00 UTC) was restored into their history file: since/until recovered
  from leftover localStorage LevelDB records, trophies recomputed from the
  13 real ranked matches with the app's own engine (current rules v3, so
  e.g. Assassin shows 11/6 instead of the remembered 8/4), start rank
  Plat IV from the dev folder's rank history. Entry flagged `restored: true`.

## 4.27.0 — 2026-09-30

- **Data loss on every auto-update fixed.** `server/data` (challenge
  history, rank history, achievement state) and `server/cache` lived inside
  the install dir, which every auto-update replaces - found when the user
  asked why an old challenge was missing from the history (on disk the
  installed app's `data` folder was recreated at 15:27, 2 min after the
  4.26.5 install). New `server/lib/dataPaths.js` moves both to
  `TTP_USER_DATA_DIR/ttp-data` and `ttp-cache` (not `data`/`cache`:
  Chromium already has a `Cache` dir there, Windows is case-insensitive),
  with a one-time copy from the legacy location if the new one doesn't exist
  yet. Dev mode without Electron keeps using `server/`. Factory reset wipes
  both new and legacy dirs.
- Challenge history entries now store `rulesVersion` (achievements.js
  RULES_VERSION) with every trophy snapshot; `/list` returns
  `currentRulesVersion`. trophies.html marks past entries from another rules
  version as "Older trophy list" (card + banner text) instead of anything
  hiding them. Nothing ever filtered by rules version before - the missing
  challenge was purely the data-loss bug above.
- What's New regrouped (explicit user request): only user-relevant changes
  are listed as text; everything else is a count shown as a "Refinements"
  or "Bug Fixes" label. All existing entries re-sorted into the new scheme.

## 4.26.5 — 2026-09-30

- `index.html`/`style.css`: 4.26.4's right-window-edge spot was still not
  what the user meant - the "Overview →" pill now sits directly beside the
  content grid (absolute child of `.content`, `left: calc(100% + 28px)`,
  vertically centered). Arrow-only below 1180px; between 901-1000px (where
  even the arrow would overflow and cause horizontal scroll) it falls back
  to `position: fixed` at the window edge.

## 4.26.4 — 2026-09-30

- `index.html`/`style.css`: the gold "Overview →" pill moved out of the
  top-right icon row ("da oben ist es fehl am Platz") to the right window
  edge, vertically centered. Still `position: fixed` so it takes no grid
  row (no 70%/80% scroll regression). Below 1100px viewport width the
  label hides and it shrinks to an arrow-only button at `right: 8px` so it
  doesn't cover the 860px grid.

## 4.26.3 — 2026-09-30

- `index.html`/`style.css`: the 4.26.2 "Overview" icon (a 34px circle
  matching Settings/Updates/What's New) was immediately rejected by the
  user - "das ist der wichtigste Button... da sieht den keine Sau und ist
  auch voellig unintuitiv." As a same-sized, same-style outline circle it
  had zero visual weight relative to the utility icons next to it, even
  though it's the primary way to proceed past this page. Replaced with a
  solid gold pill button with text ("Overview →"), same position (top
  right, still off the grid so it doesn't reintroduce the 70%/80% scroll
  regression from before 4.26.2), but now unmistakably the most visually
  prominent element in that row - full gold fill + glow instead of an
  outline, larger, with a label instead of a bare arrow.

## 4.26.2 — 2026-09-30

Five small user-requested fixes/tweaks in one batch:

- `overview.html`: had two "Three-Trick-Pony" headings after the 4.25.0
  Role Balance work (the static `.subtitle` in the site header, plus the
  new `otpRoleHeading` paragraph above the champion row). Removed the
  second one; the role now merges into the subtitle itself
  (`renderPageSubtitle()`, was `renderOtpRoleHeading()`) - falls back to
  plain "Three-Trick-Pony" when no role is set yet.
- `changelog.js`: `INITIAL_OLDER_COUNT` 3 -> 5.
- `index.html`: removed the full-width "Go to Overview" banner (`.big-nav-btn`,
  its own grid row `"gobtn gobtn"`) that was making the page scroll again
  at the default 70%/80% window size. Replaced with a small arrow icon
  (`.overview-nav-btn`) in the top-right icon row, right of Settings/
  Updates/What's New - permanently gold-tinted (not just on hover) since
  it's this page's primary action, not a utility icon. Reset Challenge
  (`.reset-challenge-link`) restyled from a small underlined text link to
  a proper bordered red button, matching `#factoryResetBtn`'s Danger Zone
  look in settings.html; bumped `#challengeNotStarted`/`#challengeStarted`
  min-height 94px -> 112px to match its new size. Net effect verified live:
  content bottom now ~1044px vs. the ~1114px budget (80% of a 1392px
  screen), around 70px of margin.
- `electron-main.js` `showUpdateWindow()`: `center: true` centers on the
  *screen*, not the `parent` window, even with `parent: mainWn` set.
  Computes x/y from `mainWin.getBounds()` instead, falling back to the old
  screen-centering only if the main window is unavailable. Not verifiable
  via the browser-only test harness (real Electron BrowserWindow behavior) -
  syntax-checked, logic straightforward, but only actually confirmed on
  next real update flow.

## 4.26.1 — 2026-09-30

Comprehensive bug/visual audit of the Second Role + Role Balance work
(explicit user request: "mach eine umfangreiche bug und test analyse").
Two real bugs found and fixed:

- `index.html` `updateRoleButtonStates()`/`updateChampionLockState()`: the
  Main/Second role-conflict lock was ONLY a CSS class
  (`pointer-events:none`), not the native `disabled` attribute - blocked
  mouse clicks but not a keyboard-triggered (Tab+Enter/Space) activation,
  and `updateChampionLockState()` separately set `btn.disabled = locked`
  on the same buttons, which (depending on call order) could silently
  re-enable a conflicting button. Consolidated into one function
  (`updateRoleButtonStates()`) that is the single source of truth for both
  locked-state and conflict-state `disabled`, called from both places.
  Verified via `btn.disabled` checks in a live browser session.
- `overview.html`: the new "Role Balance" card showed no icon at all
  before the first data load (blank gap), unlike the Trophies card next to
  it which always shows its 🏆 emoji regardless of load state. Now shows
  the same neutral empty-ring placeholder used for the "no games yet"
  state, both in the initial HTML and in `renderRoleBreakdownChart(null)`.

Also verified: no console errors on index/overview/trophies/role/settings
pages, no duplicate DOM ids introduced by the recent edits, all modified
JS files pass `node --check`, no leftover debug artifacts
(`console.log`/`debugger`/`TODO`) in the changed files.

## 4.26.0 — 2026-09-30

- `changelog.js` "What's New" panel rework (explicit user request):
  - Added a `date` field to every entry (backfilled for all pre-existing
    entries from real commit dates / `CHANGELOG.md` headers via
    `git log --pretty=format:"%ad|%s" --date=short`), shown small next to
    the version number (`formatChangelogDate()`).
  - New tiered reveal: all entries newer than `ttp_changelog_last_seen_version`
    (a "New since your last update" section, computed via `compareVersions()`
    - a real numeric x.y.z compare, not string compare, so 4.9.0 doesn't
    sort after 4.10.0) are always shown, plus 3 more older ("Earlier"
    section), then a "Load 5 more ↓" button that reveals 5 more per click
    until exhausted.
  - `ttp_changelog_last_seen_version` is stamped with the current
    `app.getVersion()` (new `get-app-version` IPC handler + preload
    exposure) each time the drawer is opened, AFTER computing what counts
    as "new" for that same open - so it doesn't self-clear instantly, but a
    long stretch of un-opened updates all still show up cumulatively next
    time.
  - Verified live: fresh state (no last-seen) shows 0 "new" + top 3 default;
    seeding `ttp_changelog_last_seen_version = '4.20.0'` correctly surfaced
    all 6 versions above it as "new" (including 4.20.1 > 4.20.0, confirming
    the numeric compare works) before falling through to "Earlier".

## 4.25.0 — 2026-09-30

- Champion Selection page: replaced the single pool-wide role picker with
  two - Main Role and Second Role, both required to start a challenge (kept
  optional for one message, then the user corrected it to mandatory in the
  same request). Second Role can never equal Main Role - each picker greys
  out the button matching the other's current selection
  (`updateRoleButtonStates()`).
- Layout swap on the same page: champion search + "Select Champion Pool"
  label moved into the right column (`.selection-list`), directly above the
  3 champion cards; role pickers now live in the left column
  (`.champ-picker`, relabeled "Assign Roles"). Had to trim several
  paddings/margins (grid gap 22px->16px, champ-card padding, checklist gap)
  to keep the page scroll-free at the default 70%/80% window size after
  adding the second role row + checklist item - verified via a live
  browser test with `document.querySelector('.content').getBoundingClientRect()`
  against the actual screen work area.
- `server.js` `runSummaryBatch()`: new Main/Second/Fill role-breakdown
  classification per game (`mainRole`/`secondRole` params, compared against
  each match's `teamPosition`), returned as `roleBreakdown` in the
  `/api/summary-batch` result.
- Overview page: the OTP champion-pool row now shows a "Three-Trick-Pony
  **Mid**-Challenge" heading once above the row (bold role) instead of
  repeating the role on every card; cards show win rate + games played
  instead. New "Role Balance" donut chart card (SVG, `stroke-dasharray`
  segments) using only existing theme CSS variables (gold/green/text-faint)
  for colors - explicit user request to never introduce a separate palette.
  Links to a new `role.html` stub page (placeholder content only, real
  design TBD in a follow-up).

## 4.24.0 — 2026-09-30

- `achievements.js` RATES: `duelist` and `assassin` targets raised 50% on
  all 5 difficulty tiers (explicit user request). RULES_VERSION bumped to 3.

## 4.23.0 — 2026-09-30

- `trophies.html`: provisional (Ø-average) trophies now always render their
  live current/target numbers in the progress label instead of a
  placeholder sentence. Added a small hourglass badge (`position:absolute`,
  zero layout footprint - verified via live browser test with worst-case
  synthetic values) with a native `title` tooltip carrying the short
  explanation that used to live in the label text.

## 4.22.0 — 2026-09-30

- Root cause of a multi-day user report ("15-minute background refresh
  never updates the page"): the background job in `electron-main.js`
  correctly refreshes the server-side cache/rank-history every 15 minutes
  regardless of window state (confirmed via cache file mtimes exactly on
  `:00/:15/:30/:45`), but neither `overview.html` nor `trophies.html` ever
  re-rendered themselves afterward - they only loaded once on page open.
  Added a page-local `scheduleNextPageAutoRefresh()` to both, aligned to
  the same quarter-hour clock with a small buffer, that re-triggers
  `performLoad()`/`loadAchievementProgress()` while the page is open.

## 4.21.0 — 2026-09-30

- `runAchievementsBatch()` in `server.js`: removed the champion-pool/role
  match filter entirely - all 21 trophies now count every ranked solo game
  since challenge start, account-wide, matching the "overall" numbers
  already shown on the Overview page (explicit user request after noticing
  Win Streak stuck at 4/3 despite a real 6-game streak elsewhere).

## 4.20.1 — 2026-09-30

- `trophies.html`: `.trophy-progress-label` is now bold and slightly larger
  (0.6rem -> 0.68rem), using `--text` instead of `--text-dim`, for
  readability (explicit user request).

## 4.20.0 — 2026-09-26

- Challenges closed with `unlockedCount === 0` no longer get saved to
  Challenge History - explicit user request for the exact scenario of
  starting a challenge, immediately deciding to tweak a setting (LP goal,
  difficulty, etc.), and resetting/restarting right away. `updateEntry()`
  (`server/lib/challengeHistory.js`) now removes the entry from the array
  entirely (instead of just closing it with `until` set) when `ended:
  true` AND the final `unlockedCount` is 0. Scoped to only the `ended`
  path - an ongoing challenge legitimately starts at 0/21 and must not be
  deleted just for that.
- Verified via curl: an entry closed with 0 trophies is dropped from the
  list; one closed with ≥1 trophy is kept.
- **Only applies going forward** - doesn't retroactively purge existing
  0-trophy entries already in a user's history file. Found 6 real
  examples of exactly this in the user's own installed-app data while
  verifying the fix (rapid start/reset cycles from earlier the same
  session) - offered to clean them up directly but the auto-mode
  permission classifier blocked editing the real installed app's live
  data file as "irreversible local destruction," which is the right call
  for a change like that outside of an explicit go-ahead. User can delete
  old junk entries manually via the existing "×" button on each history
  card; a retroactive cleanup could be added later if asked (e.g. a
  one-time filter pass in `listEntries()` or a migration on read).


## 4.19.0 — 2026-09-26

- Fixed a regression from v4.17.0: the goal-reached ✓/✗ icon lived INSIDE
  the LP-range line's HTML, so hiding the range line (when `startRankTier`
  is unknown) also silently hid the icon - even though reached/missed
  status is independently derivable from the `goal-reached` trophy
  regardless of whether the range is known. `formatChallengeExtra()` now
  decouples them: shows the icon + a short fallback text ("Goal reached"/
  "Goal not reached") when the range isn't available, instead of hiding
  everything. User caught this immediately after the v4.17.0 "don't show
  a half-empty range" fix shipped.
- Challenge History list now caps at showing 5 entries (`max-height: 520px`
  on `.history-list`, empirically measured: 5 × ~96px card + 4 × 10px gap)
  and scrolls internally beyond that, regardless of window height (previously
  it just filled however much vertical space the panel had). Added a
  subtle gold down-arrow hint (`.history-scroll-hint`, absolutely
  positioned, opacity-toggled) that appears only when there's unscrolled
  content below, and disappears once scrolled to the bottom (`scroll`
  listener on `#historyList` recomputes on every scroll).
- **Layout gotcha hit while building the above:** the arrow initially
  rendered in the wrong place (invisible, off in blank space below the
  visible cards) because the wrapping `.history-list-wrap` (needed as the
  `position:relative` anchor for the absolutely-positioned arrow) had
  `flex: 1 1 auto`, letting it stretch to fill more of `.history-panel`'s
  available height than `.history-list`'s own (capped) content actually
  used - so the arrow's `bottom: 0` (relative to the taller wrap) landed
  below the list's real visible edge. Fix: removed `flex: 1 1 auto` from
  the wrap so it hugs `.history-list`'s actual rendered height instead.
- **Testing gotcha:** a CDP test that toggles an opacity-transitioned class
  and reads `getComputedStyle(...).opacity` in the exact same synchronous
  tick can report the PRE-transition value (0), even though the class was
  correctly applied - the transition needs at least one animation frame to
  start interpolating. Don't trust an immediate post-toggle opacity read;
  either check `classList.contains(...)` instead (which is real/immediate),
  or add a short delay before checking computed opacity or screenshotting.


## 4.18.0 — 2026-09-26

Backfill for the `startRankTier`/`startRankDivision`/`startRankLp` fields
added in v4.16.0 - user's real, currently-running challenge (started
earlier the same day, before v4.16.0 shipped) had these fields present in
the schema but empty, so the LP-range line correctly stayed hidden
(v4.17.0 fix) but never got a chance to actually show real data. Verified
directly against the real installed app's data file
(`resources/app/server/data/challenge-history/<puuid>.json` - confirmed
`server/data/` genuinely persists across auto-updates in practice, an
earlier data-loss theory floated while investigating this turned out
wrong).

- `server/lib/challengeHistory.js` `updateEntry()`: now also accepts
  `startRankTier`/`startRankDivision`/`startRankLp` and backfills them onto
  an EXISTING entry - but only if that entry's `startRankTier` is currently
  empty. Never overwrites a real, already-known start rank with a later
  (and by definition less accurate) one.
- `server/server.js` `/api/challenge-history/update`: destructures and
  passes the 3 fields through.
- `public/trophies.html` `loadAchievementProgress()`: now also fetches
  `/api/current-rank` (one extra lightweight League-V4 call) right before
  its existing sync call, and includes the result as the backfill fields.
  Wrapped defensively - a failure here (unranked, API hiccup) just means
  the range stays hidden for this sync, doesn't block the sync itself.
- Net effect: any pre-4.16.0 challenge picks up an approximate start rank
  (whatever rank you're at on your NEXT trophies.html visit/sync) the
  first time this ships, then keeps it forever after. For a challenge that
  just started the same day, this is a very close approximation of the
  real start rank; the drift only matters for older, longer-running
  challenges, which is an acceptable trade-off vs. showing nothing.
- Verified via curl against the real server: seeded an entry with blank
  start rank, synced once (backfilled correctly), synced again with a
  different rank (confirmed NOT overwritten - the guard holds).


## 4.17.0 — 2026-09-26

- **Actually** fixed "Current Challenge" not showing on the first
  trophies.html visit after an app start/update (the v4.15.0 retry fix
  helped but didn't fully solve it). Real root cause: a genuine race, not
  just transient network slowness - `initChallengeHistory()` (fast: 2
  small API calls) can finish and find NO "ongoing" entry simply because
  `loadAchievementProgress()`'s own sync-to-history call (which creates/
  updates that exact entry) is a slower, real match-scan running
  concurrently and hasn't completed yet. No amount of short retrying
  reliably outraces a scan that can take many seconds. Fixed properly by
  making it event-driven: the sync call's `fetch(...).then(() => { ... })`
  now calls `initChallengeHistory()` again once it actually completes,
  guaranteeing a fresh look right after the entry is known to exist/be
  current - regardless of how long the scan took. Kept the v4.15.0 retry
  loop too (still useful for the case where no challenge is running at all,
  or genuine transient errors). Verified via a CDP test simulating exactly
  this race (first list-fetch returns empty, second - after the "sync"
  resolves - returns the entry): confirmed the card is absent after the
  first pass and present after the sync-triggered refresh.
- Challenge History range line ("Start → Goal") no longer shows a
  half-empty `Goal: X` when the start rank isn't known (older/self-healed
  entries) - per explicit user feedback ("goal bringt nichts wenn start
  nicht da auch steht, sonst kennt man die range ja garnicht"), the whole
  line is now omitted unless BOTH ends are known.


## 4.16.0 — 2026-09-26

Challenge History cards (current + past, trophies.html) now show challenge
difficulty, LP range, and a goal-reached ✓/✗ - explicit user request,
answered with a design proposal first ("wie können wir das machen ohne
dass es überladen aussieht") that the user approved before implementing.

- `server/lib/challengeHistory.js` `makeEntry()`: 3 new fields,
  `startRankTier`/`startRankDivision`/`startRankLp` - the rank at the
  moment the challenge was started. Only set at creation (never touched by
  `updateEntry()`), defaults to blank for self-healed entries (pre-existing
  challenges the history feature never saw start, where the historical
  rank can't be reconstructed).
- `server/server.js` `/api/challenge-history/start`: destructures and
  passes the 3 new fields through to `startHistoryEntry()`.
- `public/index.html` Start Challenge handler: `/api/challenge/start`'s
  response already resolves+returns the current rank (`data.current`,
  used there for match-cache seeding) - now also forwarded to
  `/api/challenge-history/start` as the new `startRank*` fields. No new
  API call needed.
- `public/trophies.html`: new `formatTierDivisionH()` (tier+division/LP
  formatting, handles apex tiers showing LP instead of a division) and
  `formatChallengeExtra()` (builds the difficulty label + the "✓/✗ Start →
  Goal" range line, deriving reached/missed from the `goal-reached` trophy
  in the entry's stored `trophies` snapshot). Difficulty folded into the
  existing `.history-meta` line (no new row); range+goal-status is one new
  `.history-range` line per card - kept to exactly one extra line to avoid
  clutter, per the user's explicit ask.
- Ongoing (current) challenge only ever shows ✓ (already reached), never
  ✗ - a still-running challenge hasn't "failed" yet, showing a red X would
  be a premature judgment.
- Graceful degradation: entries without a `trophies` snapshot show the
  range with no icon; entries without a `startRankTier` (pre-4.16.0
  entries, or self-healed ones) show `Goal: <tier>` instead of a
  `Start → Goal` arrow; entries with neither range data show nothing extra.
- Verified via a CDP test seeding 4 fake entries (ongoing+reached,
  past+platinum+reached, past+missed at Master/apex-tier LP formatting,
  past+no-snapshot) and dumping the actual rendered HTML - all 4 variants
  render correctly, confirmed against a screenshot. Also verified the real
  `/api/challenge-history/start` → `/api/challenge-history/list`
  round-trip via curl.


## 4.15.0 — 2026-09-26

- Fixed "Current Challenge" on trophies.html sometimes staying empty the
  first time the page loaded right after app start/an update (only a
  second visit - leave and come back - would show it). `initChallengeHistory()`
  had no retry, so a transient failure (server/network not quite warm yet,
  or the Riot API briefly busy from overview.html's own concurrent batch
  load) gave up permanently instead of just trying again. Added a 2-retry
  loop (500ms, then 1200ms) around the account-resolve + history-list
  fetch. Verified via a CDP test stubbing `fetch` to fail once then
  succeed - confirmed the retry fires exactly once and the card renders.
- Fixed the main window's size/position resetting after an update-triggered
  restart. `ipcMain.on('update-restart-now', ...)` called
  `autoUpdater.quitAndInstall()` without first setting `app.isQuitting =
  true` - since the window's `close` handler intercepts/hides instead of
  closing unless that flag is set (the "X hides to tray" behavior), the
  window never got a clean `close` event before the process died for the
  update, so `electron-window-state`'s final save-on-close likely never
  ran. Now sets `app.isQuitting = true` first, matching the other two
  real-quit call sites (tray Quit item, `app-quit` IPC).


## 4.14.0 — 2026-09-26

Full audit of remaining `display:none`/`hidden`-toggle layout-shift spots
across index.html/overview.html/trophies.html, per explicit user request
to go through "jede Kleinigkeit" (every little thing). Found and fixed:

- `trophies.html` `.rules-status` ("This list reflects the current trophy
  rules" / outdated-rules warning) - was `display:none/block`, now always
  in layout with `min-height: 2.8em` + opacity toggle. This was the one
  the user explicitly reported this round.
- `trophies.html` `.achievements-status` (progress text below the trophy
  grid - cycles through empty → "Loading trophy progress…" → polling
  updates → final "Based on X games…" summary) had NO reservation at all
  before this - added `min-height: 2.8em`.

Audited and deliberately left alone (documented so it isn't
re-"discovered" and re-investigated later):
- `#champSuggestions`/`#enemySuggestions` dropdowns - `position:absolute`
  overlays, don't push sibling layout regardless of shown/hidden.
- `lpGoalDivisionSelect` show/hide (index.html) - changes flex-row width
  only, not height (same-height siblings).
- `#detailSection` (overview.html champion detail) / `#enemyResultSection`
  (opponent analysis result) / `#emptyHint` - "select something to reveal
  its view" pattern, a direct result of an explicit click, not a passive
  load shift. Reserving space for an unselected detail panel would show a
  large empty box by default, which is worse UX than the current reveal.
- `#accountOverviewNoteIcon` (overview.html) - 16px icon in a flex row,
  toggles row width not height.
- `#currentContext` (overview.html) - always set synchronously from
  localStorage at the start of `performLoad()`/`init()`, before any
  `await` - never changes as a side effect of data finishing loading.
- `loadBtn`/`startChallengeBtn`/`summonerSaveBtn` text changing to
  "Loading…"/"Starting…"/"…" - standard button-clicked feedback, width
  change only, and it's the direct/expected result of the exact button
  the user just clicked.
- `.key-error` (settings.html) and the update-window.html download→ready
  transition - real but low-frequency/secondary-window cases, deprioritized
  given the settings window's already-precise scroll-free height tuning
  (v4.10.0) would need re-tuning to add a reservation there; revisit if
  reported.


## 4.13.0 — 2026-09-26

- Fixed the Overview page's "Searching matches …" progress bar (and the
  `#statusMsg` line above it) causing everything below to jump up/down as
  a match search started/finished. `#progressBarWrap` used the `hidden`
  attribute (display:none/flex toggle); now always in layout with a
  reserved `min-height: 20px`, toggled via a `.visible` opacity class
  instead (`showProgressBar()` updated to `classList.toggle` instead of
  setting `.hidden`). `.status-msg` gained `min-height: 2.8em` (reserves
  2 lines - the longest status text, "Start a challenge on the Champion
  Selection page first...", needs both) since it's populated with the
  same search-status text concurrently and was shifting things too.


Private/internal log — **not shown in the app**. The in-app "What's New" drawer
(`public/changelog.js`) is kept short and generic on purpose (explicit user
request: bugfixes there show only as a plain "Bugfixes" label, no
descriptions — the user doesn't care what exactly changed if it doesn't
change a function for them). This file is the detailed reference for
Fabian/Claude to look up exactly what changed and when, going forward from
v4.12.0.

## 4.12.0 — 2026-09-26

- Fixed the champion-search suggestion dropdown (`#champSuggestions`)
  rendering *behind* `#startChallengeBox` instead of in front of it once
  the search input sat lower in a now-more-compact Champion Pool box.
  Root cause: `backdrop-filter` on every `.setup-box`/`.champ-picker`
  panel creates its own CSS stacking context, so the dropdown's
  `z-index: 20` only ever competed within `.champ-picker`'s own context —
  it could never out-rank a later DOM sibling's independent stacking
  context. Fix: `.champ-picker { position: relative; z-index: 5; }` lifts
  the whole box (dropdown included) above later siblings.
- Reduced `.suggestion-list` `max-height` 240px → 190px so the dropdown
  reaches less far down before scrolling internally.
- Page 1 (index.html) was scrollable again after the v4.11.0 layout-shift
  reservations made the Champion Pool row (`.champ-picker`/`.selection-list`)
  taller than before. Trimmed that row specifically (padding 20→14px,
  locked-note reservation 2 lines→1 line equivalent + tighter margins,
  role-icon-btn padding, search input padding/margin, `.champ-picker
  label` size/margin) rather than touching the Summoner/Checklist row
  above it, per explicit user instruction ("mach die 2. Reihe kürzer").
- Dropped the `#selectionError` height reservation added in v4.11.0 (kept
  `#challengeStartError`'s) — champions-locked/max-3-picked errors are rare
  enough that a small one-time shift there is an acceptable trade for a
  shorter box in the common case; `#challengeStartError`'s cases
  ("no champion/summoner/level/LP goal set") were explicitly named by the
  user as ones that must never shift, so that one stays reserved.
- Public changelog.js: bugfix entries no longer render as a description
  list, just a plain "Bugfixes" label (see note in that file's own header
  comment). This file (CHANGELOG.md) is the replacement detail source.

## 4.11.0 — 2026-09-26

- Reorganized the Challenge History panel on trophies.html: the ongoing
  challenge is now a fixed, non-clickable `#currentChallengeBlock` pinned
  above the history list (own heading, divider), instead of being the
  first (clickable) item inside the scrollable list itself. Only past
  entries live in `#historyList` now.
- Fixed `.history-list` not actually scrolling — was missing
  `flex: 1 1 auto; min-height: 0`, so the whole `.history-panel` grew past
  its own `max-height` instead of just the list scrolling internally.
- Added `activeHistoricalEntryId` state: re-clicking the already-active
  history entry is now a no-op (no re-render, no swap-flash replay).
  Drives a new `.history-entry.active` highlight and a `.muted` state on
  the current-challenge card while reviewing.
- `.history-view-banner` no longer hard-toggles `display:none/flex` —
  animates via `max-height`/`opacity`/`padding`/`margin-bottom`/
  `border-width` so entering/leaving the historical view doesn't snap the
  page.
- Fixed trophy card progress bars sitting at different heights depending
  on description line count — `.trophy-name`/`.trophy-desc` now reserve
  `min-height` for 2/3 lines (worst case across all 21 trophies).
- Fixed `overview.html`'s `.site-header` never being `text-align: center`
  (unlike index.html/trophies.html), causing the header to overlap the
  fixed back button at narrow widths.
- Broad layout-shift audit/fix across index.html and overview.html — see
  the `layout-shift-reservation-pattern` memory for the full technique and
  list of elements touched (champ-picker/selection-list flush via shared
  border styling, Start Challenge box states equalized, LP goal
  hint/rank row/locked note/error messages reserve space via opacity
  toggle instead of display:none, summoner overview card's LP graph +
  stats row + extra-stats/form-guide in the champion detail panel all
  reserve their populated-state height).
- Replaced the placeholder example summoner name (was the real dev
  account, Luckshot#796) with ShacoHater#EUW in 3 spots (index.html
  placeholder + 2 error messages).
