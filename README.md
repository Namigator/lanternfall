# Lanternfall

A 3D 1v1 arena duel in the browser, for PC and phones. Fifteen fighters, a computer opponent, and online rooms joined with a five-letter code.

```
pnpm install
pnpm run dev      # http://127.0.0.1:5190
pnpm test
pnpm run build    # one self-contained file: dist/index.html
```

Pushing to `main` tests, builds and publishes the site (`.github/workflows/deploy.yml`).

- `src/data`: every tunable number. `src/sim`: the rules, with no drawing. `src/net`: rooms and rollback. `src/view`, `src/fx`: drawing. `src/ui`, `src/game`: menus and input.
- `fx/`: effects baked from VFX Studio. `tools/bake-fx.ts` remakes them and `tools/sync-vfx.mjs` updates `vendor/vfx`; both need a VFX Studio checkout two folders up.
- `relay.json` (git-ignored) holds a TURN relay login, used by `pnpm run build --mode relay`. Never commit it. The website gets it from the repo secret `RELAY_JSON`; to change it, update that secret and rerun the deploy. For a page built without it, `node tools/relay-link.mjs` makes a private page that saves the login in one browser.
