(function () {
    'use strict';

    if (window.__userChat) return;
    window.__userChat = true;

    const IT = {
        chat: 'Chat', contact: 'Contatta gli amministratori', admin: 'Amministratore', close: 'Chiudi', back: 'Indietro', send: 'Invia', remove: 'Elimina',
        confirm: 'Eliminare?', older: 'Carica messaggi precedenti', write: 'Scrivi un messaggio…',
        empty: 'Nessun messaggio. Scrivi il primo!', noChats: 'Nessuna chat disponibile.', unknown: 'Utente eliminato',
        you: 'Tu', online: 'online', offline: 'offline',
        today: 'Oggi', yesterday: 'Ieri', sendError: 'Messaggio non inviato. Riprova.',
        tooFast: 'Stai scrivendo troppo in fretta. Attendi qualche secondo.', loadError: 'Caricamento non riuscito.',
        retry: 'Riprova', deleteError: 'Eliminazione non riuscita.', unread: 'non letti',
        block: 'Blocca utente', confirmBlock: 'Bloccare?', unblock: 'Sblocca', blockedUsers: 'Utenti bloccati',
        blockError: 'Operazione non riuscita. Riprova.', refused: 'Non puoi inviare messaggi a questo utente.',
        sent: 'Inviato, non ancora letto', noticed: 'Non ancora letto, avviso inviato alla TV', read: 'Letto'
    };
    const EN = {
        chat: 'Chat', contact: 'Contact the administrators', admin: 'Administrator', close: 'Close', back: 'Back', send: 'Send', remove: 'Delete',
        confirm: 'Delete?', older: 'Load earlier messages', write: 'Write a message…',
        empty: 'No messages yet. Say hello!', noChats: 'No chats available.', unknown: 'Deleted user',
        you: 'You', online: 'online', offline: 'offline',
        today: 'Today', yesterday: 'Yesterday', sendError: 'Message not sent. Try again.',
        tooFast: 'You are sending too fast. Wait a few seconds.', loadError: 'Could not load messages.',
        retry: 'Retry', deleteError: 'Could not delete the message.', unread: 'unread',
        block: 'Block user', confirmBlock: 'Block?', unblock: 'Unblock', blockedUsers: 'Blocked users',
        blockError: 'Something went wrong. Try again.', refused: 'You cannot message this user.',
        sent: 'Sent, not read yet', noticed: 'Not read yet, notice sent to the TV', read: 'Read'
    };
    const locale = () => document.documentElement.lang || navigator.language || 'en';
    const t = key => (locale().toLowerCase().startsWith('it') ? IT : EN)[key];

    const ICONS = {
        chat: 'M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z',
        close: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
        back: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z',
        send: 'M2 21l21-9L2 3v7l15 2-15 2z',
        remove: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z',
        sent: 'M9 16.200 4.800 12l-1.400 1.400L9 19 21 7l-1.400-1.400z',
        noticed: 'M21 3H3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5v2h8v-2h5a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 14H3V5h18z',
        read: 'M18 7l-1.410-1.410-6.340 6.340 1.410 1.410zm4.240-1.410L11.660 16.170 7.480 12l-1.410 1.410L11.660 19l12-12zM.410 13.410 6 19l1.410-1.410L1.830 12z',
        block: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4 12a8 8 0 0 1 12.900-6.300L5.700 16.900A8 8 0 0 1 4 12zm8 8a8 8 0 0 1-4.900-1.700L18.300 7.100A8 8 0 0 1 12 20z'
    };

    const CSS = `
:host { all: initial; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.root { font: 14px/1.4 "Noto Sans", system-ui, sans-serif; color: #eee; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
button:focus-visible, textarea:focus-visible { outline: 2px solid #00a4dc; outline-offset: 1px; }
svg { width: 22px; height: 22px; fill: currentColor; display: block; }
.launcher { position: fixed; z-index: 1200; right: calc(20px + env(safe-area-inset-right)); bottom: calc(20px + env(safe-area-inset-bottom));
  width: 52px; height: 52px; border-radius: 50%; background: #0085b2; color: #fff; display: grid; place-items: center; box-shadow: 0 3px 12px #0008; }
.launcher:hover { background: #0095c8; }
.badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: #c62828; color: #fff; font-size: 12px; font-weight: 700; line-height: 20px; text-align: center; }
.launcher .badge { position: absolute; top: -4px; right: -4px; }
.toast { position: fixed; z-index: 1200; right: calc(20px + env(safe-area-inset-right)); bottom: calc(82px + env(safe-area-inset-bottom)); max-width: min(300px, calc(100vw - 40px));
  padding: 10px 14px; border-radius: 10px; background: #2b2b2b; border: 1px solid #444; box-shadow: 0 3px 12px #0008; text-align: left; }
.toast b, .toast span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.panel { position: fixed; z-index: 1201; right: calc(20px + env(safe-area-inset-right)); bottom: calc(20px + env(safe-area-inset-bottom));
  width: 370px; height: min(560px, calc(100vh - 100px)); display: flex; flex-direction: column; background: #1c1c1c; border: 1px solid #3a3a3a; border-radius: 12px; overflow: hidden; box-shadow: 0 8px 30px #000a; }
.panel:focus { outline: none; }
.head { display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; background: #262626; min-height: 56px; }
.head .names { flex: 1; min-width: 0; }
.title { font-weight: 700; font-size: 15px; }
.title, .sub, .preview { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sub { font-size: 12px; color: #aaa; }
.icon { width: 40px; height: 40px; flex: none; display: grid; place-items: center; border-radius: 50%; color: #ccc; }
.icon:hover { background: #fff1; color: #fff; }
.list, .messages { flex: 1; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #555 transparent; }
.row { display: flex; width: 100%; align-items: center; gap: 12px; padding: 10px 14px; text-align: left; }
.row:hover { background: #ffffff0d; }
.row .names { flex: 1; min-width: 0; }
.name { font-weight: 600; }
.preview { color: #aaa; font-size: 13px; }
.unread .preview { color: #fff; }
.avatar { position: relative; flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 700; background-size: cover; background-position: center; }
.avatar.on::after { content: ""; position: absolute; right: 0; bottom: 0; width: 11px; height: 11px; border-radius: 50%; background: #4caf50; border: 2px solid #1c1c1c; }
.messages { padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; }
.messages > :first-child { margin-top: auto; }
.day { align-self: center; margin: 10px 0 6px; font-size: 12px; color: #aaa; }
.msg { display: flex; align-items: center; gap: 4px; max-width: 88%; align-self: flex-start; }
.msg.mine { align-self: flex-end; flex-direction: row-reverse; }
.bubble { min-width: 0; padding: 6px 11px; border-radius: 12px; background: #333; overflow-wrap: anywhere; white-space: pre-wrap; user-select: text; }
.mine .bubble { background: #00617f; }
.time { float: right; margin: 5px 0 0 10px; font-size: 11px; color: #bbb; }
.tick { display: inline-block; margin-left: 4px; vertical-align: -5px; }
.tick svg { width: 18px; height: 18px; }
.tick.noticed svg { width: 15px; height: 18px; }
.tick.read { color: #5fe3ff; }
.preview .tick { margin: 0 4px 0 0; }
.bubble a { color: #8fdcf7; }
.del { flex: none; min-width: 32px; height: 32px; display: grid; place-items: center; border-radius: 16px; color: #aaa; opacity: 0; }
.del svg { width: 17px; height: 17px; }
.msg:hover .del, .del:focus-visible, .del.sure { opacity: 1; }
.del.sure { color: #fff; background: #c62828; padding: 0 10px; font-size: 12px; }
@media (hover: none) { .del { opacity: .6; } }
.icon.sure { width: auto; border-radius: 20px; padding: 0 12px; color: #fff; background: #c62828; font-size: 13px; }
.section { padding: 16px 14px 4px; font-size: 12px; font-weight: 700; color: #aaa; }
.row.off:hover { background: none; }
.row.off .avatar { opacity: .5; }
.unblock { flex: none; padding: 8px 14px; border: 1px solid #555; border-radius: 18px; }
.unblock:hover { background: #fff1; }
.note { margin: auto; padding: 20px; text-align: center; color: #aaa; }
.link { align-self: center; padding: 8px 12px; color: #6fd0f0; }
.error { padding: 8px 14px; background: #5a1f1f; color: #fff; font-size: 13px; }
.compose { display: flex; align-items: flex-end; gap: 6px; padding: 8px; background: #262626; }
textarea { flex: 1; min-width: 0; resize: none; height: 40px; max-height: 120px; padding: 9px 12px; border: 1px solid #444; border-radius: 20px; background: #161616; color: #eee; font: inherit; }
textarea::placeholder { color: #999; }
.compose .icon { color: #4cc3ea; }
@media (max-width: 600px) {
  .panel { inset: 0; width: auto; height: auto; border: 0; border-radius: 0; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }
  textarea { font-size: 16px; }
}`;

    function el(tag, props, ...children) {
        const node = document.createElement(tag);
        for (const [key, value] of Object.entries(props || {})) {
            if (key.startsWith('aria-')) node.setAttribute(key, value);
            else node[key] = value;
        }
        node.append(...children.filter(child => child != null && child !== false));
        return node;
    }

    function icon(name) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', ICONS[name]);
        svg.append(path);
        return svg;
    }

    const iconButton = (name, label, onclick, className = 'icon') =>
        el('button', { type: 'button', className, title: label, 'aria-label': label, onclick }, icon(name));

    // --- Sessione e rete ---------------------------------------------------

    // Una sessione per utente connesso; diventa obsoleta quando si esce o si cambia account.
    let session = null;

    class HttpError extends Error {
        constructor(status) { super('HTTP ' + status); this.status = status; }
    }

    async function api(s, method, path, body, signal = s.abort.signal) {
        const response = await fetch(s.client.getUrl('Helpdesk/' + path), {
            method,
            signal,
            headers: {
                Authorization: `MediaBrowser Token="${s.token}"`,
                ...(body && { 'Content-Type': 'application/json' })
            },
            body: body && JSON.stringify(body)
        });
        if (!response.ok) throw new HttpError(response.status);
        return response.status === 204 ? null : response.json();
    }

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    function checkSession() {
        const client = window.ApiClient;
        const token = client && client.accessToken && client.accessToken();
        const userId = token && client.getCurrentUserId();
        // In modalità TV la chat non si vede: serve solo a passare i messaggi alla campanella di Bacheca.
        const tv = document.documentElement.classList.contains('layout-tv');
        const key = userId && (!tv || window.__bachecaLoaded) ? client.serverAddress() + '|' + userId + '|' + token + '|' + tv : null;
        if (key === (session && session.key)) return;

        if (session) {
            session.abort.abort();
            interruptPoll();
        }
        session = null;
        closePanel();
        hideToast();
        host.hidden = true;
        publish();
        if (key) {
            session = { key, client, token, tv, abort: new AbortController(), state: null, users: new Map(), chats: new Map() };
            run(session);
        }
    }

    async function run(s) {
        let failures = 0;
        while (s === session) {
            try {
                if (!s.state) await refresh(s);
                // Il browser concede poche connessioni per server: una resta aperta solo mentre si chatta.
                const live = open && !document.hidden;
                poll = new AbortController();
                const updates = await api(s, 'GET', `Updates?since=${s.revision}&wait=${live ? 25 : 0}${s.tv ? '&tv=true' : ''}`, null, poll.signal);
                if (s !== session) return;
                failures = 0;
                if (updates.Reset) {
                    s.chats.clear();
                    await refresh(s);
                    if (active) openChat(active);
                } else {
                    s.revision = updates.Revision;
                    if (updates.Receipts.length) receiveReceipts(s, updates.Receipts);
                    if (updates.Messages.length) receive(s, updates.Messages);
                }
                if (!live) await pause(s.tv ? 30000 : document.hidden ? 20000 : open ? 2000 : 4000);
            } catch (error) {
                if (s !== session) return;
                if (error.name === 'AbortError') continue;
                failures++;
                await sleep(Math.min(60000, 2000 * 2 ** Math.min(failures, 5)));
            }
        }
    }

    // Attesa tra due controlli, interrompibile quando si apre la chat o si torna sulla scheda.
    let wake = () => {};
    const pause = ms => new Promise(resolve => {
        const timer = setTimeout(resolve, ms);
        wake = () => { clearTimeout(timer); resolve(); };
    });

    let poll = null;
    function interruptPoll() {
        if (poll) poll.abort();
        wake();
    }

    /** Ricarica utenti, presenze e conteggi; i messaggi già caricati restano. */
    async function refresh(s) {
        const state = await api(s, 'GET', s.tv ? 'State?tv=true' : 'State');
        if (s !== session) return;
        if (!s.state) s.revision = state.Revision;
        s.state = state;
        s.users = new Map(state.Users.map(user => [user.Id, user]));
        const previous = s.chats;
        s.chats = new Map(state.Conversations.map(info => {
            const chat = previous.get(info.Id) || { id: info.Id, messages: new Map(), loaded: false, more: false, draft: '' };
            chat.unread = info.Unread;
            chat.last = info.Last;
            setReceipt(chat, info);
            return [info.Id, chat];
        }));
        if (active && !s.chats.has(active)) active = null;
        const blocked = state.Users.filter(user => user.Blocked).map(user => user.Id).join();
        s.blocked = blocked;
        // Con qualcuno bloccato la chat resta raggiungibile, altrimenti non si potrebbe sbloccare.
        host.hidden = s.chats.size === 0 && !blocked;
        if (isReading()) markRead(s, s.chats.get(active));
        render();
        loadFeed(s);
    }

    function merge(chat, messages) {
        for (const message of messages) {
            const known = chat.messages.get(message.Id);
            if (!known || known.Revision <= message.Revision) chat.messages.set(message.Id, message);
        }
    }

    function setReceipt(chat, info) {
        chat.readId = Math.max(chat.readId || 0, info.ReadId);
        chat.noticeId = Math.max(chat.noticeId || 0, info.NoticeId);
    }

    function receiveReceipts(s, receipts) {
        for (const receipt of receipts) {
            const chat = s.chats.get(receipt.Conversation);
            if (chat) setReceipt(chat, receipt);
        }
        render();
    }

    function receive(s, messages) {
        let stale = false;
        let latest = null;
        for (const message of messages) {
            const chat = s.chats.get(message.Conversation);
            if (!chat) { stale = true; continue; }
            merge(chat, [message]);
            if (message.Deleted) { stale = true; continue; }
            if (chat.last && message.Id <= chat.last.Id) continue;
            chat.last = message;
            if (message.SenderId !== s.state.UserId) {
                chat.unread++;
                if (!(isReading() && active === chat.id)) latest = message;
            }
        }
        if (isReading()) markRead(s, s.chats.get(active));
        if (latest) showToast(latest);
        render();
        loadFeed(s);
        // Un'eliminazione può cambiare conteggi e anteprime: li ricalcola il server.
        if (stale) refresh(s).catch(() => {});
    }

    function markRead(s, chat) {
        if (!chat || !chat.unread || !chat.last || !chat.loaded) return;
        setRead(s, chat);
    }

    function setRead(s, chat) {
        chat.unread = 0;
        api(s, 'POST', 'Read/' + chat.id, { LastId: chat.last.Id }).catch(() => {});
        publish();
    }

    /** Messaggi non letti per altri plugin (la campanella di Bacheca): window.JellyfinHelpdesk + evento 'helpdesk:change'. */
    function publish() {
        const chats = session ? [...session.chats.values()].filter(chat => chat.unread && chat.last) : [];
        window.JellyfinHelpdesk = {
            unread: chats.map(chat => ({
                id: chat.id, name: userName(chat.id), count: chat.unread, sentAt: chat.last.SentAt, texts: chat.feed || [chat.last.Text]
            })),
            open(id) {
                if (!session || session.tv || !session.chats.has(id)) return;
                active = id;
                openPanel();
            },
            read(id) {
                const chat = session && session.chats.get(id);
                if (chat && chat.unread && chat.last) setRead(session, chat);
            }
        };
        document.dispatchEvent(new CustomEvent('helpdesk:change'));
    }

    /** In modalità TV si leggono solo dalla campanella: servono i testi dei non letti, non solo l'ultimo. */
    async function loadFeed(s) {
        if (s.tv) {
            await Promise.all([...s.chats.values()].filter(chat => chat.unread && chat.last && chat.feedId !== chat.last.Id).map(async chat => {
                const { last, unread } = chat;
                try {
                    const page = await api(s, 'GET', `Messages/${chat.id}?limit=${Math.min(100, unread + 20)}`);
                    chat.feed = page.filter(message => message.SenderId === chat.id).slice(-Math.min(unread, 5)).map(message => message.Text);
                    chat.feedId = last.Id;
                } catch (error) { /* si riprova al prossimo aggiornamento */ }
            }));
        }
        if (s === session) publish();
    }

    async function loadMessages(s, chat) {
        const oldest = chat.loaded ? Math.min(...chat.messages.keys()) : null;
        chat.error = false;
        try {
            const page = await api(s, 'GET', `Messages/${chat.id}?limit=50${oldest ? '&before=' + oldest : ''}`);
            merge(chat, page);
            chat.loaded = true;
            chat.more = page.length === 50;
            if (isReading() && active === chat.id) markRead(s, chat);
        } catch (error) {
            chat.error = true;
        }
        if (s === session) render();
    }

    // --- Interfaccia -------------------------------------------------------

    let open = false;
    let active = null;
    let toastTimer = 0;
    let errorTimer = 0;
    let shownChat = null;

    const isReading = () => open && active !== null && !document.hidden;

    const host = el('div', { id: 'userChatHost', hidden: true });
    const shadow = host.attachShadow({ mode: 'open' });
    const badge = el('span', { className: 'badge', hidden: true });
    const launcher = el('button', { type: 'button', className: 'launcher', onclick: openPanel }, icon('chat'), badge);
    const toast = el('button', { type: 'button', className: 'toast', hidden: true });
    const head = el('div', { className: 'head' });
    const list = el('div', { className: 'list' });
    const messages = el('div', { className: 'messages', role: 'log' });
    const errorBar = el('div', { className: 'error', hidden: true, role: 'alert' });
    const input = el('textarea', { rows: 1, oninput: growInput });
    const sendButton = iconButton('send', '', send);
    const compose = el('div', { className: 'compose' }, input, sendButton);
    const panel = el('div', { className: 'panel', hidden: true, role: 'dialog', tabIndex: -1 }, head, list, messages, errorBar, compose);
    const root = el('div', { className: 'root' }, launcher, toast, panel);
    shadow.append(el('style', { textContent: CSS }), root);

    // I tasti premuti nella chat non devono arrivare a Jellyfin (es. spazio = pausa nel player).
    // Il listener su window in cattura viene registrato prima di quelli di Jellyfin.
    for (const type of ['keydown', 'keyup', 'keypress']) {
        window.addEventListener(type, event => {
            if (!event.composedPath().includes(host)) return;
            event.stopImmediatePropagation();
            if (type !== 'keydown' || event.isComposing) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                closePanel();
                launcher.focus();
            } else if (event.key === 'Enter' && !event.shiftKey && shadow.activeElement === input) {
                event.preventDefault();
                send();
            }
        }, true);
    }
    for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel', 'contextmenu']) {
        host.addEventListener(type, event => event.stopPropagation(), { passive: true });
    }

    function openPanel() {
        open = true;
        wake();
        hideToast();
        render();
        // Con il focus nel pannello, Esc lo chiude e gli altri tasti non arrivano a Jellyfin.
        if (active) openChat(active);
        else panel.focus();
        if (session) refresh(session).catch(() => {});
    }

    function closePanel() {
        saveDraft();
        if (open) interruptPoll();
        open = false;
        if (!session) { active = null; shownChat = null; }
        render();
    }

    function saveDraft() {
        const chat = session && active && session.chats.get(active);
        if (chat) chat.draft = input.value;
    }

    function openChat(id) {
        const chat = session.chats.get(id);
        if (!chat) return;
        saveDraft();
        active = id;
        shownChat = null;
        input.value = chat.draft;
        hideError();
        if (chat.loaded) markRead(session, chat);
        else loadMessages(session, chat);
        render();
        growInput();
        input.focus();
    }

    function backToList() {
        saveDraft();
        active = null;
        shownChat = null;
        hideError();
        render();
        panel.focus();
    }

    async function send() {
        const s = session;
        const chat = s && s.chats.get(active);
        const text = input.value.trim();
        if (!chat || !text || chat.sending) return;
        chat.sending = true;
        hideError();
        try {
            const message = await api(s, 'POST', 'Messages/' + chat.id, { Text: text });
            if (s !== session) return;
            // Se intanto si è continuato a scrivere, il nuovo testo non va perso.
            if (active === chat.id) {
                if (input.value.trim() === text) { input.value = ''; growInput(); }
            } else if (chat.draft.trim() === text) {
                chat.draft = '';
            }
            merge(chat, [message]);
            if (!chat.last || chat.last.Id < message.Id) chat.last = message;
            render(true);
        } catch (error) {
            if (s === session) showError(t({ 429: 'tooFast', 403: 'refused' }[error.status] || 'sendError'));
        } finally {
            chat.sending = false;
        }
    }

    /** Il primo clic chiede conferma sul pulsante stesso, il secondo entro 3 secondi conferma. */
    function confirmed(button, iconName, question) {
        if (button.classList.contains('sure')) return true;
        button.classList.add('sure');
        button.replaceChildren(t(question));
        setTimeout(() => {
            button.classList.remove('sure');
            button.replaceChildren(icon(iconName));
        }, 3000);
        return false;
    }

    async function setBlocked(userId, blocked) {
        const s = session;
        try {
            await api(s, blocked ? 'PUT' : 'DELETE', 'Blocks/' + userId);
            if (s === session) await refresh(s);
        } catch (error) {
            if (s === session) showError(t('blockError'));
        }
    }

    const blockButton = userId => iconButton('block', t('block'), event => {
        if (confirmed(event.currentTarget, 'block', 'confirmBlock')) setBlocked(userId, true);
    });

    function removeMessage(button, message) {
        if (!confirmed(button, 'remove', 'confirm')) return;
        // Il messaggio sparisce quando l'eliminazione torna indietro come aggiornamento.
        api(session, 'DELETE', 'Messages/' + message.Id).catch(() => showError(t('deleteError')));
    }

    function growInput() {
        input.style.height = 'auto';
        input.style.height = Math.min(120, Math.max(40, input.scrollHeight + 2)) + 'px';
    }

    function showError(text) {
        errorBar.textContent = text;
        errorBar.hidden = false;
        clearTimeout(errorTimer);
        errorTimer = setTimeout(hideError, 6000);
    }

    function hideError() { errorBar.hidden = true; }

    function showToast(message) {
        if (open || session.tv || isPlaying()) return;
        toast.replaceChildren(
            el('b', {}, userName(message.SenderId)),
            el('span', {}, message.Text));
        toast.onclick = () => { active = message.Conversation; openPanel(); };
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(hideToast, 6000);
    }

    function hideToast() { toast.hidden = true; }

    // Video (anche mentre si carica), pagina "In riproduzione" oppure barra della musica visibile.
    const isPlaying = () => /^#\/(video|queue)/.test(location.hash)
        || !!document.querySelector('.videoPlayerContainer-onTop, .nowPlayingBar:not(.nowPlayingBar-hidden)');
    const userName = id => {
        const user = session && session.users.get(id);
        return user ? user.Name : t('unknown');
    };
    const status = user => {
        const online = t(user && user.Online ? 'online' : 'offline');
        return user && user.IsAdmin ? `${t('admin')} · ${online}` : online;
    };

    function avatar(id) {
        const user = session.users.get(id);
        const node = el('span', { className: 'avatar' + (user && user.Online ? ' on' : '') });
        if (user && user.ImageTag) {
            node.style.backgroundImage = `url("${session.client.getUrl('UserImage', { userId: user.Id, tag: user.ImageTag })}")`;
        } else {
            node.textContent = Array.from(userName(id))[0].toUpperCase();
            node.style.backgroundColor = `hsl(${parseInt(id.slice(0, 6), 16) % 360} 45% 35%)`;
        }
        return node;
    }

    /** Testo con i link http(s) cliccabili; tutto il resto rimane testo semplice. */
    function richText(text) {
        return text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/i).map((part, index) => index % 2
            ? el('a', { href: part, target: '_blank', rel: 'noopener noreferrer' }, part)
            : part);
    }

    /** Stato di un proprio messaggio: letto, segnalato sulla TV o solo inviato. */
    const receiptOf = (chat, message) => message.Id <= chat.readId ? 'read' : message.Id <= chat.noticeId ? 'noticed' : 'sent';

    const tick = (chat, message) => {
        const name = receiptOf(chat, message);
        return el('span', { className: 'tick ' + name, title: t(name), role: 'img', 'aria-label': t(name) }, icon(name));
    };

    const timeOf = ms => new Date(ms).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

    function dayOf(ms) {
        const day = new Date(ms);
        const other = new Date();
        if (day.toDateString() === other.toDateString()) return t('today');
        other.setDate(other.getDate() - 1);
        if (day.toDateString() === other.toDateString()) return t('yesterday');
        return day.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
    }

    function render(toBottom) {
        const s = session;
        const unread = s ? [...s.chats.values()].reduce((sum, chat) => sum + chat.unread, 0) : 0;
        badge.textContent = unread > 99 ? '99+' : unread;
        badge.hidden = !unread;
        const label = unread ? `${t('chat')} (${unread} ${t('unread')})` : t('chat');
        launcher.title = label;
        launcher.setAttribute('aria-label', label);
        launcher.hidden = open;
        panel.hidden = !open;
        panel.setAttribute('aria-label', t('chat'));
        if (!open || !s || !s.state) return;

        const chat = active && s.chats.get(active);
        list.hidden = !!chat;
        messages.hidden = compose.hidden = !chat;
        if (chat) renderChat(s, chat, toBottom);
        else renderList(s);
    }

    function renderList(s) {
        head.replaceChildren(
            el('div', { className: 'names title' }, t(s.state.IsAdmin ? 'chat' : 'contact')),
            iconButton('close', t('close'), closePanel));
        // Prima le conversazioni più recenti, poi gli altri in ordine alfabetico.
        const chats = [...s.chats.values()].sort((a, b) =>
            (b.last ? b.last.Id : 0) - (a.last ? a.last.Id : 0)
            || userName(a.id).localeCompare(userName(b.id)));
        const scroll = list.scrollTop;
        list.replaceChildren(...chats.map(chat => {
            const last = chat.last;
            const mine = last && last.SenderId === s.state.UserId;
            const preview = last ? (mine ? t('you') + ': ' : '') + last.Text : status(s.users.get(chat.id));
            return el('button', { type: 'button', className: 'row' + (chat.unread ? ' unread' : ''), onclick: () => openChat(chat.id) },
                avatar(chat.id),
                el('span', { className: 'names' },
                    el('div', { className: 'name title' }, userName(chat.id)),
                    el('div', { className: 'preview' }, mine && tick(chat, last), preview)),
                chat.unread > 0 && el('span', { className: 'badge' }, chat.unread > 99 ? '99+' : String(chat.unread)));
        }));
        if (!chats.length && !s.blocked) list.append(el('div', { className: 'note' }, t('noChats')));
        const blocked = [...s.users.values()].filter(user => user.Blocked);
        if (blocked.length) {
            list.append(el('div', { className: 'section' }, t('blockedUsers')), ...blocked.map(user =>
                el('div', { className: 'row off' },
                    avatar(user.Id),
                    el('span', { className: 'names name title' }, user.Name),
                    el('button', { type: 'button', className: 'unblock', onclick: () => setBlocked(user.Id, false) }, t('unblock')))));
        }
        list.scrollTop = scroll;
    }

    function renderChat(s, chat, toBottom) {
        const user = s.users.get(chat.id);
        head.replaceChildren(
            iconButton('back', t('back'), backToList),
            avatar(chat.id),
            el('div', { className: 'names' },
                el('div', { className: 'title' }, userName(chat.id)),
                el('div', { className: 'sub' }, status(user))),
            // Solo un amministratore può bloccare, e non un altro amministratore.
            s.state.IsAdmin && user && !user.IsAdmin ? blockButton(chat.id) : '',
            iconButton('close', t('close'), closePanel));
        input.placeholder = t('write');
        input.setAttribute('aria-label', t('write'));
        input.maxLength = s.state.MaxMessageLength;
        sendButton.title = t('send');
        sendButton.setAttribute('aria-label', t('send'));

        const visible = chat.loaded
            ? [...chat.messages.values()].filter(m => !m.Deleted).sort((a, b) => a.Id - b.Id)
            : [];
        // Ridisegna solo se qualcosa è cambiato, per non perdere la selezione del testo.
        const signature = JSON.stringify([chat.id, chat.loaded, chat.more, chat.error, locale(), 
            visible.map(m => m.SenderId === s.state.UserId ? [m.Id, receiptOf(chat, m)] : m.Id)]);
        if (signature === shownChat) return;

        const first = !shownChat || JSON.parse(shownChat)[0] !== chat.id || !JSON.parse(shownChat)[1];
        const fromBottom = messages.scrollHeight - messages.scrollTop;
        const stick = toBottom || first || fromBottom - messages.clientHeight < 60;
        shownChat = signature;

        const nodes = [];
        if (chat.error) {
            nodes.push(el('div', { className: 'note' }, t('loadError'), el('br'),
                el('button', { type: 'button', className: 'link', onclick: () => loadMessages(s, chat) }, t('retry'))));
        } else if (chat.more) {
            nodes.push(el('button', { type: 'button', className: 'link', onclick: () => loadMessages(s, chat) }, t('older')));
        }
        let day = null;
        for (const message of visible) {
            const mine = message.SenderId === s.state.UserId;
            const messageDay = dayOf(message.SentAt);
            if (messageDay !== day) {
                nodes.push(el('div', { className: 'day' }, messageDay));
                day = messageDay;
            }
            nodes.push(el('div', { className: 'msg' + (mine ? ' mine' : '') },
                el('div', { className: 'bubble' },
                    ...richText(message.Text),
                    el('span', { className: 'time' }, timeOf(message.SentAt), mine && tick(chat, message))),
                mine && iconButton('remove', t('remove'), event => removeMessage(event.currentTarget, message), 'del')));
        }
        if (chat.loaded && !chat.error && !visible.length && !chat.more) nodes.push(el('div', { className: 'note' }, t('empty')));
        messages.replaceChildren(...nodes);
        messages.scrollTop = stick ? messages.scrollHeight : messages.scrollHeight - fromBottom;
    }

    // --- Avvio -------------------------------------------------------------

    /** Durante la riproduzione la chat sparisce; i messaggi restano non letti e il testo scritto si conserva. */
    function updateVisibility() {
        const playing = isPlaying();
        if (playing && open) closePanel();
        if (playing) hideToast();
        root.hidden = playing || !!(session && session.tv);
    }

    function start() {
        document.body.append(host);
        window.addEventListener('hashchange', updateVisibility);
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) wake();
            if (!document.hidden && session && session.state) refresh(session).catch(() => {});
        });
        setInterval(() => {
            checkSession();
            updateVisibility();
        }, 500);
        // Presenze e letture fatte da altri dispositivi.
        setInterval(() => {
            if (!document.hidden && session && session.state) refresh(session).catch(() => {});
        }, 30000);
        checkSession();
    }

    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();
