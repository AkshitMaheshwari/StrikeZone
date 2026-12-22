# StrikeZone

A browser FPS for private groups. One player hosts a room, friends join with a code and optional password, and the host starts after guests ready up. Practice is available without a name. It runs entirely in the browser after assets load.

## Run locally

Use Node 24 LTS and npm. From the project root run

```sh
npm ci
npm run dev
```

Open [localhost:5174](http://127.0.0.1:5174). This command serves Vite, the room API and WebSockets together. Running Vite alone only supports practice. Restart after changing server code. To play on a trusted LAN, set `HOST=0.0.0.0` in the server environment and open the computer's LAN address from each browser. Use HTTPS for public hosting. In PowerShell set variables with `$env:HOST='0.0.0.0'`.

For a local production build use `npm run build` followed by `npm start`. Keep dev dependencies installed for tsx. The default Node adapter listens on loopback at port 5174. Override that with `PORT`. Do not expose the Vite development server to the public internet.

## Play

- Enter a display name and select Create room. Pick the map, mode, size, score cap, timer, respawn delay and optional password. Share the six-character code privately. Guests use Join room and select Ready. The host can edit the rules, which resets readiness. A team room admits at most twice its team size, subject to the player limit.
- Team Deathmatch awards team kills. Friendly kills subtract a point if enabled. Free for All ranks by kills. In Conquest, stand within a ring for four seconds to claim it. Changing enemy ownership requires neutralizing first. Opponents together freeze progress and income. Each uncontested owned ring awards one point every two seconds. A tied top score at time expiry is a draw.
- Enter arena locks the mouse. Use WASD, Shift, Space and C or Ctrl to move, sprint, jump and crouch. Crouch is a toggle: press once to crouch and again to stand. Left click fires, right click aims, R reloads and 1–4 select the rifle, pistol, SMG and sniper from your loadout. Hold Tab for scores. Press Esc to unlock and open settings. Online simulation continues during this menu. Pistols and snipers require separate clicks.
- A new spawn has two seconds of protection, canceled by firing. Head hits deal double damage. Capture awards 150 personal points and a kill awards 100. Practice dummies respawn in place.
- Pick one of three guns per slot before practice or in the lobby. Stats live in `src/shared/core.ts` and models in `src/client/guns.ts`. Damage falls off past 40% of a gun's range.
- Practice offers a target range or an offline team deathmatch. Choose 1–8 enemy bots and you get one fewer as teammates. Bots (`src/shared/bots.ts`) roll a new temperament, loadout and route on every life. They climb stairs, open doors and plan routes across floors (`src/shared/nav.ts`).
- Health kits restore 50 HP and return after 20 seconds. Ammo crates refill reserves and return after 15. Glowing pads launch you to roof height.
- Press E near a door to open or close it. Doors shut again after 12 seconds. Bullets break windows, and red barrels explode when shot, which also hurts whoever shot them. Glass returns after 45 seconds and barrels after 40.
- Maps are Iron Yard (freight yard), Dust Harbor (desert town), Outpost Zero (army base with trenches and bunkers) and Hollow House (a two-floor home). Layouts live in `src/shared/maps.ts` and their looks in `src/client/scenery.ts`.
- Preferences are stored per browser. The desktop layout is primary. Experimental touch input uses left-side dragging to move, right-side dragging to look and on-screen action buttons. Physical phone testing is pending.

## Verification

| Command | Purpose |
| --- | --- |
| `npm test` | Vitest for physics, weapons, scoring, validation, rooms and packet handling |
| `npm run build` | TypeScript check and Vite production bundle |
| `npm run browser` | Playwright with installed Chrome against a running Node server |
| `npm run loadtest` | Starts a loopback-only static server on port 5188 with the 12-player test override and runs a short simulated load test |
| `npm run stress` | Targets an already running server. Set COUNTS to 2,4,8 for normal rooms and BASE to its HTTP origin |
| `npm run check` | Wrangler dry run after building |
| `npm run preview` | Local Workers and Durable Objects emulator after building |

Set BASE to the Wrangler origin to run browser tests against the Worker. Each test creates temporary game rooms. See [tests and limitations](TESTS.md) for the measured results and manual checks. Run `npm run format` to format TypeScript and CSS.

## Free deployment

1. Review the [Workers plan](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects limits and pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) before each deployment. Use an account on Workers Free. No billing upgrade, paid bindings, keep-alives, external database or paid assets are required.
2. Run `npx wrangler login` in a terminal and complete the account sign-in in your browser. Confirm the account with `npx wrangler whoami`. Do not commit credentials. Confirm a workers.dev subdomain is available.
3. Run `npm run build` and `npm run check`. The configuration publishes only dist and the bundled Worker. The v1 migration provisions the SQLite-backed GameRoom namespace. Keep deployed migration tags when adding future classes.
4. Run `npm run deploy`, which raises the patch version shown in the menu, builds and publishes. Commit `package.json` and `package-lock.json` afterwards. For a bigger release run `npm version minor --no-git-tag-version` first. Then open the resulting HTTPS workers.dev URL. Test a password-protected room from two networks, watch the in-game ping and check the dashboard's usage. An unauthenticated [temporary preview](https://developers.cloudflare.com/workers/platform/claim-deployments/) expires unless claimed. Keep its claim link private.
5. This is a local Git repository. Connect a private GitHub remote under your account to publish source changes. The build needs no GitHub tokens or Actions.

Cloudflare lists 100,000 Worker requests per day, 10 ms of CPU time per Free Worker invocation and free static asset requests. The separate Durable Objects allowance lists 100,000 requests and 13,000 GB-s per day. Incoming WebSocket messages are counted at 20 to 1 for compute request billing. Outgoing messages are excluded. At 15 input batches per second plus a pong every two seconds, eight continuously connected players use roughly 22,320 Durable Object request equivalents per hour before joins, lobby messages, alarms or retries. At 128 MB per active room, one hour is about 450 GB-s. These are estimates across a shared account budget. Storage also has quotas. Free operations can fail at the limits, which reset at 00:00 UTC. Monitor actual usage and stop before exhausting quotas. The game does not change your plan.

### Other hosts

The Node server keeps rooms in memory. Use a single instance and HTTPS with WebSocket upgrades. The included render.yaml selects a [Render Free web service](https://render.com/docs/free), which can spin down after 15 idle minutes and has monthly limits. For a local host or an existing eligible [Oracle Always Free VM](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm), run the same npm build and start commands under an unprivileged user, bind to loopback and reverse proxy HTTPS and WebSocket upgrades to port 5174. Example Caddyfile and service unit are in deploy/. Supply your hostname and installed Node paths. Verify free capacity, networking, storage and egress eligibility before provisioning anything. Neither alternative was provisioned.

## Architecture

- src/shared/maps.ts generates collision boxes, objectives and spawn positions on demand. src/shared/core.ts contains fixed-step movement, ray intersections and weapon rules. src/shared/match.ts owns combat, history, spawn protection and mode scoring.
- src/server/room.ts manages admission, authorization, input queues, host migration, simulation and broadcasts. The server validates one input per player per step. Position, damage, ammunition and score fields cannot be submitted as authoritative state. Projection against past targets is bounded to six ticks. Messages and queues are capped. Basic in-memory abuse counters do not provide distributed attack protection.
- src/server/worker.ts maps each code to a distinct Durable Object. A first-join reservation prevents host races. Lobby transitions persist state and socket attachments support [hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/). A match runs a 30 Hz fixed step with a bounded accumulator and emits 15 Hz updates. Match frames are transient. Active matches can be interrupted by runtime restarts or deployments. Empty rooms are cleaned up and idle Worker lobbies expire after an hour. The local adapter uses the same simulation.
- src/shared/protocol.ts batches packed inputs, sends rounded deltas and periodic complete snapshots. src/client/online.ts reconciles local motion using input acknowledgments and interpolates remote players with at most one snapshot interval of extrapolation. A dropped match connection can reclaim its seat with a per-connection token for 12 seconds while another player remains connected. Closing the final connection ends a room.
- src/client/world.ts uses instanced boxes, a glTF badge, procedural characters, AnimationMixer, pooled particles and quality-dependent shadows. The lazy game module owns pointer lock, Web Audio, the render loop and throttled HUD state. The menu uses perspective parallax and drifting embers over [original artwork](ARTWORK.md). See [third-party notices](THIRD_PARTY_LICENSES.md).

## Troubleshooting

If the canvas fails, enable WebGL 2 and hardware acceleration. For frame drops try Low graphics, 75% resolution or a lower FPS limit. To regain mouse control press Esc, then click Resume. Browser settings can block pointer lock, clipboard or fullscreen. Room not found can mean the host left, the room expired or an incorrect code was used. A disconnected game can also indicate a server restart, exhausted quota or a proxy blocking WebSockets. For local port conflicts, change PORT and point BASE at the matching origin. Rebuild before running Wrangler preview if the interface looks stale.
