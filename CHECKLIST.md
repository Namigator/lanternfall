# Lanternfall checklist
Rule tests: `node --test tests/sim.test.mjs` · network tests: `node --test tests/rollback.test.mjs` · dev server: `lanternfall` in `.claude/launch.json` (port 5190) · build: `pnpm run build`

- [x] Rules: hits, guard, parry, dodge, combos, rounds, timer · [RAN] sim tests · 2026-12-23
- [x] Balance: every fighter wins 39 to 56% in 240 hardest-level bot matches · [RAN] sim tests · 2026-12-23
- [x] Tamsin's Flame and Corvin's Tick and Dead Beat · [RAN] sim tests · 2026-12-23
- [x] All 5 fighters show on screen, every move plays with its VFX Studio effect · [SAW] move sheets · 2026-12-23
- [x] Bot match with real key presses · [SAW] · 2026-12-23
- [x] Title, fighter select, result screens · [SAW] · 2026-12-23
- [x] About 60 fps at 1440x810 (95% of frames under 19 ms) on this PC · [RAN] · 2026-12-23
- [x] Online room by code: connect, fight in step for 3,792 ticks, match end, rematch, other player leaving, wrong code · [RAN] two copies of dist/index.html on this PC through the live PeerJS server · 2026-12-23
- [x] Shipped file dist/index.html opens from disk and plays · [RAN] + [SAW] · 2026-12-23
- [x] Free movement: run anywhere, mouse camera, Tab turns to the opponent, edge arrow when they are out of view · [SAW] real mouse and key events · 2026-12-23
- [x] Stun shrinks over a combo and Space breaks out of it · [SAW] + [RAN] sim tests · 2026-12-23
- [x] Perfect parry stuns the attacker (1.25 s, 0.75 s for ranged) and cannot be dodged out of · [SAW] + [RAN] sim tests · 2026-12-23
- [x] Mouse speed slider in the pause menu · [SAW] · 2026-12-23
- [x] One knockout wins the match, and any damage can knock out (hit, blocked hit, counter, burn) · [SAW] counter + [RAN] sim tests, 100 bot matches · 2026-12-23
- [x] Room survives a dropped server link with the same code, joining retries by itself, and each failure says why (wrong code, other version, networks can't connect) · [RAN] live room server, one PC · 2026-12-23
- [x] Old game files are recognised when joining, and the title shows a version number · [RAN] · 2026-12-23
- [x] A room still works after its creator's tab was hidden for 75 s · [RAN] · 2026-12-23
- [x] Match through the relay when neither side can connect directly · [RAN] 3 relay-only matches on one PC, both sides in step, 130 to 166 ms ping · 2026-12-23
- [ ] Room with a player whose network blocks direct links, using the relay copy · untested
- [ ] Mouse capture (pointer hidden, endless turning) in a normal browser window · untested
- [ ] Sound (synthesized) · untested: nobody has listened to it
- [ ] Gamepad · untested
- [x] Room match between two different computers and networks (another country) · user tested · 2026-12-23 · re-test: connection code rewritten since
- [x] Touch controls: left stick runs, right side looks, buttons for every move, eye turns to the opponent · [SAW] + [RAN] real multi-touch events on emulated phones · 2026-12-23
- [x] Every screen fits phones upright and sideways (390x844, 844x390, 640x360) and a tablet (1024x768), no overlapping buttons · [SAW] emulated · 2026-12-23
- [x] Phone against PC in an online room, also when the PC still has version 5 · [RAN] in step for 540 ticks on one PC · 2026-12-23
- [ ] A real phone: speed, full screen, sound, safe areas around the notch · untested (emulated with the processor slowed 4x: about 34 fps)
