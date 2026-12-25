# Agros Bot on Telegram

[@agros_krishi_bot](https://t.me/agros_krishi_bot) sends a farmer a daily report on their own field, warns them when a
new risk appears, and answers questions. Reports and warnings are fixed words, not AI. A question is answered by the
Chakra agent, marked as AI. No message contains a dose, a spray or a diagnosis.

## How a farmer joins

1. The office adds the farmer to `.agros-bot/farmers.json` (git-ignored): `{ farmerId, parcelId, phone, name }`.
2. The farmer opens the bot, presses Start, then the button that shares their own number. Telegram does not let a bot
   write first, or to a phone number, so this step cannot be skipped. It is also the farmer's consent.
3. The first report comes 2 hours later, then one every day at 08:00 in Dhaka.

| The farmer writes | The bot does |
|---|---|
| রিপোর্ট | sends the report now |
| ফসল সরিষা ১৫-১১-২০২৬ | keeps the crop and planting date, used from the next report |
| a question, e.g. কাল কি সেচ দেব? | asks the Chakra agent with today's report and the best knowledge passages, checks the answer again (`src/engine/botAnswer.js`) and sends it, or says it is not sure. 15 a day. A question about a sick crop also goes to the office chat |
| করেছি / সাহায্য চাই (also two buttons under each warning) | closes the case on the farmer's word, or passes it to the office chat at once |
| a voice message, up to 1 minute | writes back what it heard, treats it as the same words typed, and answers in text and voice |
| a crop photo | the first time asks before sending it to the AI; then says what it may be, the signs to compare, the cause, steps without chemicals and the DAE page for control. When unsure it lists at most two suspects; a leaf with no signs is not called sick. 6 a day. The photo goes to the office chat. When the AI is busy the bot keeps the photo and tries again by itself, five times in about 75 minutes, then passes it to the office |
| বন্ধ / চালু | stops / restarts messages |
| anything else | keeps the note, passes it to the Agros office chat, and gives the call centre number, 16123. It does **not** reach a government office |

## The watchman: found, told, passed on

1. Every 3 hours (forecast, river, field water) and once a day (satellite) the bot looks for a problem: a hazard, a sudden loss of
   green, water standing on a crop, or a field still empty after Boro's usual planting day. Rules: `src/engine/watchman.js`.
2. The farmer gets one message with what to do and two buttons. The office chat gets "কৃষক …-এর জমিতে সমস্যা" with the field and the steps.
3. With no answer in 24 hours (high) or 48 hours (medium) the office chat is told once more to phone the farmer, and the farmer is
   told that it was. Never at night, never after "বন্ধ", never twice for one case.

The office is told only for a farmer who agreed: joining says so; anyone who joined before 25 Dec 2026 is asked once. Nothing names a
disease, a spray or a dose. The office chat is the Agros team's, not a government office.

**A farmer with a button phone** has no Telegram, so nothing can be sent to them. When they have agreed (in person or by phone), add
`"phoneOnly": "2026-12-25"` (the day they agreed) to their line in `farmers.json`: the bot then watches the field and asks the office to
phone them. SMS needs a gateway (docs/PRODUCTION.md) and goes only from an officer's own session.

## Parts

- `src/engine/farmReport.js`: the report, the warnings and what a message means (pure, tested).
- `scripts/bot/telegram_bot.mjs`: talks to Telegram, reads the satellite, forecast and river, keeps `.agros-bot/state.json`.
- `workflows/n8n/agros_telegram_daily.json`: n8n's timetable. Every 2 minutes it asks the bot which farmers are due
  (`POST 127.0.0.1:5690/due`) and orders each message (`/send`). The bot checks again before sending, so a repeated
  call sends nothing twice. n8n never holds the bot token, a name or a phone number.
- `workflows/n8n/agros_events.json`: the app's seven approved events (`api/_n8n.js`) → the office chat. An event without
  `approvedByHuman: true` or the shared secret is refused.
- `workflows/n8n/agros_watch.json`: the live site's health every 15 minutes, GitHub's jobs every hour. The office chat
  hears once when something breaks and once when it is right again.
- `src/engine/officeNotice.js`: the words of those notices and when to send them (pure, tested).
- The office chat is the person marked `"office": true` in `farmers.json`. Notices wait until that person has joined.
- If n8n is silent for 10 minutes, the bot sends by its own timer.

## Set up on a Mac

```bash
mkdir -p ~/.agros-n8n && cd ~/.agros-n8n && echo '{"name":"agros-n8n","private":true}' > package.json && npm install n8n
bash scripts/bot/install_telegram.sh            # from the project folder; again after changing the bot or the workflow
bash scripts/bot/install_telegram.sh --remove   # stop both
npm run bot:telegram -- --print RAZIB           # print a report, send nothing
```

`.env.local` needs `TELEGRAM_BOT_TOKEN` (from @BotFather); the script adds `AGROS_N8N_BOT_SECRET`. n8n opens at
<http://localhost:5678> on this computer only; its first visitor sets the owner's password, so do that soon.

## What n8n does not run, and why

- The daily data refresh, tests and deploy checks stay in GitHub Actions: they also run when this Mac is off, and they
  commit from a clean copy, not from this working folder. n8n watches their results.
- The hosted site cannot reach an n8n on this Mac, so its events are queued in the browser until `N8N_WEBHOOK_URL` and
  `N8N_WEBHOOK_SECRET` on Vercel point to an n8n with a public https address. `npm run dev` on this Mac does reach it.

## Limits

- Telegram bots cannot make or take phone calls. Voice messages are the nearest thing.
- A photo is checked in this order: photo quality, is it the crop named, Agros's own crop model (`scripts/bot/own_model.mjs`,
  on this computer), the cloud doctor (`api/doctor.js`), and a third agent
  (`api/_secondlook.js`); these three look at the same time and none is told the others' answers. Farmers read them as
  "Agros's own model", "crop doctor" and "Chakra agent"; the consent still says the photo also goes to an outside AI service.
  Otherwise up to two are shown to compare. When the cloud is busy, our model's sure finding is sent, marked not certain.
- A typed yes ("পাঠাও", "হ্যাঁ") works like the button. A small but clear photo (160 px or more on its short side) is read, with a
  note asking for a bigger one; only a dark, washed-out, blurred or smaller photo is sent back.
- Blossom end rot (tomato, chili, eggplant) is on the list from University of Maryland Extension and UC IPM. A problem outside
  the lists that the crop doctor names is shown as a suspect only.
- One name ("may be") needs the crop doctor and one more agent, with nobody leaning to another problem; one agent alone never
  names. On crops without the app's own problem list (maize excepted) all three must agree. The 26 crops of the shared
  model are not measured on field photos, so they only ever get suspects.
- The third agent is the app's second look (`api/_secondlook.js`). When it sees another crop and our crop check or the crop
  doctor agrees, no disease is named: the farmer taps which crop it is and the same photo is read again; a crop they confirm
  is believed. When only the second look doubts the crop, the answer carries a warning.
- Signs come from `disease_signs.js` and spray-free steps from `cropSolution.js` (Krishoker Janala, BARI), named as the source.
- No plant is called healthy when our own model surely sees a problem. When our model surely sees a healthy plant and another
  agent does not, the answer says so and lists what to compare.
- A photo sent as a file (JPEG, PNG, WebP, up to 20 MB) is read too: `asJpeg` makes it the size the Crop Doctor page sends and
  drops its place and camera details before any agent sees it. An iPhone's HEIC file is not opened; the farmer is asked to send it as a photo.
- When only our own model could look (the cloud agents were busy), its finding is sent at once as a suspect, marked as a first look. The
  photo is kept, and the farmer gets the checked answer once the crop doctor has seen it, or is told that it never did.
- Every answer ends with what each agent saw. A guess the answer itself does not name is shown there only as "not sure".
- "বন্ধ" stops reports and warnings; a photo, voice note or question the farmer sends is still answered.
- Independent score (`scripts/eval/bot_held_eval.mjs`, `src/data/models/bot_held_eval.json`, 23 Dec 2026): 62 held-back web photos of
  9 crops: 33 named, 29 right; the real problem was in the answer for 54; one was called healthy (with the suspects listed).
  18 photos sent under a wrong crop's name: 15 caught with the right crop, none given a disease name. The naming rule was
  chosen on the other half (`--tune`, 79 photos: 42 named, 41 right). The backup cloud model answered these, the main one
  was out of its daily quota. The older sets (`bot_crop_eval.json`, 115 photos; `bot_photo_eval.json`, 37 tomato photos) were
  also used to choose rules. A small test; no photo check is always right.
- These tests use the same daily AI quota as the live bot: run them seldom, and after 14:00 Dhaka time, when it renews.
- No spray is named before an officer confirms the disease: DAE's text is linked.
- The voice reply needs `ffmpeg`; without it the answer is text only.

- It runs only while this Mac is on, awake and online. A report missed during sleep is sent after waking.
- Only one copy may run: Telegram refuses a second one with the same token (409).
- WhatsApp is not connected. The official route is Meta's Cloud API (business account, approved templates).
- The consent, stop word, no-repeat and quiet-hours ideas came from studying EndowWhatsAppChatBot. It has no licence, so
  none of its code or workflows was copied.

## When the internet drops (25 Dec 2026)

Found by sending a real photo on Telegram: all three agents had the right answer, and one network fault at the moment of
sending lost it. Now every message is tried four times over about 25 seconds, then kept in `state.json` (`unsent`, up to 12 hours) and
sent when the line is back. A photo being looked at also waits in `looks`, so a restart in the middle looks again.
Four or more waiting app events reach the office as one list (`digest` in `src/engine/officeNotice.js`); a farmer's own
words, photos and faults are always sent one by one.

A named problem's answer shows the checked steps for now and for the next crop. An AI's own idea is shown only when the
checked page has fewer than two steps for now, is labelled as an AI's idea, and never says to cut, uproot, bury, burn or drain.

`AGROS_BOT_ONLY=<number>` in `.env.local` keeps the bot on for that one farmer: everyone else is told they are not on the
list and gets no report, answer or warning. Remove the line and restart the bot to open it again. Sign-up codes are separate
and still work. The endpoints' hourly limits are counted for each farmer, not for the whole bot. When the third agent gives no answer to a photo
and the crop doctor did, it is asked once more after 4 seconds; the farmer waits at most 45 seconds for that.
