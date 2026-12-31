// Test delle API su un Jellyfin NUOVO con il plugin installato (completa da sé la configurazione iniziale).
// Uso: node tests/api-test.mjs http://127.0.0.1:8097
import assert from 'node:assert/strict';

const base = process.argv[2];
const PASSWORD = 'solo-per-i-test';
const client = 'MediaBrowser Client="test", Device="test", Version="1"';

async function call(token, method, path, body, device = 'setup') {
    const response = await fetch(base + path, {
        method,
        headers: {
            Authorization: `${client}, DeviceId="${device}"` + (token ? `, Token="${token}"` : ''),
            ...(body !== undefined && { 'Content-Type': 'application/json' })
        },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* risposta non JSON */ }
    return { status: response.status, data };
}

const info = await call(null, 'GET', '/System/Info/Public');
assert.equal(info.data.StartupWizardCompleted, false, 'Serve un server nuovo: non eseguire sul server vero.');
await call(null, 'POST', '/Startup/Configuration', { UICulture: 'it', MetadataCountryCode: 'IT', PreferredMetadataLanguage: 'it' });
await call(null, 'GET', '/Startup/User');
await call(null, 'POST', '/Startup/User', { Name: 'admin', Password: PASSWORD });
await call(null, 'POST', '/Startup/Complete');

async function login(name) {
    const { status, data } = await call(null, 'POST', '/Users/AuthenticateByName', { Username: name, Pw: PASSWORD }, 'dev-' + name);
    assert.equal(status, 200, 'login ' + name);
    const chat = (method, path, body) => call(data.AccessToken, method, '/Helpdesk/' + path, body, 'dev-' + name);
    return { id: data.User.Id, token: data.AccessToken, chat };
}

const admin = await login('admin');
for (const name of ['Anna', 'Bruno', 'Carla']) {
    const { status } = await call(admin.token, 'POST', '/Users/New', { Name: name, Password: PASSWORD });
    assert.equal(status, 200, 'crea ' + name);
}
const [anna, bruno, carla] = await Promise.all(['Anna', 'Bruno', 'Carla'].map(login));

async function setPolicy(user, change) {
    const { data } = await call(admin.token, 'GET', '/Users/' + user.id);
    await call(admin.token, 'POST', `/Users/${user.id}/Policy`, { ...data.Policy, ...change });
}

let failed = 0;
async function test(name, body) {
    try { await body(); console.log('ok    ' + name); } catch (error) { failed++; console.log('FAIL  ' + name + '\n      ' + error.message); }
}
const send = (from, to, Text) => from.chat('POST', 'Messages/' + to, { Text });
const texts = async (who, conversation, query = '') => (await who.chat('GET', `Messages/${conversation}${query}`)).data.map(m => m.Text);
const state = async who => (await who.chat('GET', 'State')).data;
const summary = async (who, id) => (await state(who)).Conversations.find(c => c.Id === id);

await test('un utente vede solo gli amministratori, un amministratore vede tutti', async () => {
    const names = s => s.Users.map(u => u.Name).sort();
    const forAnna = await state(anna);
    assert.deepEqual(names(forAnna), ['Anna', 'admin']);
    assert.deepEqual(forAnna.Conversations.map(c => c.Id), [admin.id]);
    assert.deepEqual(names(await state(admin)), ['Anna', 'Bruno', 'Carla', 'admin']);
});

await test('gli utenti normali non possono scriversi e la stanza generale non esiste più', async () => {
    assert.equal((await send(anna, bruno.id, 'x')).status, 404);
    assert.equal((await anna.chat('GET', 'Messages/' + bruno.id)).status, 404);
    assert.equal((await send(anna, 'general', 'x')).status, 404);
    assert.equal((await send(admin, 'general', 'x')).status, 404);
});

let annaId;
await test('utente e amministratore si scrivono nei due versi, in privato', async () => {
    annaId = (await send(anna, admin.id, 'segreto <b>x</b>')).data.Id;
    assert.equal((await send(admin, anna.id, 'risposta segreto')).status, 200);
    assert.deepEqual(await texts(anna, admin.id), ['segreto <b>x</b>', 'risposta segreto']);
    assert.deepEqual(await texts(admin, anna.id), ['segreto <b>x</b>', 'risposta segreto']);
    assert.deepEqual(await texts(bruno, admin.id), []);
    assert.ok(!JSON.stringify((await bruno.chat('GET', 'Updates?since=0&wait=0')).data).includes('segreto'));
    assert.ok(!JSON.stringify(await state(bruno)).includes('segreto'));
});

await test('non letti e conferma di lettura', async () => {
    assert.equal((await summary(admin, anna.id)).Unread, 1);
    assert.equal((await admin.chat('POST', 'Read/' + anna.id, { LastId: 999999 })).status, 204);
    assert.equal((await summary(admin, anna.id)).Unread, 0);
    await send(anna, admin.id, 'secondo');
    assert.equal((await summary(admin, anna.id)).Unread, 1);
});

await test('spunte: chi ha scritto sa subito quando il messaggio viene letto', async () => {
    const { data: message } = await send(admin, bruno.id, 'letto?');
    assert.ok((await summary(admin, bruno.id)).ReadId < message.Id);
    const { Revision } = await state(admin);
    const wait = (who, since) => who.chat('GET', `Updates?since=${since}&wait=3`).then(r => r.data);
    const pending = [wait(admin, Revision), wait(carla, Revision)];
    await new Promise(resolve => setTimeout(resolve, 500));
    await bruno.chat('GET', 'Messages/' + admin.id);
    await bruno.chat('POST', 'Read/' + admin.id, { LastId: message.Id });
    const [toAdmin, toCarla] = await Promise.all(pending);
    assert.deepEqual(toAdmin.Messages, []);
    assert.deepEqual(toAdmin.Receipts, [{ Conversation: bruno.id, ReadId: message.Id, NoticeId: 0 }]);
    assert.deepEqual(toCarla.Receipts, [], 'gli altri non devono saperlo');
    assert.equal((await summary(admin, bruno.id)).ReadId, message.Id);
    // Una lettura vecchia o ripetuta non torna indietro e non sveglia nessuno.
    await bruno.chat('POST', 'Read/' + admin.id, { LastId: 1 });
    await bruno.chat('POST', 'Read/' + admin.id, { LastId: message.Id });
    assert.equal((await state(admin)).Revision, toAdmin.Revision);
    assert.equal((await summary(admin, bruno.id)).ReadId, message.Id);
});

await test('consegna in tempo reale e solo al destinatario', async () => {
    const { Revision } = await state(admin);
    const wait = who => who.chat('GET', `Updates?since=${Revision}&wait=4`).then(r => ({ at: Date.now(), ...r.data }));
    const pending = [wait(admin), wait(carla)];
    await new Promise(resolve => setTimeout(resolve, 700));
    const sent = Date.now();
    await send(anna, admin.id, 'live');
    const [toAdmin, toCarla] = await Promise.all(pending);
    assert.equal(toAdmin.Messages[0].Text, 'live');
    assert.equal(toAdmin.Messages[0].Conversation, anna.id);
    assert.ok(toAdmin.at - sent < 500, `ritardo ${toAdmin.at - sent} ms`);
    assert.deepEqual(toCarla.Messages, []);
    assert.ok(toCarla.at - sent > 2500, 'Carla non doveva essere svegliata');
});

await test('si eliminano solo i propri messaggi', async () => {
    assert.equal((await admin.chat('DELETE', 'Messages/' + annaId)).status, 403);
    assert.equal((await bruno.chat('DELETE', 'Messages/' + annaId)).status, 404);
    const { Revision } = await state(admin);
    assert.equal((await anna.chat('DELETE', 'Messages/' + annaId)).status, 204);
    const { Messages } = (await admin.chat('GET', `Updates?since=${Revision}&wait=2`)).data;
    assert.deepEqual([Messages[0].Id, Messages[0].Deleted, Messages[0].Text], [annaId, true, '']);
});

await test('richieste non valide', async () => {
    assert.equal((await send(carla, admin.id, '   ')).status, 400);
    assert.equal((await send(carla, admin.id, 'x'.repeat(2001))).status, 400);
    assert.equal((await send(carla, carla.id, 'a me')).status, 404);
    assert.equal((await send(admin, admin.id, 'a me')).status, 404);
    assert.equal((await send(admin, 'f'.repeat(32), 'a nessuno')).status, 404);
    assert.equal((await call(null, 'GET', '/Helpdesk/State')).status, 401);
});

await test('una chiave API non può usare la chat', async () => {
    await call(admin.token, 'POST', '/Auth/Keys?app=test');
    const keys = await call(admin.token, 'GET', '/Auth/Keys');
    assert.equal((await call(keys.data.Items[0].AccessToken, 'GET', '/Helpdesk/State')).status, 403);
});

await test('limite anti-spam e paginazione', async () => {
    const results = await Promise.all(Array.from({ length: 14 }, (_, i) => send(carla, admin.id, 'n' + i)));
    assert.equal(results.filter(r => r.status === 200).length, 10);
    assert.equal(results.filter(r => r.status === 429).length, 4);
    const last = (await carla.chat('GET', `Messages/${admin.id}?limit=4`)).data;
    const previous = (await carla.chat('GET', `Messages/${admin.id}?limit=100&before=${last[0].Id}`)).data;
    assert.deepEqual([last.length, previous.length], [4, 6]);
    assert.ok(previous.at(-1).Id < last[0].Id);
});

await test('revisione sconosciuta: il client deve ricaricare', async () => {
    assert.equal((await anna.chat('GET', 'Updates?since=99999&wait=0')).data.Reset, true);
});

await test('utenti online e lunghezza massima', async () => {
    assert.ok((await state(anna)).Users.find(u => u.Id === admin.id).Online);
    const path = '/Plugins/886b4511633d49d9867a25f4c45b9275/Configuration';
    const { data: config } = await call(admin.token, 'GET', path);
    await call(admin.token, 'POST', path, { ...config, MaxMessageLength: 5 });
    assert.equal((await send(bruno, admin.id, 'troppo lungo')).status, 400);
    await call(admin.token, 'POST', path, config);
});

await test('blocco: solo da amministratore a utente, reversibile', async () => {
    assert.equal((await anna.chat('PUT', 'Blocks/' + admin.id)).status, 403, 'un utente non può bloccare');
    assert.equal((await admin.chat('PUT', 'Blocks/' + admin.id)).status, 403);
    assert.equal((await admin.chat('PUT', 'Blocks/' + 'f'.repeat(32))).status, 404);
    assert.equal((await admin.chat('PUT', 'Blocks/' + bruno.id)).status, 204);
    assert.equal((await send(bruno, admin.id, 'molesto')).status, 403);
    assert.equal((await send(admin, bruno.id, 'x')).status, 403);
    const mine = await state(admin);
    assert.equal(mine.Users.find(u => u.Id === bruno.id).Blocked, true);
    assert.ok(!mine.Conversations.some(c => c.Id === bruno.id));
    assert.ok(!(await state(bruno)).Users.some(u => u.Blocked), 'chi è bloccato non viene informato');
    assert.equal((await bruno.chat('DELETE', 'Blocks/' + admin.id)).status, 204);
    assert.equal((await send(bruno, admin.id, 'x')).status, 403, 'non ci si sblocca da soli');
    assert.equal((await admin.chat('DELETE', 'Blocks/' + bruno.id)).status, 204);
    assert.equal((await send(bruno, admin.id, 'pace')).status, 200);
});

await test('nominare o togliere un amministratore ha effetto sulle chat', async () => {
    await setPolicy(bruno, { IsAdministrator: true });
    assert.equal((await send(anna, bruno.id, 'ciao nuovo admin')).status, 200);
    await setPolicy(bruno, { IsAdministrator: false });
    assert.equal((await send(anna, bruno.id, 'x')).status, 404);
    assert.ok(!JSON.stringify((await anna.chat('GET', 'Updates?since=0&wait=0')).data).includes('nuovo admin'));
    assert.deepEqual((await state(anna)).Conversations.map(c => c.Id), [admin.id]);
});

await test('utente disabilitato: sparisce e perde l\'accesso', async () => {
    await setPolicy(carla, { IsDisabled: true });
    assert.ok(!(await state(admin)).Users.some(u => u.Id === carla.id));
    assert.equal((await send(admin, carla.id, 'x')).status, 404);
    assert.ok([401, 403].includes((await carla.chat('GET', 'State')).status));
    await setPolicy(carla, { IsDisabled: false });
});

console.log(failed ? `\n${failed} test falliti` : '\nTutti i test superati');
process.exitCode = failed ? 1 : 0;
