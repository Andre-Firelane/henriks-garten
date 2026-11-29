// Postfach: Spieler schreiben dem Entwickler aus dem Menü (src/ui/mailbox.js), der Entwickler liest und antwortet auf
// einer geheimen Seite (Reiter „Nachrichten“ neben der Spielstatistik). Die Antwort sieht der Spieler im Spiel.
// Getrennt von mail.mjs, damit es sich ohne Netlify testen lässt (store: Netlify Blobs oder ein Ersatz mit get/setJSON/
// list/delete).
//
// Jedes Gerät hat eine zufällige Postfach-Nummer (box, erst beim ersten Schreiben erzeugt). Wer sie kennt, kann das
// Gespräch lesen – sie liegt nur auf dem Gerät. Gespeichert wird je Postfach ein Eintrag:
//   { box, created, lang, device, msgs: [{ from: 'player' | 'dev', text, at }], unread: Anzahl ungelesener Spieler-
//     Nachrichten, day: JJJJ-MM-TT, sentToday }
// Keine E-Mail, keine IP-Adresse, keine Cookies.
//
// POST { type: 'send', box, text, lang, device }    Nachricht vom Spieler
// GET  ?box=<box>                                   das Gespräch für den Spieler: { msgs }
// GET  ?key=<SESSIONS_KEY>                          Seite mit allen Gesprächen (neueste zuerst); markiert sie als gelesen
// POST ?key=<SESSIONS_KEY> (Formular: box, act=reply|delete, text)   antworten bzw. Gespräch löschen

const BOX = /^[\w-]{16,40}$/;
const DEVICES = { tablet: 'Tablet', phone: 'Handy', pc: 'PC' };
const LANGS = ['de', 'en'];
export const MAX_TEXT = 1000; // Zeichen je Nachricht (wie MAX_TEXT in src/ui/mailbox.js)
const PER_DAY = 10; // so viele Nachrichten je Postfach und Tag
const KEEP = 100; // so viele Nachrichten bleiben je Postfach (ältere fallen weg)

// (für die Spieler-Aufrufe auch von CrazyGames aus, wo das Spiel auf einer anderen Domain läuft)
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const berlinDay = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }); // JJJJ-MM-TT
const berlin = (iso) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
// Text aufräumen: Steuerzeichen weg (Zeilenumbrüche bleiben), höchstens drei Leerzeilen am Stück, gekürzt
const clean = (t) => String(t ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MAX_TEXT);

export async function handle(req, store, secret) {
  const url = new URL(req.url);
  const admin = url.searchParams.has('key');
  if (req.method === 'POST') return admin ? answer(req, url, store, secret) : receive(req, store);
  if (req.method === 'GET') return admin ? show(url, store, secret) : conversation(url, store);
  return new Response(null, { status: 405 });
}

// ungelesene Nachrichten aller Postfächer (für den Reiter auf der Statistik-Seite)
export async function unreadCount(store) {
  const { blobs } = await store.list();
  const all = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })));
  return all.reduce((n, m) => n + (m?.unread ?? 0), 0);
}

async function receive(req, store) {
  const raw = await req.text();
  if (raw.length > 8000) return json({ error: 'too-long' }, 413);
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return json({ error: 'bad' }, 400);
  }
  if (msg?.type !== 'send' || !BOX.test(msg.box ?? '')) return json({ error: 'bad' }, 400);
  const text = clean(msg.text);
  if (!text) return json({ error: 'empty' }, 400);
  const now = new Date().toISOString();
  const m = (await store.get(msg.box, { type: 'json' })) ?? { box: msg.box, created: now, msgs: [], unread: 0 };
  if (DEVICES[msg.device]) m.device = msg.device;
  if (LANGS.includes(msg.lang)) m.lang = msg.lang;
  const today = berlinDay(now);
  if (m.day !== today) {
    m.day = today;
    m.sentToday = 0;
  }
  if (m.sentToday >= PER_DAY) return json({ error: 'limit' }, 429);
  m.sentToday++;
  m.msgs = [...m.msgs, { from: 'player', text, at: now }].slice(-KEEP);
  m.unread = (m.unread ?? 0) + 1;
  m.last = now;
  await store.setJSON(msg.box, m);
  return json({ msgs: m.msgs });
}

async function conversation(url, store) {
  const box = url.searchParams.get('box') ?? '';
  if (!BOX.test(box)) return json({ error: 'bad' }, 400);
  const m = await store.get(box, { type: 'json' });
  return json({ msgs: m?.msgs ?? [] });
}

// Antwort oder Löschen von der Seite (Formular), danach zurück zur Seite
async function answer(req, url, store, secret) {
  if (!secret) return new Response('SESSIONS_KEY ist bei Netlify nicht eingetragen.', { status: 500 });
  if (url.searchParams.get('key') !== secret) return new Response('Kein Zugriff.', { status: 403 });
  const form = new URLSearchParams(await req.text());
  const box = form.get('box') ?? '';
  const back = `/api/mail?key=${encodeURIComponent(secret)}`;
  if (!BOX.test(box)) return Response.redirect(new URL(back, url), 303);
  const m = await store.get(box, { type: 'json' });
  if (m && form.get('act') === 'delete') await store.delete(box);
  else if (m && form.get('act') === 'reply') {
    const text = clean(form.get('text'));
    if (text) {
      m.msgs = [...m.msgs, { from: 'dev', text, at: new Date().toISOString() }].slice(-KEEP);
      m.unread = 0;
      m.last = new Date().toISOString();
      await store.setJSON(box, m);
    }
  }
  return Response.redirect(new URL(`${back}#b-${box}`, url), 303);
}

async function show(url, store, secret) {
  if (!secret) return new Response('SESSIONS_KEY ist bei Netlify nicht eingetragen.', { status: 500 });
  if (url.searchParams.get('key') !== secret) return new Response('Kein Zugriff.', { status: 403 });
  const { blobs } = await store.list();
  const all = (await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))).filter((m) => m?.msgs?.length);
  all.sort((a, b) => (a.last < b.last ? 1 : -1)); // zuletzt geschrieben zuerst
  const unread = all.reduce((n, m) => n + (m.unread ?? 0), 0);
  const key = encodeURIComponent(secret);
  const post = `/api/mail?key=${key}`;
  const card = (m) => {
    const fresh = m.unread ?? 0;
    const msgs = m.msgs.map((x, i) => `<div class="msg ${x.from}${x.from === 'player' && i >= m.msgs.length - fresh ? ' new' : ''}"><div class="who">${x.from === 'dev' ? 'Du' : 'Spieler'} · ${esc(berlin(x.at))}</div>${esc(x.text).replace(/\n/g, '<br>')}</div>`).join('');
    return `<div class="conv${fresh ? ' unread' : ''}" id="b-${esc(m.box)}">
<div class="head"><b>${esc(DEVICES[m.device] ?? m.device ?? '?')} · ${esc(m.lang ?? '?')}</b>${fresh ? ` <span class="badge">${fresh} neu</span>` : ''}<span class="since">seit ${esc(berlin(m.created))}</span></div>
${msgs}
<form method="post" action="${post}"><input type="hidden" name="box" value="${esc(m.box)}"><input type="hidden" name="act" value="reply">
<textarea name="text" maxlength="${MAX_TEXT}" rows="3" placeholder="Antwort (${m.lang === 'de' ? 'Deutsch' : 'Englisch'}) …"></textarea><button>Antworten</button></form>
<form method="post" action="${post}" class="del" onsubmit="return confirm('Gespräch wirklich löschen?')"><input type="hidden" name="box" value="${esc(m.box)}"><input type="hidden" name="act" value="delete"><button>Gespräch löschen</button></form>
</div>`;
  };
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nachrichten · My Little Zoo</title>
<style>
  body { margin: 0; padding: 16px; font: 15px/1.4 "Trebuchet MS", Arial, sans-serif; color: #2b1d14; background: #f4dcae; }
  h1 { margin: 0 0 8px; font-size: 22px; } p { margin: 0 0 12px; }
  a { color: #6b4224; }
  .tabs { display: flex; gap: 6px; margin: 0 0 14px; }
  .tabs a { padding: 6px 14px; border-radius: 14px; background: #fff8e6; text-decoration: none; }
  .tabs a.on { background: #6b4224; color: #fff8e6; font-weight: bold; }
  .conv { max-width: 720px; margin: 0 0 16px; padding: 10px 12px; background: #fff8e6; border-radius: 10px; border: 2px solid transparent; }
  .conv.unread { border-color: #e8483f; }
  .head { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; } .since { margin-left: auto; color: #8a7a6a; font-size: 13px; }
  .badge { padding: 1px 8px; border-radius: 10px; background: #e8483f; color: #fff; font-size: 12px; font-weight: bold; }
  .msg { max-width: 85%; margin: 0 0 6px; padding: 6px 10px; border-radius: 10px; background: #f0e2c4; white-space: normal; word-wrap: break-word; }
  .msg.dev { margin-left: auto; background: #d8ecc4; }
  .msg.new { box-shadow: 0 0 0 2px #e8483f inset; }
  .who { font-size: 12px; color: #8a7a6a; }
  form { display: flex; gap: 6px; margin: 8px 0 0; }
  textarea { flex: 1; font: inherit; padding: 6px 8px; border: 2px solid #a8743f; border-radius: 8px; background: #fff; }
  button { font: bold 14px "Trebuchet MS", Arial, sans-serif; padding: 6px 12px; border: 2px solid #6b4224; border-radius: 8px; background: #e8c48a; cursor: pointer; }
  .del { justify-content: flex-end; } .del button { border-color: #a8543f; background: transparent; color: #a8543f; font-weight: normal; font-size: 12px; }
  .none { color: #8a7a6a; }
</style></head><body>
<h1>Nachrichten · My Little Zoo</h1>
<div class="tabs"><a href="/api/session?key=${key}">Spielrunden</a><a class="on" href="${post}">Nachrichten${unread ? ` (${unread} neu)` : ''}</a></div>
<p>${all.length} Gespräche${unread ? ` · <b>${unread} ungelesen</b> (rot markiert; ab jetzt gelten sie als gelesen)` : ''}. Deine Antwort sieht der Spieler beim nächsten Öffnen des Spiels.</p>
${all.map(card).join('\n') || '<p class="none">Noch keine Nachrichten.</p>'}
</body></html>`;
  // gesehen: als gelesen markieren (die Seite oben zeigt sie dieses Mal noch als neu)
  // (frisch gelesen, damit eine gerade eben geschriebene Nachricht nicht verloren geht)
  await Promise.all(all.filter((m) => m.unread).map(async (m) => {
    const now = await store.get(m.box, { type: 'json' });
    if (now && now.msgs.length === m.msgs.length) await store.setJSON(m.box, { ...now, unread: 0 });
  }));
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
