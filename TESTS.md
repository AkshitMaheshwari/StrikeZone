# Verification record

Local Windows run, 20 December 2026, Node 24.14.1, npm 11.11.0. The production TypeScript and Vite build passed. Wrangler dry-run recognized the SQLite GameRoom binding.

## Automated tests

- 13 Vitest cases passed covering all maps' spawn clearance, speed, collision, gravity, weapon cadence, ammunition, reloads, ray hits, team and individual wins, respawn, invulnerability, friendly fire, ties, contested captures, ownership, room validation, authorization, host migration and delta restoration.
- Playwright passed two Chrome tests against the local Node adapter. One enters practice, shoots a target, moves, changes weapon and exits. The other uses separate browser contexts to create and join a room, ready up, start, move, shoot, leave and verify the other client receives the result and host role. The multiplayer test also passed against the local Wrangler emulator.
- Inspected screenshots of the menu, private lobby and Iron Yard. An approximately 2.2 second headless Chrome sample at 1366×768 reported 60 browser animation callbacks/s, 17 ms p95 interval and 28 MiB JavaScript heap. This single sample does not establish sustained rendering performance or total GPU memory.
- Fixed an arena-entry label race, excluded sockets waiting for admission from state broadcasts, and replaced a drifting timer with a fixed-step accumulator. Repeated the affected tests.

## Local simulation and traffic

Final npm run loadtest sample. Each run lasted roughly four seconds with moving, firing WebSocket clients, simulated outbound delays of 35–100 ms for alternating clients and a temporary 4-player connection interruption with seat recovery. Inputs, shots, roster size and team score agreement were checked. Traffic estimates use host application payloads, exclude TLS and WebSocket framing, and include setup. Ping is the last loopback ping range, independent of injected input jitter. The separate 3,000-step CPU benchmark times simulation and event collection without socket I/O or serialization.

| Players | Snapshots/s | Down B/s | Up B/s | Ping ms | Mean simulation ms/tick |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2 | 14.85 | 14,217 | 1,681 | 1–2 | 0.0197 |
| 4 | 14.72 | 23,064 | 1,655 | 3 | 0.0452 |
| 8 | 14.75 | 43,662 | 1,728 | 1–3 | 0.0333 |
| 12 | 14.69 | 64,282 | 1,721 | 2–4 | 0.0667 |

These short local checks do not measure Cloudflare CPU, daily account usage, long-session memory growth, packet loss, or cross-region latency. Twelve is restricted to a local stress flag. The hosted ceiling remains eight.

## Hosted verification

The temporary Cloudflare workers.dev deployment passed both Playwright Chrome tests. A second run against the HTTPS API and secure WebSockets exercised moving and firing clients on the hosted Durable Object, including reconnection in the four-player case. The clients shared one Windows machine and network. The local benchmark in the stress script does not measure Worker CPU.

| Hosted players | Snapshots/s | Host down B/s | Host up B/s | Last ping range ms |
| --- | ---: | ---: | ---: | ---: |
| 2 | 14.33 | 13,637 | 1,682 | 126–140 |
| 4 | 14.62 | 23,158 | 1,687 | 81–85 |
| 8 | 14.40 | 41,885 | 1,718 | 79–85 |

## Manual release checks

1. Visit the game in current Chrome, Edge and Firefox on separate physical devices. Try both integrated and discrete graphics. Check menu sizing, remapping, mute, fullscreen, resolution and persistence on reload.
2. On each map test stairs, sliding, crouching, roof clearance and boundaries. Shoot from behind cover, verify shield behavior and ensure all four weapon sights and reloads respond.
3. On separate networks test incorrect codes and passwords, a full room, two isolated rooms, an unauthorized guest start, team edits and host exit. Hold Tab to compare scores and ping.
4. Complete each mode by score and time. Verify death freezes control, respawn and end screens. Stand on opposite sides of the same zone, observe contested progress, then neutralize and recapture.
5. Interrupt one player's network briefly. Repeat with a longer interruption and verify seat removal. Check a long session for memory and frame changes, review usage in Cloudflare's dashboard and verify lobby expiry.
6. On touch hardware test simultaneous dragging, looking and firing, then pause and resume. Verify performance before recommending mobile play.

## Remaining limits

Local tests used Chrome on one Windows machine. Other browsers, physical mobile input, macOS, Linux, long-duration matches and distinct real networks remain unverified. The UI uses generated 2D art with perspective motion on the menu. The playable arenas use live WebGL. Practice needs the initial site and game bundle loaded. There is no installable offline cache. The fallback room limiter is process-local and the Worker limiter is isolate-local. Passwords are private-room gates, not a user authentication service. Expired or restarted rooms have no persistent match recovery. No universal frame rate, latency, anti-cheat or ongoing free service is guaranteed.
