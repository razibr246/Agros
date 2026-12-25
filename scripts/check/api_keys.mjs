// Does every key in .env.local really work? One tiny call to each service, side by side; prints the service, a number for each Gemini key
// and the result, never a key.   npm run check:keys   (uses one flash-lite request a Gemini key; `-- --best` also asks the best model, 20 a day a project)
import { geminiKeys } from '../../api/_keypool.js';
import { openHost } from '../../api/_openHost.js';
import { sqlClient } from '../../api/_platform.js';

const e = process.env, best = process.argv.includes('--best');
const ask = async (url, o = {}) => { try { const r = await fetch(url, { ...o, signal: AbortSignal.timeout(20_000) }); return { status: r.status, body: await r.text() }; } catch (x) { return { status: 0, body: x.name }; } };
const say = (x) => (x.status === 200 ? 'works' : /PerDay/.test(x.body) ? 'key is good, today’s share is used up (back at midnight Pacific, 14:00 in Dhaka in winter)' : x.status === 429 ? 'key is good, this minute is full'
  : [401, 403].includes(x.status) || /API_KEY_INVALID/.test(x.body) ? 'REFUSED: wrong or closed key' : x.status >= 500 || !x.status ? `service not answering (${x.status || x.body})` : `failed (${x.status})`);
const json = (body, headers = {}) => ({ method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

const keys = geminiKeys().map((k) => k.key ?? k), models = ['gemini-3.5-flash-lite', ...(best ? ['gemini-4-hydrogen'] : [])];
const gemini = await Promise.all(keys.map((k) => Promise.all(models.map((m) => ask(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, json({ contents: [{ parts: [{ text: 'Say ok' }] }], generationConfig: { maxOutputTokens: 20 } }, { 'x-goog-api-key': k }))))));
models.forEach((m, i) => { const by = {}; gemini.forEach((r, n) => (by[say(r[i])] ??= []).push(n + 1)); console.log(`Gemini ${m}, ${keys.length} keys:`); for (const [k, l] of Object.entries(by)) console.log(`   ${l.length} ${k}${k === 'works' ? '' : ` (no. ${l.join(', ')})`}`); });

const open = openHost(e);
const rows = await Promise.all([
  ['NASA', e.NASA_API_KEY, () => ask(`https://api.nasa.gov/planetary/apod?api_key=${e.NASA_API_KEY}`)],
  ['Open models (Qwen, GLM, GPT-OSS, Gemma)', open, () => ask(open.url, json({ model: Object.values(open.models)[1], messages: [{ role: 'user', content: 'Say ok' }], max_tokens: 10 }, { authorization: `Bearer ${open.token}` }))],
  ['Claude', e.ANTHROPIC_API_KEY, () => ask('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': e.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' } })],
  ['Hugging Face', e.HF_TOKEN, () => ask('https://huggingface.co/api/whoami-v2', { headers: { authorization: `Bearer ${e.HF_TOKEN}` } })],
  ['Groq', e.GROQ_API_KEY, () => ask('https://api.groq.com/openai/v1/models', { headers: { authorization: `Bearer ${e.GROQ_API_KEY}` } })],
  ['Telegram bot', e.TELEGRAM_BOT_TOKEN, () => ask(`https://api.telegram.org/bot${e.TELEGRAM_BOT_TOKEN}/getMe`)],
  ['n8n', e.N8N_WEBHOOK_URL, () => ask(new URL('/healthz', e.N8N_WEBHOOK_URL).href)],
  ['Email (Resend)', e.RESEND_API_KEY, () => ask('https://api.resend.com/domains', { headers: { authorization: `Bearer ${e.RESEND_API_KEY}` } })],
  ['Database', e.DATABASE_URL, async () => { try { await sqlClient(e.DATABASE_URL)('SELECT 1', []); return { status: 200, body: '' }; } catch { return { status: 0, body: 'no answer' }; } }],
].map(async ([name, set, run]) => [name, set ? say(await run()) : 'no key here']));
for (const [name, r] of rows) console.log(`${name}: ${r}`);
process.exitCode = [...gemini.flat().map(say), ...rows.map((r) => r[1])].some((r) => r.startsWith('REFUSED')) ? 1 : 0;
