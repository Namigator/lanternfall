// Makes mine/Turn-on-relay.html: opening it once saves the relay login from relay.json in that browser, for the website.
// Usage: node tools/relay-link.mjs [site address]. mine/ is git-ignored; whoever gets this file gets the login.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url), site = process.argv[2] ?? 'https://demo.xpo.dev/avi/lanternfall/', { server, username, password } = JSON.parse(readFileSync(new URL('relay.json', root), 'utf8'));
const link = `${site}#relay=${encodeURIComponent(Buffer.from(JSON.stringify({ server, username, password })).toString('base64'))}`;
mkdirSync(new URL('mine/', root), { recursive: true });
writeFileSync(new URL('mine/Turn-on-relay.html', root), `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Lanternfall relay</title><script>location.replace(${JSON.stringify(link)})</script>`);
console.log('mine/Turn-on-relay.html written');
