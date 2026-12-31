// Test degli avvisi TV su un Jellyfin NUOVO con il plugin installato, con app TV simulate via WebSocket.
// Dura circa due minuti: le attese del plugin sono reali. Uso: node tests/tv-test.mjs http://127.0.0.1:8097
import assert from 'node:assert/strict';

const base = process.argv[2];
const PASSWORD = 'solo-per-i-test';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function call(auth, method, path, body) {
    const { token, device = 'setup', client = 'test' } = auth || {};
    const response = await fetch(base + path, {
        method,
        headers: {
            Authorization: `MediaBrowser Client="${client}", Device="${device}", DeviceId="${device}", Version="1"` + (token ? `, Token="${token}"` : ''),
            ...(body !== undefined && { 'Content-Type': 'application/json' })
        },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    assert.ok(response.ok, `${method} ${path}: ${response.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
}

async function login(name, device, client) {
    const data = await call({ device, client }, 'POST', '/Users/AuthenticateByName', { Username: name, Pw: PASSWORD });
    return { id: data.User.Id, token: data.AccessToken, device, client };
}

/** App TV: dichiara di saper mostrare messaggi e ascolta sul WebSocket, come Jellyfin per Android TV. */
async function openTv(name, device, client = 'Jellyfin Android TV') {
    const tv = { ...await login(name, device, client), toasts: [] };
    await call(tv, 'POST', '/Sessions/Capabilities/Full', {
        PlayableMediaTypes: ['Video', 'Audio'], SupportedCommands: ['DisplayMessage'], SupportsMediaControl: true
    });
    tv.connect = () => new Promise((resolve, reject) => {
        tv.socket = new WebSocket(`${base.replace('http', 'ws')}/socket?ApiKey=${tv.token}&deviceId=${device}`);
        tv.socket.onopen = resolve;
        tv.socket.onerror = reject;
        tv.socket.onmessage = event => {
            const message = JSON.parse(event.data);
            if (message.MessageType === 'GeneralCommand' && message.Data.Name === 'DisplayMessage') {
                tv.toasts.push({ at: Date.now(), ...message.Data.Arguments });
            }
        };
    });
    // Come le app vere: senza questo segnale il server chiude la connessione dopo un minuto.
    setInterval(() => { if (tv.socket.readyState === 1) tv.socket.send('{"MessageType":"KeepAlive"}'); }, 20000);
    tv.play = () => call(tv, 'POST', '/Sessions/Playing', { ItemId: 'a'.repeat(32), Item: { Id: 'a'.repeat(32), Name: 'Film', Type: 'Movie' }, PlaySessionId: device });
    tv.stop = () => call(tv, 'POST', '/Sessions/Playing/Stopped', { ItemId: 'a'.repeat(32), PlaySessionId: device });
    tv.texts = () => tv.toasts.map(toast => toast.Text);
    await tv.connect();
    return tv;
}

async function until(condition, seconds, what) {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) if (condition()) return;
    assert.fail('attesa scaduta: ' + what);
}

assert.equal((await call(null, 'GET', '/System/Info/Public')).StartupWizardCompleted, false, 'Serve un server nuovo: non eseguire sul server vero.');
await call(null, 'POST', '/Startup/Configuration', { UICulture: 'it', MetadataCountryCode: 'IT', PreferredMetadataLanguage: 'it' });
await call(null, 'GET', '/Startup/User');
await call(null, 'POST', '/Startup/User', { Name: 'admin', Password: PASSWORD });
await call(null, 'POST', '/Startup/Complete');
const admin = await login('admin', 'pc-admin', 'test');
const ids = {};
for (const name of ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena']) ids[name] = (await call(admin, 'POST', '/Users/New', { Name: name, Password: PASSWORD })).Id;
const write = (to, Text) => call(admin, 'POST', '/Helpdesk/Messages/' + ids[to], { Text });

/** Fin dove l'utente ha letto, o ricevuto un avviso, secondo chi ha scritto. */
const receipt = async name => {
    const { ReadId, NoticeId } = (await call(admin, 'GET', '/Helpdesk/State')).Conversations.find(c => c.Id === ids[name]);
    return { ReadId, NoticeId };
};

const results = [];
const test = (name, body) => results.push(body().then(
    () => { console.log('ok    ' + name); return 0; },
    error => { console.log('FAIL  ' + name + '\n      ' + error.message); return 1; }));

// Le prove usano utenti diversi, quindi procedono insieme.
test('TV ferma: un solo avviso, con mittente, accorciato, non ripetuto alla riapertura', async () => {
    const tv = await openTv('Anna', 'tv-anna');
    const { Id } = await write('Anna', 'Ciao\nAnna ' + 'x'.repeat(200));
    assert.deepEqual(await receipt('Anna'), { ReadId: 0, NoticeId: 0 });
    await until(() => tv.toasts.length, 100, 'primo avviso');
    assert.equal(tv.toasts[0].Text, 'Messaggio da admin: Ciao Anna ' + 'x'.repeat(90) + '…');
    assert.ok(tv.toasts[0].TimeoutMs, 'senza TimeoutMs le app web aprono una finestra');
    await sleep(500);
    assert.deepEqual(await receipt('Anna'), { ReadId: 0, NoticeId: Id }, 'avviso mostrato, non letto');
    tv.socket.close();
    await sleep(5000);
    await tv.connect();
    await sleep(18000);
    assert.equal(tv.toasts.length, 1);
    await write('Anna', 'secondo');
    await until(() => tv.toasts.length === 2, 10, 'secondo avviso');
    assert.equal(tv.toasts[1].Text, 'Messaggio da admin: secondo');
});

let bruno;
test('TV in riproduzione: niente fino alla fine, nemmeno tra due episodi', async () => {
    bruno = await openTv('Bruno', 'tv-bruno');
    await bruno.play();
    const sessions = await call(admin, 'GET', '/Sessions');
    assert.ok(sessions.find(s => s.DeviceId === 'tv-bruno').NowPlayingItem, 'la riproduzione simulata non risulta al server');
    await write('Bruno', 'uno');
    await write('Bruno', 'due');
    await sleep(80000);
    assert.deepEqual(bruno.texts(), [], 'durante il film');
    await bruno.stop();
    await sleep(5000);
    await bruno.play();
    await sleep(14000);
    assert.deepEqual(bruno.texts(), [], 'tra due episodi');
    await bruno.stop();
    const stopped = Date.now();
    await until(() => bruno.toasts.length === 2, 25, 'avvisi a fine film');
    assert.deepEqual(bruno.texts(), ['Messaggio da admin: uno', 'Messaggio da admin: due']);
    assert.ok(bruno.toasts[0].at - stopped > 6000, 'troppo presto dopo la fine');
    assert.ok(bruno.toasts[1].at - bruno.toasts[0].at > 3500, 'avvisi accavallati');
});

test('chi ha la chat web aperta non riceve il doppione', async () => {
    const web = await openTv('Carla', 'web-carla', 'Jellyfin Web');
    await write('Carla', 'solo in chat');
    for (let i = 0; i < 20; i++) {
        await call(web, 'GET', '/Helpdesk/Updates?since=0&wait=0');
        await sleep(5000);
    }
    assert.deepEqual(web.texts(), []);
    assert.equal(web.socket.readyState, 1, 'connessione caduta: prova non valida');
});

test('TV accesa dopo: riepilogo dei messaggi arrivati', async () => {
    for (let i = 0; i < 5; i++) await write('Dario', 'n' + i);
    await sleep(60000);
    const tv = await openTv('Dario', 'tv-dario');
    await until(() => tv.toasts.length, 60, 'riepilogo');
    await sleep(9000);
    assert.deepEqual(tv.texts(), ['5 nuovi messaggi da admin']);
});

test('messaggi già letti o di utenti bloccati: nessun avviso', async () => {
    const { Id } = await write('Elena', 'già letto');
    const elena = await openTv('Elena', 'tv-elena');
    await call(elena, 'POST', '/Helpdesk/Read/' + admin.id, { LastId: Id });
    const adminTv = await openTv('admin', 'tv-admin');
    await call(elena, 'POST', '/Helpdesk/Messages/' + admin.id, { Text: 'da bloccata' });
    await call(admin, 'PUT', '/Helpdesk/Blocks/' + ids.Elena);
    await sleep(90000);
    assert.deepEqual([elena.texts(), adminTv.texts()], [[], []]);
    // Controprova: le stesse TV ricevono un messaggio ammesso.
    await call(admin, 'DELETE', '/Helpdesk/Blocks/' + ids.Elena);
    assert.deepEqual(await receipt('Elena'), { ReadId: Id, NoticeId: 0 });
    await until(() => adminTv.toasts.length, 15, 'avviso dopo lo sblocco');
    await write('Elena', 'nuovo');
    await until(() => elena.toasts.length, 15, 'avviso del messaggio nuovo');
    assert.deepEqual(elena.texts(), ['Messaggio da admin: nuovo']);
});

let failed = (await Promise.all(results)).reduce((a, b) => a + b, 0);
results.length = 0;
test('impostazione disattivata: nessun avviso', async () => {
    const path = '/Plugins/886b4511633d49d9867a25f4c45b9275/Configuration';
    const config = await call(admin, 'GET', path);
    assert.equal(config.TvNotifications, true);
    await call(admin, 'POST', path, { ...config, TvNotifications: false });
    const before = bruno.toasts.length;
    await write('Bruno', 'silenzioso');
    await sleep(15000);
    assert.equal(bruno.toasts.length, before);
    await call(admin, 'POST', path, config);
});
failed += await results[0];
console.log(failed ? `\n${failed} test falliti` : '\nTutti i test superati');
process.exit(failed ? 1 : 0);
