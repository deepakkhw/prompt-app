(function () {
  'use strict';
  const C = window.Core;
  const VERSION = (document.currentScript.src.match(/[?&]v=([\w-]+)/) || [])[1] || 'unknown';
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  // Another page must not be able to show this one inside itself and trick clicks out of you.
  let refusal = window.top !== window.self && 'Open this app in its own tab.';
  try { localStorage.getItem('prompts.space'); } catch {
    refusal = 'This browser is blocking storage for this page, so the app cannot run. Allow site data, then reload.';
  }
  if (refusal) {
    document.body.classList.add('locked');
    $('main').textContent = refusal;
    return;
  }

  const dayText = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => dayText(new Date());
  // With the time, so several notes made on one day keep their order.
  const stamp = () => `${today()} ${new Date().toTimeString().slice(0, 8)}`;

  // "2027-01-31" the way this device writes dates. Anything else, such as a date typed on GitHub, is shown as it is.
  const niceDate = (text) => {
    const m = /^(\d{4})-(\d\d)-(\d\d)(?: \d\d:\d\d(?::\d\d)?)?$/.exec(text);
    return m ? new Date(m[1], m[2] - 1, m[3]).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : text;
  };

  // Builds elements. Text always goes in as text, never as HTML.
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((x) => x != null && x !== false));
    return el;
  }
  const button = (label, onclick, cls, extra) => h('button', { type: 'button', class: cls, onclick, ...extra }, label);

  // Line icons, drawn on a 24 by 24 grid.
  const ICONS = {
    home: 'M4 11.5 12 5l8 6.500V19a1 1 0 0 1-1 1h-4.500v-5.500h-5V20H5a1 1 0 0 1-1-1z',
    all: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
    recipe: 'M9.5 5C7.5 5 7 6 7 7.500v2C7 11 6.5 12 5 12c1.5 0 2 1 2 2.500v2C7 18 7.5 19 9.5 19M14.5 5c2 0 2.5 1 2.5 2.500v2c0 1.5.5 2.5 2 2.5-1.5 0-2 1-2 2.500v2c0 1.5-.5 2.5-2.5 2.5',
    case: 'M4.5 8.500h15V18a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1zM9 8.500V6.500a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4.5 13h15',
    note: 'M6 4.500h8.500L18 8v11.500H6zM9 10h6M9 13h6M9 16h3.5',
    book: 'M4.5 5.500H9a3 3 0 0 1 3 3V19a2.5 2.5 0 0 0-2.5-2h-5zM19.5 5.500H15a3 3 0 0 0-3 3V19a2.5 2.5 0 0 1 2.5-2h5z',
    solved: 'M6 12.5 10.5 17 18.5 8',
    search: 'M11 5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15.5 15.5 20 20',
    plus: 'M12 5.500v13M5.5 12h13',
    settings: 'M4 8h9M17.5 8H20M4 16h2.500M11 16h9M13 8a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0M6.5 16a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0',
    lock: 'M6 11h12v8.500H6zM8.5 11V8.500a3.5 3.5 0 0 1 7 0V11',
    sun: 'M12 8.500a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM12 3.500v1.500M12 19v1.500M3.5 12H5M19 12h1.500M6 6l1 1M17 17l1 1M6 18l1-1M17 7l1-1',
    moon: 'M19 14.500A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.500z',
    refresh: 'M19 12a7 7 0 1 1-2-4.900L19 9M19 4.500V9h-4.5',
    open: 'M8 16 16 8M9.5 8H16v6.5',
    help: 'M9 9.5a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.5M12 18v.1',
    back: 'M14.5 6 8.5 12l6 6',
    next: 'M9.5 6 15.5 12l-6 6',
    sticky: 'M5 5h14v9l-5 5H5zM19 14h-5v5',
    copy: 'M9 9h10v10H9zM15 9V5H5v10h4',
    pin: 'M9 4.500h6l-.8 6 3.300 3.500h-11L9.8 10.500zM12 14v6',
    archive: 'M4.5 5h15v4h-15zM6 9v10h12V9M10 12.500h4',
    restore: 'M4.5 9.500h9a5 5 0 0 1 0 10H9M8.5 5.500l-4 4 4 4',
    more: 'M5.5 12a.7.7 0 1 0 1.400 0 .7.7 0 1 0-1.400 0M11.300 12a.7.7 0 1 0 1.400 0 .7.7 0 1 0-1.400 0M17.100 12a.7.7 0 1 0 1.400 0 .7.7 0 1 0-1.400 0',
    eye: 'M3.5 12S6.5 6.500 12 6.500 20.5 12 20.5 12 17.5 17.500 12 17.500 3.5 12 3.5 12zM12 9.700a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600z',
    trash: 'M5 7.500h14M9.5 7.500V5h5v2.500M7 7.500l.8 12h8.400l.8-12',
  };
  function svg(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const el = document.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('class', 'svg');
    el.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(NS, 'path');
    line.setAttribute('d', ICONS[name]);
    el.append(line);
    return el;
  }

  // ---------- Theme: follows the device until you press the button ----------

  const THEME = 'prompts.theme';
  const deviceDark = window.matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (localStorage.getItem(THEME) || (deviceDark.matches ? 'dark' : 'light')) === 'dark';
  function applyTheme() {
    document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = isDark() ? '#19161c' : '#e9e7e9'; });
    const b = document.querySelector('.theme');
    if (!b) return;
    b.replaceChildren(svg(isDark() ? 'sun' : 'moon'));
    b.title = `${isDark() ? 'Light' : 'Dark'} theme (shortcut: T)`;
    b.setAttribute('aria-label', `Switch to ${isDark() ? 'light' : 'dark'} theme`);
  }
  function flipTheme() {
    const next = isDark() ? 'light' : 'dark';
    // Choosing what the device already uses goes back to following it.
    if ((next === 'dark') === deviceDark.matches) localStorage.removeItem(THEME);
    else localStorage.setItem(THEME, next);
    applyTheme();
  }
  deviceDark.addEventListener('change', applyTheme);
  applyTheme();

  let toastTimer;
  function toast(text) {
    $('toast').textContent = text;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), Math.max(2500, text.length * 60));
  }

  // choices: [[label, value, class]]. Escape gives null. A second question waits for the first.
  let asking = Promise.resolve();
  function ask(title, content, choices) {
    asking = asking.then(() => new Promise((done) => {
      const d = $('ask');
      let answer = null;
      d.replaceChildren(h('div', { class: 'stack' },
        h('h2', {}, title), typeof content === 'string' ? h('p', {}, content) : content,
        h('div', { class: choices.length > 2 ? 'row many' : 'row' }, choices.map(([label, value, cls]) =>
          button(label, () => { answer = value; d.close(); }, cls)))));
      d.addEventListener('close', () => done(answer), { once: true });
      d.showModal();
    }));
    return asking;
  }

  // ---------- What this browser stores, encrypted when the lock is on ----------

  const LOCK = 'prompts.lock';
  const IDLE_MINUTES = 30;
  const lockRecord = () => localStorage.getItem(LOCK);
  let lockRaw = lockRecord(); // the lock this tab was opened with
  let key = null;
  let ready = false;
  let writing = Promise.resolve();

  // One storage job at a time, so an older write can't land after a newer one.
  function inOrder(job) {
    const run = writing.then(job);
    writing = run.catch(() => {});
    return run;
  }

  const pack = async (name, value) =>
    JSON.stringify(key ? await C.seal(key, JSON.stringify(value), name) : value);

  const isNotes = (v) => Array.isArray(v.items) && !!v.usage;
  const isDraft = (v) => Array.isArray(v.fields);

  async function unpack(store, name, valid) {
    const raw = store.getItem(name);
    if (!raw) return null;
    try {
      let value = JSON.parse(raw);
      if (value.sealed) {
        if (!key) return null;
        value = JSON.parse(await C.unseal(key, value, name));
      } else if (key && store === localStorage) return null; // with the lock on, this didn't come from the app
      if (!valid(value)) throw new Error('unexpected shape');
      return value;
    } catch {
      toast("Some saved data in this browser couldn't be read. Reconnect GitHub to download it again.");
      return null;
    }
  }

  // Encrypts everything again under a new lock, or removes the lock when `next` is null.
  function changeLock(next) {
    return inOrder(async () => {
      if (lockRecord() !== lockRaw) throw new Error('The lock was changed in another tab. Reload this page first.');
      const oldKey = key;
      const undo = [];
      key = next && next.key;
      try {
        const writes = [];
        for (const s of Object.values(spaces)) {
          if (s.conn) writes.push([s.connStore, s.CONN, await pack(s.CONN, s.conn)]);
          if (s.draft) writes.push([s.connStore, s.DRAFT, await pack(s.DRAFT, s.draft)]);
          writes.push([localStorage, s.LOCAL, await pack(s.LOCAL, s.local)]);
        }
        writes.push([localStorage, LOCK, next && JSON.stringify(next.record)]);
        for (const [store, name, value] of writes) {
          undo.push([store, name, store.getItem(name)]);
          if (value == null) store.removeItem(name); else store.setItem(name, value);
        }
        lockRaw = lockRecord();
      } catch (e) {
        key = oldKey;
        for (const [store, name, value] of undo.reverse()) {
          if (value == null) store.removeItem(name); else store.setItem(name, value);
        }
        throw new Error("The lock couldn't be changed because this browser's storage is full or blocked.");
      }
    });
  }

  // Hides everything at once, then finishes saving. An unsaved edit is kept as an encrypted draft.
  let locking = false;
  const LOCK_ALL = 'prompts.locknow';
  async function lockNow(everywhere) {
    if (!key || locking) return;
    locking = true;
    if (everywhere) localStorage.setItem(LOCK_ALL, String(Date.now())); // other tabs see this and lock too
    if (view.flush && isDirty() && !(await view.flush())) {
      locking = false;
      toast("Not locked: your draft couldn't be stored. Save or discard it first.");
      return;
    }
    ready = false;
    isDirty = () => false;
    view = { name: 'home' };
    document.body.classList.add('locked');
    $('main').replaceChildren();
    ['top', 'list', 'listname', 'filters', 'tabs', 'toast'].forEach((id) => $(id).replaceChildren());
    $('q').value = '';
    if ($('ask').open) $('ask').close();
    $('ask').replaceChildren();
    await Promise.race([Promise.all([...Object.values(spaces).map((s) => sendLate(s)), ...Object.values(spaces).map((s) => s.queue), writing]), sleep(10000)]);
    await writing;
    location.reload(); // the key exists only in memory, so this forgets it
  }

  // ---------- Spaces: personal and official never share storage ----------

  const NAMES = { personal: 'Personal', official: 'Official' };

  function makeSpace(id) {
    const LOCAL = `prompts.${id}.local`;
    const CONN = `prompts.${id}.github`;
    const DRAFT = `prompts.${id}.draft`;
    const s = {
      id, LOCAL, CONN, DRAFT, draft: null, status: '', bad: false, conn: null, connStore: null, local: null, queue: Promise.resolve(),

      async load() {
        s.connStore = sessionStorage.getItem(CONN) ? sessionStorage : localStorage;
        s.conn = await unpack(s.connStore, CONN, isNotes);
        s.draft = await unpack(s.connStore, DRAFT, isDraft);
        s.local = await unpack(localStorage, LOCAL, isNotes);
        if (!s.local) {
          s.local = {
            usage: {},
            items: window.STARTERS.map(({ path, note }) => ({
              path, sha: null, text: C.writeNote({ ...note, created: today(), updated: today() }),
            })),
          };
        }
      },
      get data() { return s.conn || s.local; },
      get items() { return s.data.items.filter((i) => i.path !== C.NAMES_FILE); },
      store() {
        return inOrder(async () => {
          const { conn, connStore } = s;
          const connText = conn && await pack(CONN, conn);
          const localText = await pack(LOCAL, s.local);
          if (lockRecord() !== lockRaw) {
            toast('The lock was changed in another tab. Reload this page before making changes.');
            return false;
          }
          try {
            if (conn && s.conn === conn) connStore.setItem(CONN, connText); // unless disconnected meanwhile
            localStorage.setItem(LOCAL, localText);
            return true;
          } catch {
            toast("This browser's storage is full or blocked, so the latest change isn't kept on this device.");
            return false;
          }
        });
      },
      storeDraft() {
        return inOrder(async () => {
          const text = s.draft && await pack(DRAFT, s.draft);
          if (lockRecord() !== lockRaw) return false;
          try {
            if (text) s.connStore.setItem(DRAFT, text);
            else [localStorage, sessionStorage].forEach((store) => store.removeItem(DRAFT));
            return true;
          } catch { return false; }
        });
      },
      connect(conn, remember) {
        localStorage.removeItem(CONN);
        sessionStorage.removeItem(CONN);
        s.connStore = remember ? localStorage : sessionStorage;
        s.checked = 0;
        s.conn = conn;
        s.store();
      },
      disconnect() {
        localStorage.removeItem(CONN);
        sessionStorage.removeItem(CONN);
        s.connStore = localStorage;
        s.conn = null;
        s.draft = null;
        s.storeDraft();
        s.status = '';
        s.bad = false;
      },
      client() { return new C.GitHub(s.conn); },
      // One GitHub action at a time, so a refresh can't undo a save.
      enqueue(job) {
        const run = s.queue.then(job);
        s.queue = run.catch(() => {});
        return run;
      },
      // Every upload goes through here, and only to a repo that is private right now.
      async send(path, text, sha, message) {
        const conn = s.conn;
        if (!conn) throw new C.GitHubError('other', 'This space was disconnected.');
        const client = new C.GitHub(conn);
        if (!(Date.now() - s.checked < 30000)) {
          conn.exposed = !(await client.repo()).private;
          s.checked = conn.exposed ? 0 : Date.now();
        }
        if (conn.exposed) {
          setStatus(s, 'Repo is public', true);
          throw new C.GitHubError('public', 'This repo is public, so anyone could read it. Make it private on GitHub, then press Refresh.');
        }
        const item = await client.put(path, text, sha, message);
        if (s.conn !== conn) throw new C.GitHubError('other', 'The connection changed while saving. Check the note and save again.');
        return item;
      },
      put(item) {
        const items = s.data.items.filter((i) => i.path !== item.path);
        items.push(item);
        s.data.items = items;
        return s.store();
      },
      drop(path) {
        s.data.items = s.data.items.filter((i) => i.path !== path);
        delete s.data.usage[path];
        return s.store();
      },
      find(path) { return s.data.items.find((i) => i.path === path); },
      // Keeps a small change here at once and uploads it a moment later. A "late" item still has to go up:
      // it is stored with the rest, so closing the app or losing the connection doesn't lose it.
      change(path, text) {
        const sha = s.find(path)?.sha || null;
        if (!s.conn) return s.put({ path, sha, text });
        clearTimeout(s.timer);
        s.timer = setTimeout(sendLate, 2500, s);
        return s.put({ path, sha, text, late: true });
      },
      late() { return s.conn ? s.conn.items.filter((i) => i.late) : []; },
      // Our own uploads give a file a new version. This finds the current one from the one a page was opened with.
      moved: new Map(),
      latest(path, sha) {
        for (let next; s.find(path) && (next = s.moved.get(`${path} ${sha}`)); sha = next);
        return sha;
      },
      used(path) {
        const u = s.data.usage[path] || { count: 0 };
        s.data.usage[path] = { count: u.count + 1, last: Date.now() };
        s.store();
      },
      // Notes made before connecting, without the untouched example case.
      waiting() {
        if (!s.conn) return [];
        return s.local.items.filter((i) => {
          const note = noteOf(i);
          if (note.extra.includes('sample: true')) return false;
          const there = s.find(i.path);
          if (!there) return true;
          if (i.path === C.NAMES_FILE) return false; // the color names already on GitHub win
          const starter = window.STARTERS.find((x) => x.path === i.path);
          return note.body !== noteOf(there).body && !(starter && starter.note.body === note.body);
        });
      },
    };
    return s;
  }

  const parsed = new WeakMap();
  function noteOf(item) {
    if (!parsed.has(item)) parsed.set(item, C.parseNote(item.text, item.path));
    return parsed.get(item);
  }

  // Only notes go to the archive.
  const isOld = (item) => C.kindOf(item.path) === 'note' && C.isArchived(noteOf(item), today());

  const spaces = { personal: makeSpace('personal'), official: makeSpace('official') };
  let space = localStorage.getItem('prompts.space') === 'official' ? spaces.official : spaces.personal;
  let filter = 'all';
  let tag = ''; // narrows the list: a tag, 'is:open' / 'is:solved' for cases, or 'in:' and a book
  let place = { name: 'home' }; // the dashboard, the list or the Playbook: where Back leads
  let view = place;
  let isDirty = () => false;
  const isTop = () => ['list', 'shelf', 'wall'].includes(view.name);

  async function mayLeave() {
    if (!isDirty()) return true;
    return (await ask('Discard your changes?', "You have changes that aren't saved.",
      [['Keep editing', null, 'primary'], ['Discard', true, 'danger']])) === true;
  }

  // The browser's Back button goes up one level instead of leaving the app.
  let pushed = false;
  let leaving = false; // the app itself went back; that event can arrive after the next page was opened
  window.addEventListener('popstate', async () => {
    if (leaving) {
      leaving = false;
      if (pushed) history.pushState(null, '');
      return;
    }
    if (!pushed || !ready) return;
    pushed = false;
    if (!(await go(isTop() ? { name: 'home' } : place))) { pushed = true; history.pushState(null, ''); }
  });

  async function go(next, { force } = {}) {
    if (!force && !(await mayLeave())) return false;
    view.drop?.();
    isDirty = () => false;
    // Opening something from the dashboard shows its own kind in the list beside it.
    // So does a page made from a case, which belongs to another list.
    const itsKind = next.path ? C.kindOf(next.path) : C.BOOKS[next.kind] ? 'book' : next.kind;
    if ((next.name === 'note' || next.name === 'edit') && (['home', 'settings', 'library', 'shelf', 'wall'].includes(view.name) || (filter !== 'all' && filter !== itsKind))) {
      filter = itsKind;
      tag = '';
      $('q').value = '';
      if (itsKind === 'note' && place.name === 'list' && !asList()) place = { name: 'wall' };
    }
    if (next.name === 'wall') { filter = 'note'; tag = ''; $('q').value = ''; }
    if (['home', 'list', 'shelf', 'wall'].includes(next.name)) place = next;
    view = next;
    document.body.dataset.view = next.name;
    // With stickies on, a note opens by itself. The list beside it is for when I came from the list.
    document.body.classList.toggle('alone', (next.name === 'note' || next.name === 'edit') && itsKind === 'note' && place.name !== 'list' && !asList());
    const reading = next.name !== 'home';
    if (reading && !pushed) { pushed = true; history.pushState(null, ''); }
    else if (!reading && pushed) { pushed = false; leaving = true; history.back(); }
    renderList();
    renderMain();
    $('main').scrollTop = 0;
    return true;
  }

  // Opens the list on one kind, optionally narrowed to a tag or ready for typing.
  async function browse(kind, { only = '', search, q = '' } = {}) {
    if (!(await go({ name: 'list' }))) return;
    filter = kind;
    tag = only;
    $('q').value = q;
    renderList();
    renderMain();
    $('list').scrollTop = 0;
    if (search) $('q').focus();
  }

  // ---------- Sync ----------

  function setStatus(s, text, bad) {
    s.status = text;
    s.bad = !!bad;
    if (s === space) showSync();
  }

  const SYNCED = 'Synced with GitHub';
  function syncText(s) {
    if (!s.conn) return 'Demo: saved only in this browser';
    const when = s.conn.synced ? C.ago(s.conn.synced) : '';
    if (!s.status || s.status === SYNCED) return when ? `Synced ${when}` : 'Connected to GitHub';
    return s.bad && when ? `${s.status}. Last synced ${when}` : s.status;
  }
  // Only the text changes, so a click in progress on the top bar isn't lost.
  function showSync() {
    const el = $('sync');
    if (!el) return;
    const text = syncText(space);
    if (el.textContent !== text) el.textContent = text;
    el.className = space.bad ? 'bad' : '';
    el.title = space.conn?.synced ? `Last synced: ${new Date(space.conn.synced).toLocaleString()}` : '';
  }
  setInterval(() => {
    if (!ready || document.hidden) return;
    showSync();
    syncIfOld();
  }, 1000);
  // Checks GitHub every 5 minutes while the app is on screen, or 1 minute after a failed try.
  function syncIfOld() {
    const s = space;
    if (!s.conn || s.syncing || Date.now() - Math.max(s.conn.synced || 0, (s.tried || 0) - 240000) < 300000) return;
    sync(s, true);
  }

  // Redraws an open note only if it really changed.
  function refreshNote() {
    if (view.repaint) view.repaint();
    else if (isTop() || (view.name === 'note' && view.item?.text !== space.find(view.path)?.text)) renderMain();
  }

  async function sync(s, quiet) {
    if (!s.conn) return;
    s.syncing = true;
    s.tried = Date.now();
    setStatus(s, 'Checking GitHub...');
    await s.enqueue(async () => {
      const conn = s.conn;
      if (!conn) return;
      try {
        const info = await s.client().repo();
        conn.exposed = !info.private;
        s.checked = conn.exposed ? 0 : Date.now();
        if (conn.exposed) throw new C.GitHubError('public', `${conn.owner}/${conn.repo} is now public, so anyone can read your notes. Saving is stopped. Make the repo private on GitHub, then press Refresh.`);
        conn.branch = info.default_branch;
        const unsent = await sendNow(s);
        const items = await s.client().pull(conn.items);
        if (s.conn !== conn) { setStatus(s, s.conn ? 'Synced with GitHub' : ''); return; } // replaced meanwhile
        // Keep unchanged objects, so an open note isn't redrawn while you fill it in.
        const old = new Map(conn.items.map((i) => [i.path, i]));
        const same = items.length === old.size && items.every((i) => old.get(i.path)?.sha === i.sha);
        const late = s.late();
        conn.items = items.map((i) => (old.get(i.path)?.sha === i.sha ? old.get(i.path) : i));
        const lost = keepNew(s, late);
        conn.synced = Date.now();
        s.store();
        setStatus(s, ...(unsent && s.late().length ? ['Some changes are not on GitHub yet', true] : [SYNCED]));
        if (lost) toast(`"${lost}" was changed on another device, so that version is shown now. Make your last change again.`);
        else if (unsent && !quiet) toast(unsent.message);
        else if (!quiet) toast('Up to date');
        if (s === space && ready && !same) { renderList(); refreshNote(); }
      } catch (e) {
        setStatus(s, { network: 'Offline: showing saved copy', public: 'Repo is public' }[e.kind] || 'Sync failed', true);
        if (!quiet || e.kind === 'auth' || e.kind === 'public') toast(e.message);
      }
    });
    s.syncing = false;
  }

  // Uploads the small changes that are waiting. Runs inside the queue. Returns the first error, if any.
  async function sendNow(s) {
    for (const item of s.late()) {
      if (s.find(item.path) !== item) continue; // changed again meanwhile; the next round has it
      try {
        const sent = await s.send(item.path, item.text, item.sha, `${item.sha ? 'Update' : 'Add'} ${noteOf(item).title}`);
        s.moved.delete(`${item.path} ${sent.sha}`);
        s.moved.set(`${item.path} ${item.sha}`, sent.sha);
        const now = s.find(item.path);
        if (now) s.put(now === item ? sent : { ...now, sha: sent.sha });
      } catch (e) { return e; }
    }
    return null;
  }

  async function sendLate(s) {
    clearTimeout(s.timer);
    if (!s.late().length) return;
    const error = await s.enqueue(() => sendNow(s));
    if (!s.conn) return;
    if (!error) { s.conn.synced = Date.now(); setStatus(s, SYNCED); return; }
    if (error.kind === 'conflict' || error.kind === 'missing') { await sync(s, true); return; } // takes in the other device's version
    setStatus(s, error.kind === 'network' ? 'Offline: changes are waiting' : 'Some changes are not on GitHub yet', true);
    if (error.kind !== 'network') toast(error.message);
  }

  // After a download: new notes still waiting stay, under another name if theirs was taken.
  // Returns the title of a changed note that was replaced by a newer version, if any.
  function keepNew(s, late) {
    let lost = '';
    for (const item of late) {
      const there = s.find(item.path);
      if (there && (there === item || there.text === item.text)) continue;
      if (item.sha || item.path === C.NAMES_FILE) {
        if (!item.sha && !there) s.conn.items.push(item);
        else lost = lost || noteOf(item).title;
        continue;
      }
      s.conn.items.push(there ? { ...item, path: C.newPath(C.homeOf(item.path), noteOf(item).title, s.items.map((i) => i.path)) } : item);
      if (there) s.timer = setTimeout(sendLate, 1000, s);
    }
    return lost;
  }

  // Returns the saved item, or null if it wasn't saved (the editor then stays open).
  async function save(s, path, baseSha, text, message) {
    if (!s.conn) {
      const item = { path, sha: null, text };
      return (await s.put(item)) ? item : null;
    }
    try {
      return await s.enqueue(async () => {
        baseSha = s.latest(path, baseSha);
        const item = await s.send(path, text, baseSha, message);
        s.conn.synced = Date.now();
        s.put(item);
        setStatus(s, 'Synced with GitHub');
        return item;
      });
    } catch (e) {
      if (e.kind !== 'conflict' && !(e.kind === 'missing' && baseSha)) { toast(`Not saved. ${e.message}`); return null; }
      let theirs;
      try { theirs = await s.client().file(path); } catch (e2) { toast(`Not saved. ${e2.message}`); return null; }
      if (theirs && theirs.text === text) { s.put(theirs); return theirs; } // an earlier try did get through
      if ((theirs ? theirs.sha : null) === baseSha) { toast(`Not saved. ${e.message}`); return null; }

      const title = C.parseNote(text, path).title;
      const gone = baseSha && !theirs;
      const choice = await ask(gone ? 'This note was deleted on another device' : 'This note changed on another device',
        gone ? 'You can save your version as a new note, or go back to the editor.'
          : 'Saving over it would replace the other changes. Saving a copy keeps both versions.',
        [['Save mine as a copy', 'copy', 'primary'], !gone && ['Replace with mine', 'mine', 'danger'], ['Back to editing', null]].filter(Boolean));
      if (choice === 'mine') return save(s, path, theirs.sha, text, message);
      if (choice === 'copy') {
        await sync(s, true);
        const note = C.parseNote(text, path);
        const copyTitle = gone ? title : `${title} (copy)`;
        const taken = [...s.items.map((i) => i.path), ...(theirs ? [path] : [])];
        return save(s, C.newPath(C.homeOf(path), copyTitle, taken), null,
          C.writeNote({ ...note, title: copyTitle }), `Add ${copyTitle}`);
      }
      return null;
    }
  }

  async function uploadWaiting(s) {
    const list = s.waiting();
    let sent = 0;
    for (const item of list) {
      setStatus(s, `Uploading ${sent + 1} of ${list.length}...`);
      const same = s.find(item.path);
      if (!same || same.text !== item.text) {
        const note = noteOf(item);
        const path = same ? C.newPath(C.homeOf(item.path), note.title, s.items.map((i) => i.path)) : item.path;
        try {
          await s.enqueue(async () => s.put(await s.send(path, item.text, null, `Add ${note.title}`)));
        } catch (e) {
          setStatus(s, 'Upload stopped', true);
          toast(`Uploaded ${sent} of ${list.length}. ${e.message} The rest are still on this device; upload them from Settings.`);
          return false;
        }
      }
      sent++;
      s.local.items = s.local.items.filter((i) => i !== item);
      s.store();
    }
    setStatus(s, 'Synced with GitHub');
    return true;
  }

  // ---------- Copying ----------

  async function copy(text, done) {
    const found = C.findSecrets(text);
    if (found.length) {
      const ok = await ask('This may contain a secret', `It looks like it includes ${found.join(' and ')}. Remove it before pasting this into an AI.`,
        [["Don't copy", null, 'primary'], ['Copy anyway', true]]);
      if (!ok) return false;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = h('textarea', { value: text });
      document.body.append(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      if (!ok) { toast('The browser blocked copying. Select the text and press Ctrl+C.'); return false; }
    }
    toast(done);
    return true;
  }

  // ---------- Top bar and list ----------

  const KINDS = { recipe: 'Recipes', case: 'Cases', note: 'Notes', book: 'Playbook' };
  const BOOK = Object.fromEntries(window.PLAYBOOK.map((b) => [b.id, b]));
  const NAV = [['home', 'Home'], ['all', 'Everything'], ...Object.entries(KINDS)];
  const round = (name, label, onclick, hint, cls = '') =>
    button([svg(name), h('span', { class: 'label' }, label)], onclick, `round ${cls}`, { 'aria-label': label, title: hint || label });

  function renderTop() {
    document.body.dataset.space = space.id;
    $('top').replaceChildren(
      button([h('span', { class: 'orb' }), h('span', { class: 'brand' }, 'Prompts')], () => go({ name: 'home' }), 'name', { 'aria-label': 'Home' }),
      h('div', { class: 'switch', role: 'group', 'aria-label': 'Space' }, Object.values(spaces).map((s) =>
        button(NAMES[s.id], () => switchTo(s), '', { 'aria-pressed': String(s === space) }))),
      button([svg('plus'), h('span', { class: 'label' }, 'New')], create, 'primary create', { 'aria-label': 'New' }),
      h('nav', { id: 'nav', 'aria-label': 'Sections' }),
      h('div', { class: 'foot' },
        h('span', { id: 'sync' }),
        space.conn && round('refresh', 'Refresh', () => sync(space), 'Refresh from GitHub (shortcut: S)'),
        key && round('lock', 'Lock', () => lockNow(true), 'Lock (shortcut: L)'),
        round(isDark() ? 'sun' : 'moon', 'Theme', flipTheme, '', 'theme'),
        round('help', 'Keyboard shortcuts', showShortcuts, 'Keyboard shortcuts (?)', 'keys'),
        round('settings', space.conn ? 'Settings' : 'Connect GitHub', () => go({ name: 'settings' }), '', 'gear')));
    renderNav();
    applyTheme();
    showSync();
  }

  // The side menu, and the same places as tabs at the bottom of a phone.
  function renderNav() {
    const nav = $('nav');
    if (!nav) return;
    const now = view.name === 'home' ? 'home' : view.name === 'settings' ? '' : view.name === 'library' ? 'recipe' : view.name === 'shelf' ? 'book' : filter;
    const shown = space.items.filter((i) => !isOld(i));
    const counts = { all: shown.length };
    for (const i of shown) counts[C.kindOf(i.path)] = (counts[C.kindOf(i.path)] || 0) + 1;
    const open = (id) => () => (id === 'home' ? go({ name: 'home' }) : id === 'book' ? go({ name: 'shelf' }) : id === 'note' ? openNotes() : browse(id));
    const link = (where) => ([id, label]) => button(
      [svg(id), h('span', { class: 'label' }, label), id !== 'home' && h('span', { class: 'count' }, String(counts[id] || 0))].filter(Boolean),
      open(id), '', { 'aria-current': now === id ? 'page' : null, 'data-k': `${where}-${id}` });
    nav.replaceChildren(...NAV.map(link('nav')));
    const tabs = NAV.filter(([id]) => id !== 'all').map(link('tab'));
    tabs.splice(2, 0, button([svg('plus')], create, 'primary create', { 'aria-label': 'New', 'data-k': 'tab-new' }));
    $('tabs').replaceChildren(...tabs);
  }

  // One button for every kind, each explained, so nobody has to know the difference beforehand.
  async function create() {
    const option = (kind, title, text) => [[svg(kind), h('span', {}, h('strong', {}, title), h('small', {}, text))], kind, 'option'];
    const kind = await ask('What would you like to add?', h('span', { class: 'sr' }, 'Choose one'), [
      option('sticky', 'Quick sticky', 'A short note. Just type, no title needed'),
      option('note', 'Note', 'Something longer I want to remember'),
      option('case', 'Case', 'A problem I am working on'),
      option('recipe', 'Recipe', 'A prompt I use again, with blanks to fill in'),
      option('book', 'Playbook page', 'Something I know: a command, runbook, decision or lesson'),
      option('all', 'Expert template', 'A ready prompt where the AI acts as a specialist'),
      ['Cancel', null]]);
    if (kind === 'book') createPage();
    else if (kind === 'sticky') quickSticky();
    else if (kind) go(kind === 'all' ? { name: 'library' } : { name: 'edit', kind });
  }

  async function createPage() {
    const id = await ask('Which book does it go in?', h('span', { class: 'sr' }, 'Choose one'), [
      ...window.PLAYBOOK.map((b) => [[h('span', { class: `swatch b-${b.id}` }), h('span', {}, h('strong', {}, b.title), h('small', {}, b.about))], b.id, 'option']),
      ['Cancel', null]]);
    if (id) newPage(id);
  }

  // Opens the editor with the book's outline already filled in.
  const newPage = (id, from = {}) => go({ name: 'edit', kind: id, from: {
    title: id === 'about' && !pagesOf(id).length ? 'About me' : '', tags: [], aliases: [], extra: [], status: '', ...from, body: BOOK[id].outline } });
  const pagesOf = (id) => C.search(space.items.filter((i) => C.bookOf(i.path) === id).map((i) => ({ path: i.path, note: noteOf(i) })), '', space.data.usage);

  async function switchTo(s) {
    if (s === space || !(await go({ name: place.name }))) return;
    space = s;
    tag = '';
    localStorage.setItem('prompts.space', s.id);
    $('q').value = '';
    renderTop();
    renderList();
    renderMain();
    resumeDraft();
    sync(s, true);
  }

  function resumeDraft() {
    const d = space.draft;
    if (!d) return;
    go({ name: 'edit', draft: d, path: d.path, kind: d.kind, handoff: d.handoff });
    toast('Here is the draft you had not saved.');
  }

  function icon(path, note) {
    const kind = C.kindOf(path);
    const solved = kind === 'case' && note.status === 'solved';
    const color = kind === 'note' && colorOf(note);
    return h('span', { class: `kind k-${solved ? 'solved' : kind} b-${C.bookOf(path)}${color ? ` c-${color}` : ''}` }, svg(solved ? 'solved' : kind));
  }

  function entry({ path, note }, extra, query = $('q').value) {
    const named = ['case', 'book'].includes(C.kindOf(path));
    const kind = { recipe: 'Recipe', note: 'Note', book: BOOK[C.bookOf(path)]?.title || 'Playbook', case: note.status === 'solved' ? 'Solved case' : 'Open case' }[C.kindOf(path)];
    return button([
      icon(path, note),
      h('span', { class: 'words' }, h('strong', {}, note.title),
        h('span', { class: 'preview' }, C.preview(note, query)),
        h('span', { class: 'chips' }, h('span', { class: named ? `kindname k-${C.kindOf(path)}` : 'sr' }, kind), C.kindOf(path) === 'note' && C.isArchived(note, today()) && h('span', { class: 'chip' }, 'Archived'), note.date && h('span', { class: 'chip' }, niceDate(note.date)), note.tags.map((t) => h('span', { class: 'chip' }, t)))),
      note.favorite && h('span', { class: 'star', role: 'img', 'aria-label': 'Favorite' }, '\u2605'),
    ].filter(Boolean), () => go({ name: 'note', path }), 'entry', extra);
  }

  // "You've seen this before": earlier cases and notes that share telling words with what you type.
  // They open in place, so nothing you are writing is lost.
  function seenBefore(s, ownPath) {
    const el = h('section', { class: 'seen', 'aria-live': 'polite', hidden: true });
    let timer;
    let shown = '';
    // Every lesson has the same headings, so those say nothing about what it is about.
    const fixed = new Set(window.PLAYBOOK.flatMap((b) => b.outline.split('\n')));
    const look = (typed) => {
      const text = typed.split('\n').filter((l) => !fixed.has(l.trim())).join('\n');
      const pool = s.items.filter((i) => i.path !== ownPath && C.kindOf(i.path) !== 'recipe' && C.bookOf(i.path) !== 'about').map((i) => ({ path: i.path, note: noteOf(i) }));
      const found = C.similar(pool, text);
      const now = JSON.stringify(found.map((e) => [e.path, e.shared]));
      if (now === shown) return; // leave an opened one alone while you type
      shown = now;
      el.hidden = !found.length;
      el.replaceChildren(h('h2', {}, "I've seen this before"), h('div', { class: 'group' }, found.map((e) => h('details', {},
        h('summary', {}, icon(e.path, e.note), h('span', { class: 'words' }, h('strong', {}, e.note.title),
          h('span', { class: 'preview' }, `${e.note.status === 'solved' ? 'Solved. ' : ''}Also mentions ${e.shared.slice(0, 4).join(', ')}`))),
        rich(C.latestHandoff(e.note.body))))));
    };
    return { el, look, soon: (text) => { clearTimeout(timer); timer = setTimeout(look, 400, text); } };
  }

  function results() {
    const entries = space.items
      .filter((i) => filter === 'all' || C.kindOf(i.path) === filter)
      .filter((i) => (tag === 'is:archived' ? isOld(i) : $('q').value.trim() || !isOld(i))) // a search finds archived notes too
      .map((item) => ({ path: item.path, note: noteOf(item) }))
      .filter((e) => !tag || (tag.startsWith('in:') ? C.bookOf(e.path) === tag.slice(3) : tag === 'is:archived' ? true : tag.startsWith('is:') ? (e.note.status === 'solved') === (tag === 'is:solved') : e.note.tags.includes(tag)));
    return C.search(entries, $('q').value, space.data.usage);
  }

  // Long lists are shown in pages. Search and filters still look at everything.
  const PAGE = 50;
  const pagesIn = (total) => Math.max(1, Math.ceil(total / PAGE));
  function pager(total, at, pick) {
    if (total <= PAGE) return null;
    const turn = (to, name, label) => button([svg(name)], () => pick(to), 'round', { 'aria-label': label, title: label, disabled: to < 0 || to >= pagesIn(total), 'data-k': `page-${name}` });
    return h('div', { class: 'pager', role: 'group', 'aria-label': 'Pages' }, turn(at - 1, 'back', 'Previous page'),
      h('span', { 'aria-live': 'polite' }, `${at * PAGE + 1}\u2013${Math.min(total, (at + 1) * PAGE)} of ${total}`),
      turn(at + 1, 'next', 'Next page'));
  }
  const foot = h('div', { id: 'pager' });
  $('side').append(foot);
  let page = 0;
  let pagedFor = ''; // what the pages belong to: a new search starts at page 1
  let pagedPath;
  function turnTo(to) {
    page = to;
    renderList();
    $('list').scrollTop = 0;
  }

  function renderList() {
    const focused = document.activeElement?.dataset.k;
    renderNav();
    // Quick filters: the most used tags of this kind, and open or solved for cases.
    const inKind = space.items.filter((i) => filter === 'all' || C.kindOf(i.path) === filter);
    const hasOld = filter === 'note' && inKind.some(isOld);
    const mine = inKind.filter((i) => !isOld(i)).map(noteOf);
    const often = new Map();
    mine.forEach((n) => new Set(n.tags).forEach((t) => often.set(t, (often.get(t) || 0) + 1)));
    const tags = [...often].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([t]) => t);
    if (tag && !/^i[sn]:/.test(tag) && !tags.includes(tag)) tags.unshift(tag);
    const pills = [['', 'All'], ...(filter === 'case' ? [['is:open', 'Open'], ['is:solved', 'Solved']] : []),
      ...(filter === 'book' ? window.PLAYBOOK.filter((b) => pagesOf(b.id).length).map((b) => [`in:${b.id}`, b.title]) : []), ...tags.map((t) => [t, t]), ...(hasOld ? [['is:archived', 'Archive']] : [])];
    $('listname').replaceChildren(h('h2', {}, KINDS[filter] || 'Everything'), filter === 'note' ? viewSwitch('list') : '',
      filter === 'all' ? round('plus', 'New', create) : filter === 'book' ? round('plus', 'New page', createPage) : round('plus', `New ${filter}`, () => go({ name: 'edit', kind: filter })));
    $('q').placeholder = filter === 'all' ? 'Search everything' : `Search ${KINDS[filter].toLowerCase()}`;
    $('filters').hidden = pills.length < 3 && !hasOld;
    const across = $('filters').scrollLeft;
    $('filters').replaceChildren(...pills.map(([id, label]) =>
      button(label, () => { tag = id; renderList(); }, '', { 'aria-pressed': String(tag === id), 'data-k': `pill-${id}` })));
    $('filters').scrollLeft = across;
    const rows = results();
    const now = JSON.stringify([space.id, filter, tag, $('q').value]);
    if (now !== pagedFor) page = 0;
    const open = rows.findIndex((r) => r.path === view.path);
    if (view.path !== pagedPath && open >= 0) page = Math.floor(open / PAGE); // the page with the note just opened
    pagedFor = now;
    pagedPath = view.path;
    page = Math.min(page, pagesIn(rows.length) - 1);
    foot.replaceChildren(pager(rows.length, page, turnTo) || '');
    const none = () => h('li', { class: 'none' },
      h('p', {}, $('q').value || tag ? 'Nothing matches here.' : 'Nothing here yet.'),
      ($('q').value || tag) && (filter !== 'all' || tag) && button('Search everything', () => { filter = 'all'; tag = ''; renderList(); $('q').focus(); }));
    $('list').replaceChildren(...(rows.length ? rows.slice(page * PAGE, (page + 1) * PAGE).map((row) =>
      h('li', {}, entry(row, { 'aria-current': String(view.path === row.path), 'data-k': row.path }))) : [none()]));
    // Redrawing replaces the buttons, so give the keyboard its place back.
    if (focused) [...document.querySelectorAll('[data-k]')].find((b) => b.dataset.k === focused)?.focus();
  }

  // ---------- Formatted text ----------

  // Shows simple Markdown by building elements, so text in a note can never run as HTML.
  const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\[\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()\[\]`"']*[^\s<>()\[\]`"'.,;:!?])/;
  function inline(text) {
    const link = (label, href) => h('a', { href, title: href, target: '_blank', rel: 'noopener noreferrer' }, label);
    return text.split(INLINE).filter(Boolean).map((part) => {
      if (/^`[^`]+`$/.test(part)) return h('code', {}, part.slice(1, -1));
      if (/^\*\*[^*]+\*\*$/.test(part)) return h('strong', {}, part.slice(2, -2));
      const named = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (named) return link(named[1], named[2]);
      return /^https?:\/\/\S+$/.test(part) ? link(part, part) : part;
    });
  }

  const ITEM = /^(\s*)(?:[-*+]|(\d+[.)]))\s+(.*)$/;
  // With onTick, task boxes can be pressed; it gets the number of the box, counted from the top.
  function rich(text, onTick, id) {
    const out = h('div', { class: 'note rich' });
    let boxes = 0;
    const task = (words) => {
      const m = onTick && words.match(/^\[([ xX])\]\s+(.*)$/);
      if (!m) return null;
      const n = boxes++;
      const box = h('input', { type: 'checkbox', onchange: () => onTick(n), 'data-k': `tick-${n}-${id}` });
      box.checked = m[1] !== ' ';
      return h('label', { class: 'tick' }, box, h('span', {}, inline(m[2])));
    };
    const lines = text.split('\n');
    const isPlain = (l) => l.trim() && !/^\s*(```|#{1,6}\s|>|\|)/.test(l) && !ITEM.test(l) && !/^\s*([-*_])\1{2,}\s*$/.test(l);
    const take = (test) => { const got = []; while (lines.length && test(lines[0])) got.push(lines.shift()); return got; };
    while (lines.length) {
      const line = lines[0];
      if (!line.trim()) lines.shift();
      else if (/^\s*```/.test(line)) {
        lines.shift();
        const code = take((l) => !/^\s*```/.test(l)).join('\n');
        out.append(h('div', { class: 'code' }, h('pre', {}, code), button('Copy', () => copy(code, 'Copied'), '', { 'aria-label': 'Copy this block' })));
        lines.shift();
      } else if (/^\s*#{1,6}\s/.test(line)) out.append(h('h3', {}, inline(lines.shift().replace(/^\s*#+\s+/, ''))));
      else if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { lines.shift(); out.append(h('hr')); }
      else if (/^\s*\|/.test(line)) out.append(h('pre', {}, take((l) => /^\s*\|/.test(l)).join('\n')));
      else if (/^\s*>/.test(line)) out.append(h('blockquote', {}, inline(take((l) => /^\s*>/.test(l)).map((l) => l.replace(/^\s*>\s?/, '')).join('\n'))));
      else if (ITEM.test(line)) {
        const numbered = !!line.match(ITEM)[2];
        const items = take((l) => ITEM.test(l) && !!l.match(ITEM)[2] === numbered).map((l) => l.match(ITEM));
        // The numbers are text, exactly as typed: some browsers leave out their own list numbers here.
        const long = items.some(([, , number]) => number?.length > 2);
        out.append(h(numbered ? 'ol' : 'ul', { class: long ? 'long' : null }, items.map(([, indent, number, words]) => {
          const box = task(words);
          return h('li', { class: indent.length > 1 ? 'deep' : null },
            (number || !box) && h('span', { class: 'mark' }, number || '\u2022'),
            box || h('span', {}, inline(words.replace(/^\[ \]\s/, '\u2610 ').replace(/^\[[xX]\]\s/, '\u2611 '))));
        })));
      } else out.append(h('p', {}, inline((take(isPlain).join('\n') || lines.shift()))));
    }
    return out;
  }

  // ---------- Main pages ----------

  const back = () => button([svg('back'), { list: 'Back to list', shelf: 'Playbook', wall: 'Notes' }[place.name] || 'Home'], () => go(place), 'back');

  function renderMain() {
    const page = { home: homePage, library: libraryPage, shelf: shelfPage, wall: wallPage, list: listPage, note: notePage, edit: editPage, settings: settingsPage }[view.name]();
    $('main').replaceChildren(page);
  }

  const greeting = () => {
    const hour = new Date().getHours();
    return hour < 5 ? 'Working late?' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  };
  const copyHandoff = () => copy(C.HANDOFF_REQUEST, 'Copied. Paste it into the AI you are leaving.');

  // The dashboard answers, in order: find it, pick up where I left off, start something.
  function dashboard() {
    const all = C.search(space.items.filter((i) => !isOld(i)).map((item) => ({ path: item.path, note: noteOf(item) })), '', space.data.usage);
    const pinned = all.filter((e) => C.kindOf(e.path) === 'note' && e.note.pinned).sort(byNewest);
    const of = (kind) => all.filter((e) => C.kindOf(e.path) === kind);
    const openCases = of('case').filter((e) => e.note.status !== 'solved');
    const card = (kind, text) => button([
      h('span', { class: 'cardtext' }, h('strong', {}, KINDS[kind]), h('small', {}, text)),
      h('span', { class: 'go' }, svg('open'))], () => (kind === 'note' ? openNotes() : browse(kind)), `card k-${kind}`);
    const panel = (title, more, ...kids) => h('section', { class: 'panel' },
      h('div', { class: 'panelhead' }, h('h2', {}, title), more), ...kids);

    return [
      h('div', { class: 'cards' },
        card('recipe', `${of('recipe').length} ready to use`),
        card('case', `${openCases.length} open`),
        card('note', `${of('note').length} saved`)),
      pinned.length > 0 && h('section', { class: 'panel full' },
        h('div', { class: 'panelhead' }, h('h2', {}, 'Pinned'), button(pinned.length > 3 ? `See all ${pinned.length}` : 'All notes', openNotes)),
        h('div', { class: 'wall' }, pinned.slice(0, 3).map(sticky))),
      h('section', { class: 'panel full' },
        h('div', { class: 'panelhead' }, h('h2', {}, 'Playbook'), button('See all', () => go({ name: 'shelf' }))),
        h('div', { class: 'desk' }, shelf('', (id) => go({ name: 'shelf', book: id })), aboutCorner())),
      h('div', { class: 'col' },
        panel('Continue a case', openCases.length > 3 && button('See all', () => browse('case', { only: 'is:open' })),
          openCases.length ? h('div', { class: 'group' }, openCases.slice(0, 3).map((e) => entry(e)))
            : h('div', { class: 'empty' }, h('p', { class: 'soft' }, 'Nothing open right now.'),
              button('New case', () => go({ name: 'edit', kind: 'case' })))),
        h('section', { class: 'panel handoff' },
          h('div', { class: 'panelhead' }, h('h2', {}, 'Moving to another AI')),
          h('ol', { class: 'steps' },
            h('li', {}, h('p', {}, 'Get a summary from the AI I am using now.'), button('Copy request', copyHandoff, 'primary')),
            h('li', {}, h('p', {}, 'Save it as a case, without anything private.'),
              button('New case', () => go({ name: 'edit', kind: 'case' }))),
            h('li', {}, h('p', {}, 'Copy that case into the next AI.'),
              button('Show cases', () => browse('case')))))),
      panel('Start with a recipe', h('div', { class: 'row' }, button('Expert templates', () => go({ name: 'library' })), button('See all', () => browse('recipe'))),
        of('recipe').length ? h('div', { class: 'group pair' }, of('recipe').slice(0, 6).map((e) => entry(e)))
          : h('div', { class: 'empty' }, h('p', { class: 'soft' }, 'Prompts I use again will show up here.'),
            button('New recipe', () => go({ name: 'edit', kind: 'recipe' })))),
      space.id === 'official' && h('p', { class: 'warn full' },
        'Official space: connect only a repo your employer approves for work data, and paste cases only into AIs approved for it.'),
    ].filter(Boolean);
  }

  // A few random notes, decisions and lessons drift on Home, so old ones come back to mind.
  // New ones each time Home opens. They move by CSS alone, so they cost nothing while you work.
  const FLOAT = 'prompts.float';
  let lastFloats = [];
  function floats() {
    const el = h('div', { class: 'floats' });
    const draw = () => {
      const pool = space.items.filter((i) => (C.kindOf(i.path) === 'note' && !isOld(i) && !noteOf(i).pinned) || BOOK[C.bookOf(i.path)]?.recall);
      if (!pool.length) { el.replaceChildren(); return; }
      if (localStorage.getItem(FLOAT) === 'off') {
        el.replaceChildren(button('Show reminders', () => { localStorage.removeItem(FLOAT); draw(); }, 'quiet'));
        return;
      }
      const fresh = pool.filter((i) => !lastFloats.includes(i.path));
      const from = fresh.length >= 4 ? fresh : [...pool];
      const picks = [];
      while (from.length && picks.length < 4) {
        const [item] = from.splice(Math.floor(Math.random() * from.length), 1);
        if (!C.findSecrets(item.text).length) picks.push(item); // never put a password on display
      }
      lastFloats = picks.map((i) => i.path);
      el.replaceChildren(...picks.map((item) => {
        const note = noteOf(item);
        const book = BOOK[C.bookOf(item.path)];
        const text = (book && C.underHeading(note.body, book.recall)) || C.preview(note, '');
        return button([
          h('small', {}, [book ? book.one[0].toUpperCase() + book.one.slice(1) : 'Note', niceDate(note.date || note.created)].filter(Boolean).join(', ')),
          h('strong', {}, note.title), h('span', {}, text),
        ], () => go({ name: 'note', path: item.path }), `slip b-${book ? book.id : 'note'}`);
      }), h('div', { class: 'row' },
        pool.length > 1 && button('Shuffle', draw, 'quiet'),
        button('Hide', () => { localStorage.setItem(FLOAT, 'off'); draw(); }, 'quiet', { title: 'Hide these, for example while sharing your screen' })));
    };
    draw();
    return { el, draw };
  }

  // Searching here shows the matches in place, so you stay on Home until you open one.
  function homePage() {
    const here = view; // keeps the words typed, for when you come back from a result
    const below = h('div', { class: 'below' });
    const slips = floats();
    const q = h('input', { type: 'search', placeholder: 'Search everything', 'aria-label': 'Search everything', value: here.q || '', autocomplete: 'off', spellcheck: 'false' });
    const matches = () => C.search(space.items.map((item) => ({ path: item.path, note: noteOf(item) })), q.value, space.data.usage);
    const paint = () => {
      here.q = q.value;
      const searching = !!q.value.trim();
      page.classList.toggle('searching', searching);
      if (!searching) {
        below.replaceChildren(...dashboard());
        if (!slips.el.childElementCount) slips.draw(); // the first sync brought some
        return;
      }
      const found = matches();
      below.replaceChildren(h('section', { class: 'panel full', 'aria-live': 'polite' },
        h('div', { class: 'panelhead' },
          h('h2', {}, found.length ? `${found.length} ${found.length === 1 ? 'match' : 'matches'}` : 'Nothing matches'),
          found.length > 10 ? button('Show all in the list', () => browse('all', { q: q.value })) : null),
        found.length ? h('div', { class: 'group pair' }, found.slice(0, 10).map((e) => entry(e, {}, q.value)))
          : h('p', { class: 'soft empty' }, 'Try fewer or different words.')));
    };
    q.addEventListener('input', paint);
    const page = h('div', { class: 'home', onkeydown: (e) => {
      const rows = [...below.querySelectorAll('.entry')];
      if (e.target === q && e.key === 'Enter' && !e.isComposing && !e.ctrlKey && q.value.trim()) rows[0]?.click();
      if (e.target === q && e.key === 'Escape' && q.value) { e.preventDefault(); e.stopPropagation(); q.value = ''; paint(); }
      const at = rows.indexOf(document.activeElement);
      if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || (at < 0 && e.target !== q)) return;
      e.preventDefault();
      const to = at + (e.key === 'ArrowDown' ? 1 : -1);
      (to < 0 ? q : rows[Math.min(to, rows.length - 1)])?.focus();
    } },
      !key && Object.values(spaces).some((s) => s.conn) && h('div', { class: 'warn row full' },
        h('span', {}, "Your GitHub token isn't encrypted in this browser."),
        button('Set a passphrase', () => go({ name: 'settings' }))),
      h('section', { class: 'panel hero' },
        h('span', { class: 'orb big' }),
        h('h1', {}, `${greeting()}${greeting().endsWith('?') ? '' : '.'} `, h('strong', {}, 'What are you working on?')),
        h('label', { class: 'searchpill' }, svg('search'), q, h('kbd', { class: 'keys' }, 'Ctrl K')), slips.el),
      below);
    here.repaint = paint; // after a sync, without touching the search box
    here.find = () => { q.focus(); q.select(); };
    paint();
    return page;
  }

  // ---------- Playbook: five books on a shelf, apart from recipes, cases and notes ----------

  // Each book gets thicker with its pages.
  function shelf(now, pick) {
    return h('div', { class: 'shelf', role: 'group', 'aria-label': 'Books' }, window.PLAYBOOK.map((b) => {
      const n = pagesOf(b.id).length;
      const el = button([h('span', { class: 'spine' }, b.title), h('span', { class: 'pages' }, String(n))], () => pick(b.id), `book b-${b.id}`,
        { 'aria-pressed': now ? String(now === b.id) : null, 'aria-label': `${b.title}, ${n} ${n === 1 ? 'page' : 'pages'}`, 'data-k': `book-${b.id}` });
      el.style.flexGrow = String(10 + Math.min(n, 12));
      return el;
    }));
  }

  // The profile is what makes every AI useful at once, so Home asks for it first.
  function aboutCorner() {
    const me = pagesOf('about')[0];
    return h('div', { class: 'corner' },
      h('p', { class: 'soft' }, me ? "New AI chat? I paste this first, so I don't have to explain myself again."
        : 'What I know and how I work. First page to write: About me.'),
      h('div', { class: 'row' },
        me ? button('Copy About me', copyAbout, 'primary') : button('Set up About me', () => go({ name: 'shelf', book: 'about' }), 'primary'),
        button('New page', createPage)));
  }

  // The profile to use, or null. Asks when there are several, and offers to make the first one.
  async function pickAbout() {
    const all = pagesOf('about');
    if (all.length === 1) return all[0];
    if (!all.length) {
      if (await ask('Set up About me first?', 'A short profile that goes above the prompt: my work, and how I like answers.',
        [['Set it up', true, 'primary'], ['Not now', null]])) go({ name: 'shelf', book: 'about' });
      return null;
    }
    return ask('Which profile?', h('span', { class: 'sr' }, 'Choose one'), [...all.slice(0, 6).map((e) => [e.note.title, e]), ['Cancel', null]]);
  }
  async function copyAbout() {
    const s = space;
    const me = await pickAbout();
    if (me && await copy(C.aboutPrompt(me.note.body), 'Copied. Paste it first in a new chat.')) s.used(me.path);
  }

  async function interview() {
    if (await copy(window.INTERVIEW, 'Copied. Paste it into an AI, answer its questions, then paste the result here.')) newPage('about');
  }

  // A solved case is the best moment to keep what it taught you.
  async function turnInto(id, note) {
    const b = BOOK[id];
    const how = await ask(`Make a ${b.one} from this case`,
      'An AI can rewrite it for you. The request includes the whole case, so check it for private details before you paste it.',
      [['Copy request for an AI', 'ai', 'primary'], ['Write it myself', 'me'], ['Cancel', null]]);
    if (!how) return;
    if (how === 'ai' && !(await copy(C.rewritePrompt(b.one, b.outline, note.title, note.body), 'Copied. Paste it into an AI, then paste its answer here.'))) return;
    newPage(id, { title: note.title, tags: note.tags, aliases: note.aliases });
  }

  function shelfPage() {
    const b = BOOK[view.book] || BOOK[pagesOf('about').length ? 'lesson' : 'about'];
    const pages = pagesOf(b.id);
    const day = (e) => e.note.date || e.note.created;
    if (b.dated) pages.sort((x, y) => day(y).localeCompare(day(x))); // newest first
    const pick = (id) => {
      go({ name: 'shelf', book: id });
      $('main').querySelector(`.book.b-${id}`)?.focus({ preventScroll: true });
    };
    const here = view;
    const at = here.at = Math.min(here.at || 0, pagesIn(pages.length) - 1);
    return h('div', { class: 'stack wide' },
      h('div', { class: 'overview' }, h('h1', {}, 'Playbook'),
        h('p', { class: 'soft' }, 'What I know and how I work.')),
      h('div', { class: 'desk' }, shelf(b.id, pick),
        h('section', { class: `opened b-${b.id}` },
          h('h2', {}, b.title), h('p', { class: 'soft' }, b.about),
          pages.length > 0 && h('div', { class: 'group' }, pages.slice(at * PAGE, (at + 1) * PAGE).map((e) => entry(e, {}, ''))),
          pager(pages.length, at, (to) => { here.at = to; renderMain(); $('main').scrollTop = 0; }),
          h('div', { class: 'row' }, b.id === 'about'
            ? [pages.length ? button('Copy About me', copyAbout, 'primary') : button('Let an AI interview me', interview, 'primary'),
              button(pages.length ? 'Add another profile' : 'Write it myself', () => newPage('about'))]
            : button([svg('plus'), `New ${b.one}`], () => newPage(b.id), 'primary')),
          h('details', { open: !pages.length && b.id !== 'about' }, h('summary', {}, 'See an example'), rich(b.example)))));
  }

  // ---------- Stickies: notes as cards on a wall ----------

  const COLOR = { yellow: 'Yellow', pink: 'Pink', blue: 'Blue', green: 'Green', purple: 'Purple', orange: 'Orange' };
  const WALL = 'prompts.notes'; // 'list' when this device shows notes as a list
  const HIDE = 'prompts.hide';
  const GROUP = 'prompts.group';
  const QUIET_DAYS = 60;
  const asList = () => localStorage.getItem(WALL) === 'list';
  const openNotes = () => (asList() ? browse('note') : go({ name: 'wall' }));
  function showNotesAs(how) {
    localStorage.setItem(WALL, how);
    openNotes();
  }
  const applyHide = () => document.body.classList.toggle('veiled', localStorage.getItem(HIDE) === 'on');
  applyHide();

  const colorOf = (note) => (C.COLORS.includes(note.color) ? note.color : '');
  const colorNames = () => C.readNames(C.parseNote(space.find(C.NAMES_FILE)?.text || '').body);
  const colorName = (id, names) => names[id] || COLOR[id] || 'Plain';

  // Redraws what is on screen after a card changed, keeping the keyboard where it was.
  function redraw() {
    const at = document.activeElement?.dataset?.k;
    const scroll = $('main').scrollTop;
    renderList();
    if (view.repaint) view.repaint(); else renderMain();
    $('main').scrollTop = scroll;
    if (at) [...document.querySelectorAll('[data-k]')].find((b) => b.dataset.k === at)?.focus({ preventScroll: true });
  }

  // Changes a note where it stands. Small changes made close together become one upload.
  function tweak(s, path, fields) {
    const item = s.find(path);
    if (!item) return;
    const note = noteOf(item);
    s.change(path, C.writeNote({ ...note, ...(typeof fields === 'function' ? fields(note) : fields) }));
  }
  const tick = (path, n) => tweak(space, path, (note) => ({ body: C.toggleTask(note.body, n), updated: today() }));
  function archive(s, path) {
    tweak(s, path, { archived: today() });
    redraw();
    toast('Moved to the Archive');
  }
  function restore(s, path) {
    tweak(s, path, { archived: '', until: '', updated: today() });
    redraw();
    toast('Back with the other notes');
  }

  function dots(now, pick, where) {
    const names = colorNames();
    const el = h('div', { class: 'dots', role: 'group', 'aria-label': 'Color' });
    const draw = () => el.replaceChildren(...['', ...C.COLORS].map((id) => button('', () => {
      now = id;
      draw();
      el.querySelector('[aria-pressed="true"]').focus();
      pick(id);
    }, `dot c-${id || 'plain'}`, { 'aria-pressed': String(now === id), 'aria-label': colorName(id, names), title: colorName(id, names), 'data-k': `dot-${where}-${id}` })));
    draw();
    return el;
  }

  // Gives a day, or '' to keep the note until it is archived by hand.
  function untilPicker(now, pick) {
    const d = new Date();
    const day = (n) => dayText(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
    const ready = [['', 'Keep showing it'], [day(0), 'Only today'], [day(1), 'Until tomorrow'], [day(7), 'For a week']];
    const known = ready.some(([v]) => v === now);
    const date = h('input', { type: 'date', min: day(0), value: known ? '' : now, 'aria-label': 'Show until this day', hidden: known });
    const select = h('select', { 'aria-label': 'How long to show it' }, [...ready, ['pick', 'Until a date...']].map(([value, label]) => h('option', { value }, label)));
    select.value = known ? now : 'pick';
    select.addEventListener('change', () => {
      date.hidden = select.value !== 'pick';
      if (date.hidden) pick(select.value); else date.focus();
    });
    date.addEventListener('change', () => {
      if (!date.value) return;
      if (date.value < today()) { toast('That day has passed. Pick today or later.'); return; }
      pick(date.value);
    });
    return h('div', { class: 'until' }, select, date);
  }

  // Everything else a sticky can do, so the card itself stays simple.
  async function stickyOptions(path) {
    const s = space;
    const here = view;
    const item = s.find(path);
    if (!item) return;
    const note = noteOf(item);
    const set = (fields) => { tweak(s, path, fields); redraw(); };
    const pin = h('input', { type: 'checkbox', onchange: (e) => set({ pinned: e.target.checked }) });
    pin.checked = note.pinned;
    const option = (kind, label, value) => [[svg(kind), h('span', {}, label)], value, 'option'];
    const next = await ask(note.title, h('div', { class: 'stack options' },
      dots(colorOf(note), (color) => set({ color }), 'options'),
      h('label', { class: 'check' }, pin, h('span', {}, 'Pin to the top, and show it on Home')),
      untilPicker(note.until, (until) => set({ until })),
      h('p', { class: 'soft' }, 'Or turn it into something bigger:')), [
      option('note', 'Full note', 'edit'), option('case', 'Case', 'case'), option('book', 'Lesson', 'lesson'), option('recipe', 'Recipe', 'recipe'), ['Done', null]]);
    if (!next || view !== here || !s.find(path)) return;
    if (next === 'edit') { go({ name: 'edit', path }); return; }
    const { title, tags, aliases, body } = noteOf(s.find(path));
    go({ name: 'edit', kind: next, instead: path, from: { title, tags, aliases, extra: [], status: '',
      body: next === 'lesson' ? C.intoOutline(BOOK.lesson.outline, body) : body } });
  }

  const monthsAgo = (days) => (days < 60 ? '' : `Not touched for ${Math.floor(days / 30)} months`);
  const tool = (name, label, onclick, k, extra) => button([svg(name)], onclick, 'mini', { 'aria-label': label, title: label, 'data-k': k, ...extra });

  function sticky({ path, note }) {
    const s = space;
    const old = C.isArchived(note, today());
    const color = colorOf(note);
    const { title, body, more } = C.cardText(note);
    const quiet = Math.floor((Date.now() - new Date(note.updated || note.created || Date.now())) / 86400000);
    const faded = !old && !note.pinned && quiet >= QUIET_DAYS;
    const open = () => go({ name: 'note', path });
    const info = [old && 'Archived', !old && note.until && (note.until === today() ? 'Last day today' : `Until ${niceDate(note.until)}`), faded && monthsAgo(quiet)].filter(Boolean);
    const card = h('article', { class: `sticky c-${color || 'plain'}${faded ? ' faded' : ''}`, onclick: (e) => {
      if (e.target.closest('button, a, input, label') || String(getSelection())) return;
      // With text hidden on a touch screen, the first tap only shows this card.
      if (document.body.classList.contains('veiled') && matchMedia('(hover: none)').matches && !card.classList.contains('peek')) card.classList.add('peek');
      else open();
    } },
    h('div', { class: 'paper' },
      button(title || h('span', { class: 'sr' }, `Open ${note.title}`), open, title ? 'heading' : 'heading bare', { 'data-k': `open-${path}` }),
      body && rich(body, (n) => tick(path, n), path), more && h('span', { class: 'soft small' }, 'More inside')),
    info.length > 0 && h('small', { class: 'info' }, info.join('. ')),
    note.tags.length > 0 && h('div', { class: 'chips' }, note.tags.slice(0, 4).map((t) => h('span', { class: 'chip' }, t))),
    h('div', { class: 'minis' }, old
      ? [tool('restore', 'Bring back', () => restore(s, path), `back-${path}`), tool('trash', 'Delete for good', () => removeNote(s.find(path), note), `del-${path}`)]
      : [tool('copy', 'Copy', async () => { if (await copy(noteOf(s.find(path)).body, 'Copied')) s.used(path); }, `copy-${path}`),
        tool('pin', note.pinned ? 'Unpin' : 'Pin to the top', () => { tweak(s, path, { pinned: !note.pinned }); redraw(); }, `pin-${path}`, { 'aria-pressed': String(note.pinned) }),
        tool('archive', 'Archive', () => archive(s, path), `arch-${path}`),
        tool('more', 'More', () => stickyOptions(path), `more-${path}`)]));
    return card;
  }

  // Newest first and pinned on top. Ticking a box never makes a card jump.
  const byNewest = (a, b) => b.note.pinned - a.note.pinned || b.note.created.localeCompare(a.note.created) || a.note.title.localeCompare(b.note.title);

  async function nameColors() {
    const s = space;
    const names = colorNames();
    const hint = { yellow: 'Idea', pink: 'Urgent', blue: 'Waiting for someone' };
    const inputs = C.COLORS.map((id) => [id, h('input', { value: names[id] || '', maxlength: 30, placeholder: hint[id] ? `For example: ${hint[id]}` : '', 'aria-label': COLOR[id] })]);
    const ok = await ask('What do my colors mean?', h('div', { class: 'stack names' }, inputs.map(([id, input]) =>
      h('div', {}, h('span', { class: `dot c-${id}` }), input))), [['Cancel', null], ['Save', true, 'primary']]);
    if (!ok) return;
    const next = C.writeNames(Object.fromEntries(inputs.map(([id, input]) => [id, input.value.trim()])));
    if (next === C.writeNames(names)) return;
    s.change(C.NAMES_FILE, C.writeNote({ title: 'Sticky colors', body: next }));
    redraw();
  }

  // The blank sticky: type, press Add. The first line becomes the title.
  function composer(s, here, added) {
    let color = 'yellow';
    let until = '';
    let timer;
    let drafted = false;
    const text = h('textarea', { rows: 3, placeholder: 'Quick sticky. Just type...', 'aria-label': 'Quick sticky' });
    const until0 = () => { const fresh = untilPicker('', (v) => { until = v; }); picker.replaceWith(fresh); picker = fresh; };
    let picker = untilPicker('', (v) => { until = v; });
    const add = async () => {
      const body = text.value.trim();
      if (!body) { text.focus(); return; }
      const found = C.findSecrets(body);
      if (found.length && !(await ask('This may contain a secret', `It looks like it includes ${found.join(' and ')}. Anything saved to GitHub stays in its history, even if you delete it later.`,
        [['Back to editing', null, 'primary'], ['Save anyway', true]]))) return;
      if (text.value.trim() !== body || view !== here) return;
      const title = C.titleFrom(body);
      const ok = await s.change(C.newPath('note', title, s.items.map((i) => i.path)), C.writeNote({ title, body, color, until, created: stamp(), updated: today() }));
      if (!ok && !s.conn) return; // the browser's storage is full: the text stays here
      text.value = '';
      until = '';
      until0();
      here.drop();
      added();
      text.focus();
    };
    // Typed text survives locking: it comes back as the draft of a new note.
    here.flush = () => {
      clearTimeout(timer);
      drafted = true;
      s.draft = { kind: 'note', fields: ['', '', '', text.value], look: { color, until } };
      return s.storeDraft();
    };
    here.drop = () => {
      clearTimeout(timer);
      if (!drafted) return;
      drafted = false;
      s.draft = null;
      s.storeDraft();
    };
    here.save = add;
    isDirty = () => !!text.value.trim();
    text.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => (text.value.trim() ? here.flush() : here.drop()), 800);
    });
    const el = h('form', { class: `sticky compose c-${color}`, novalidate: true, onsubmit: (e) => { e.preventDefault(); add(); } }, text,
      dots(color, (c) => { el.classList.replace(`c-${color || 'plain'}`, `c-${c || 'plain'}`); color = c; }, 'new'),
      h('div', { class: 'row' }, picker, h('button', { class: 'primary', title: 'Shortcut: Ctrl+Enter' }, 'Add')));
    return { el, text };
  }

  async function quickSticky() {
    if (view.name !== 'wall' && !(await go({ name: 'wall' }))) return;
    view.write();
  }

  const viewSwitch = (now) => h('div', { class: 'switch', role: 'group', 'aria-label': 'Show notes as' }, [['sticky', 'Sticky'], ['list', 'List']].map(([id, label]) =>
    button(label, () => id !== now && showNotesAs(id), '', { 'aria-pressed': String(id === now) })));

  function wallPage() {
    const s = space;
    const here = view; // keeps the search, color and page for when you come back from a note
    const pills = h('div', { class: 'row pills', role: 'group', 'aria-label': 'Narrow the stickies' });
    const wall = h('div', { class: 'stack' });
    const q = h('input', { type: 'search', placeholder: 'Search notes', 'aria-label': 'Search notes', value: here.q || '', autocomplete: 'off', spellcheck: 'false' });
    const blank = composer(s, here, () => { here.at = 0; here.color = ''; redraw(); });
    const flip = (name) => () => { localStorage.setItem(name, localStorage.getItem(name) === 'on' ? 'off' : 'on'); applyHide(); paint(); };
    const on = (name) => String(localStorage.getItem(name) === 'on');
    const extras = h('div', { class: 'row' });

    const paint = () => {
      const notes = s.items.filter((i) => C.kindOf(i.path) === 'note').map((i) => ({ path: i.path, note: noteOf(i) }));
      const [live, old] = [notes.filter((e) => !C.isArchived(e.note, today())), notes.filter((e) => C.isArchived(e.note, today()))];
      if (!old.length) here.old = false;
      const pool = here.old ? old : live;
      const names = colorNames();
      const count = (id) => pool.filter((e) => colorOf(e.note) === id).length;
      if (here.color && !count(here.color)) here.color = '';
      const pill = (label, pressed, pick, k) => button(label, () => { pick(); here.at = 0; paint(); }, '', { 'aria-pressed': String(pressed), 'data-k': `wall-${k}` });
      const focused = document.activeElement?.dataset?.k;
      pills.replaceChildren(...[
        pill(`All ${live.length}`, !here.old && !here.color, () => { here.old = false; here.color = ''; }, 'all'),
        ...C.COLORS.filter(count).map((id) => pill([h('span', { class: `dot c-${id}` }), `${colorName(id, names)} ${count(id)}`], here.color === id, () => { here.color = here.color === id ? '' : id; }, id)),
        old.length > 0 && pill([svg('archive'), `Archive ${old.length}`], here.old, () => { here.old = !here.old; here.color = ''; }, 'old'),
        button('Name colors', nameColors, 'quiet', { 'data-k': 'wall-names' })].filter(Boolean));
      extras.replaceChildren(
        button('Group by tag', flip(GROUP), '', { 'aria-pressed': on(GROUP), 'data-k': 'wall-group' }),
        button([svg('eye'), 'Hide text'], flip(HIDE), '', { 'aria-pressed': on(HIDE), title: 'Blurs the cards. Point at one to read it.', 'data-k': 'wall-hide' }));
      if (focused) [...page.querySelectorAll('[data-k]')].find((b) => b.dataset.k === focused)?.focus({ preventScroll: true });

      const words = q.value.trim();
      const inColor = (list) => list.filter((e) => !here.color || colorOf(e.note) === here.color);
      const group = !words && on(GROUP) === 'true';
      const first = (e) => e.note.tags[0] || '';
      const rows = words ? C.search(inColor(pool), words, {}) : inColor(pool).sort(here.old
        ? (a, b) => (b.note.archived || b.note.until).localeCompare(a.note.archived || a.note.until)
        : (a, b) => (group && (!first(a) - !first(b) || first(a).localeCompare(first(b)))) || byNewest(a, b));
      const at = here.at = Math.min(here.at || 0, pagesIn(rows.length) - 1);
      const shown = rows.slice(at * PAGE, (at + 1) * PAGE);
      const sections = group ? [...new Set(shown.map(first))].map((t) => [t || 'No tag', shown.filter((e) => first(e) === t)]) : [['', shown]];
      const older = words && !here.old ? C.search(old, words, {}).length : 0;
      blank.el.hidden = !!here.old || !!words;
      wall.replaceChildren(...[
        here.old && h('p', { class: 'soft' }, 'Nothing here is deleted. Search still finds these, and I can bring any of them back.'),
        ...sections.map(([name, list]) => h('section', { class: 'stack' }, name && h('h2', {}, name), h('div', { class: 'wall' }, list.map(sticky)))),
        !rows.length && h('p', { class: 'soft' }, words ? 'Nothing matches here.' : here.old ? '' : 'No stickies yet. Type the first one above.'),
        older > 0 && h('div', { class: 'row' }, button(`${older} more in the Archive`, () => { here.old = true; here.color = ''; paint(); })),
        pager(rows.length, at, (to) => { here.at = to; paint(); $('main').scrollTop = 0; })].filter(Boolean));
    };
    q.addEventListener('input', () => { here.q = q.value; here.at = 0; paint(); });
    q.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !q.value) return;
      e.preventDefault();
      e.stopPropagation();
      q.value = here.q = '';
      paint();
    });
    const page = h('div', { class: 'stack wide' },
      h('div', { class: 'wallhead' }, h('h1', {}, 'Notes'), viewSwitch('sticky'), h('label', { class: 'searchpill' }, svg('search'), q), extras),
      pills, blank.el, wall);
    here.repaint = paint;
    here.find = () => { q.focus(); q.select(); };
    here.write = () => {
      if (here.old || q.value) { here.old = false; q.value = here.q = ''; paint(); }
      $('main').scrollTop = 0;
      blank.text.focus();
    };
    paint();
    return page;
  }

  // ---------- Expert templates ----------

  function libraryPage() {
    const s = space;
    const mine = (t) => s.items.find((i) => C.kindOf(i.path) === 'recipe' && noteOf(i).title === t.title);
    let busy = false;
    const add = (t) => save(s, C.newPath('recipe', t.title, s.items.map((i) => i.path)), null,
      C.writeNote({ title: t.title, tags: t.tags, aliases: t.aliases, body: t.body, created: today(), updated: today() }), `Add ${t.title}`);
    const run = async (list) => {
      if (busy) { toast('Still adding...'); return; }
      busy = true;
      let done = 0;
      try { for (const t of list) { if (!(await add(t))) break; done++; } } finally { busy = false; }
      if (view === here) paint();
      if (s === space) renderList();
      if (done) toast(done === 1 ? 'Added to your recipes' : `Added ${done} recipes`);
    };
    const here = view;
    const groups = [...new Set(window.TEMPLATES.map((t) => t.group))];
    const page = h('div', { class: 'stack wide' });
    const paint = () => {
      const left = window.TEMPLATES.filter((t) => !mine(t));
      page.replaceChildren(back(),
        h('h1', {}, 'Expert templates'),
        h('p', { class: 'soft' }, 'Experts I can ask. For my own version, fill in the parts that stay the same and press Save as new.'),
        h('div', { class: 'row' }, left.length > 1 ? button(`Add all ${left.length}`, () => run(left)) : h('span', { class: 'soft' }, left.length ? '' : 'All of them are in your recipes.')),
        ...groups.flatMap((g) => [h('h2', {}, g), h('div', { class: 'templates' }, window.TEMPLATES.filter((t) => t.group === g).map((t) => {
          const item = mine(t);
          return h('section', { class: 'template' },
            h('h3', {}, t.title), h('p', { class: 'soft' }, t.about),
            h('details', {}, h('summary', {}, 'Read it'), h('pre', { class: 'note' }, t.body)),
            item ? button('Open', () => go({ name: 'note', path: item.path })) : button([svg('plus'), 'Add'], () => run([t]), '', { 'aria-label': `Add ${t.title}` }));
        }))]));
    };
    paint();
    return page;
  }

  // Beside the list on wide screens, before anything is opened.
  function listPage() {
    const about = {
      all: 'Everything I have saved, in one list.',
      recipe: 'Prompts I use again. Fill in the blanks, copy, paste.',
      case: 'Problems I am still working on, with the facts so far.',
      note: 'Things I want to remember.',
      book: 'What I know and how I work.',
    }[filter];
    return h('div', { class: 'overview' },
      filter !== 'book' && h('div', { class: `art k-${filter}` }),
      h('h1', {}, KINDS[filter] || 'Everything'), h('p', { class: 'soft' }, about),
      h('div', { class: 'row' }, filter === 'all' ? button([svg('plus'), 'New'], create, 'primary')
        : filter === 'book' ? button('Open the shelf', () => go({ name: 'shelf' }), 'primary')
        : button([svg('plus'), `New ${filter}`], () => go({ name: 'edit', kind: filter }), 'primary'),
      filter === 'recipe' && button('Expert templates', () => go({ name: 'library' }))));
  }

  // A note titled by its own first heading doesn't show that heading a second time.
  function withoutTitle(note) {
    const [first, ...rest] = note.body.split('\n');
    return /^#{1,6}\s/.test(first) && C.titleFrom(first) === note.title && rest.join('').trim() ? rest.join('\n') : note.body;
  }

  function notePage() {
    const item = space.find(view.path);
    view.item = item;
    if (!item) return h('div', { class: 'stack' }, back(), h('p', {}, 'This note no longer exists.'));
    const note = noteOf(item);
    const kind = C.kindOf(item.path);
    const isCase = kind === 'case';
    const isRecipe = kind === 'recipe';
    const book = BOOK[C.bookOf(item.path)];
    const isAbout = book?.id === 'about';
    const body = isRecipe ? h('pre', { class: 'note' }) : rich(isCase ? C.latestHandoff(note.body) : withoutTitle(note),
      kind === 'note' && ((n) => { tick(item.path, n); redraw(); }), item.path);
    const old = isOld(item);
    const values = view.values ||= Object.create(null); // kept when the page is redrawn
    const blanks = isRecipe ? C.findBlanks(note.body) : [];

    const paint = () => {
      if (!isRecipe) return;
      const text = C.fillBlanks(note.body, values);
      body.replaceChildren(...text.split(/(\{\{[^{}]+\}\})/).map((part) =>
        (/^\{\{/.test(part) ? h('mark', {}, part) : part)));
    };
    paint();

    const seen = seenBefore(space, item.path);
    if (!isAbout) seen.look(isRecipe ? Object.values(values).join('\n') : `${note.title}\n${note.body}`);

    const copyNote = async (me) => {
      const s = space;
      const plain = isAbout ? C.aboutPrompt(note.body) : isCase ? C.continuePrompt(note.title, note.body) : isRecipe ? C.fillBlanks(note.body, values) : note.body;
      const text = me ? C.withAbout(me.note.body, plain) : plain;
      const left = blanks.filter((b) => !(values[b] || '').trim()).length;
      if (await copy(text, left ? `Copied with ${left} blank${left > 1 ? 's' : ''} still empty` : isCase || isRecipe || isAbout ? 'Copied. Paste it into any AI.' : 'Copied')) {
        s.used(item.path);
        renderList();
      }
    };

    // One change at a time: a second one would use a version that is already out of date.
    let busy = false;
    const once = (job) => async (...args) => {
      if (busy) { toast('Still saving...'); return; }
      busy = true;
      try { await job(...args); } finally { busy = false; }
    };

    const change = once(async (fields, message) => {
      const s = space;
      const here = view;
      const saved = await save(s, item.path, item.sha, C.writeNote({ ...note, ...fields }), message);
      if (saved && view === here) go({ name: 'note', path: saved.path, values });
      else if (saved && s === space) renderList();
    });
    const edit = once(() => go({ name: 'edit', path: item.path }));
    const favorite = () => change({ favorite: !note.favorite }, `Update ${note.title}`);
    Object.assign(view, { copy: () => copyNote(), edit, favorite });
    const copyAsMe = async () => { const me = await pickAbout(); if (me) copyNote(me); };

    const earlier = isCase && note.body.slice(note.body.indexOf('<!-- earlier handoffs -->') + 25).trim();
    const other = space === spaces.personal ? spaces.official : spaces.personal;

    return h('div', { class: blanks.length ? 'stack wide' : 'stack' }, back(),
      h('div', { class: 'titled' }, h('div', {},
        h('h1', {}, note.title),
        h('div', { class: 'row' },
          isCase && h('span', { class: 'soft' }, note.status === 'solved' ? 'Solved case' : 'Open case'),
          book && h('span', { class: 'soft' }, book.title),
          book?.dated && note.date && h('span', { class: 'soft' }, `${book.dated}: ${niceDate(note.date)}`),
          kind === 'note' && (old || note.until) && h('span', { class: 'soft' }, old ? 'Archived' : `Shown until ${niceDate(note.until)}`),
          note.updated && h('span', { class: 'soft' }, `Updated ${niceDate(note.updated)}`),
          note.tags.map((t) => button(t, () => browse('all', { only: t }), 'tag'))))),
      h('div', { class: 'row tools' },
        button({ case: 'Copy for next AI', recipe: 'Copy prompt', note: 'Copy note', book: isAbout ? 'Copy for AI' : 'Copy page' }[kind], () => copyNote(), 'primary', { title: 'Shortcut: Ctrl+Enter' }),
        (isRecipe || isCase) && button('Copy with About me', copyAsMe, '', { title: 'Puts your profile above it, so the AI knows who you are' }),
        !isRecipe && !isCase && !isAbout && button('Copy for AI', () =>
          copy(C.notePrompt(note.title, note.body), 'Copied. Paste it into any AI and add your request at the end.')),
        isCase && button('Paste newer handoff', once(() => go({ name: 'edit', path: item.path, handoff: true }))),
        isCase && (note.status === 'solved'
          ? button('Reopen', () => change({ status: 'open', updated: today() }, `Reopen ${note.title}`))
          : button('Mark solved', () => change({ status: 'solved', updated: today() }, `Solve ${note.title}`))),
        button('Edit', edit, '', { title: 'Shortcut: E' }),
        button(note.favorite ? 'Remove favorite' : 'Favorite', favorite, '', { title: 'Shortcut: F' }),
        kind === 'note' && !old && button('Sticky', () => stickyOptions(item.path), '', { title: 'Color, pin, how long to show it', 'data-k': 'sticky' }),
        kind === 'note' && (old ? button('Bring back', () => restore(space, item.path)) : button('Archive', () => archive(space, item.path), '', { title: 'Puts it away without deleting it' })),
        isRecipe && button('Save as new', () => go({ name: 'edit', kind: 'recipe', origin: { name: 'note', path: item.path, values },
          from: { title: `${note.title} (my version)`, tags: note.tags.filter((t) => t !== 'template'), aliases: note.aliases, body: C.fillBlanks(note.body, values), extra: [], status: '' } }),
        '', { title: 'Makes a new recipe with the blanks you filled in. The original stays as it is.' }),
        isRecipe && button(`Copy to ${NAMES[other.id]}`, () => copyAcross(item, note, other)),
        button('Delete', once(() => removeNote(item, note)), 'danger')),
      isCase && note.status === 'solved' && h('div', { class: 'keep' },
        h('p', {}, h('strong', {}, 'Solved.'), ' What did I learn?'),
        h('div', { class: 'row' }, ['lesson', 'runbook', 'decision'].map((id) => button([h('span', { class: `swatch b-${id}` }), BOOK[id].one[0].toUpperCase() + BOOK[id].one.slice(1)], () => turnInto(id, note))))),
      h('div', { class: blanks.length ? 'fill two' : 'fill' },
        blanks.length > 0 && h('div', { class: 'stack' }, blanks.map((b) => h('label', { class: 'field' },
          h('span', {}, b[0].toUpperCase() + b.slice(1)),
          h('textarea', { value: values[b] || '', rows: Math.min(10, (values[b] || '').split('\n').length), oninput: (e) => {
            values[b] = e.target.value;
            e.target.rows = Math.min(10, e.target.value.split('\n').length);
            paint();
            seen.soon(Object.values(values).join('\n'));
          } }))), seen.el),
        body),
      isCase && note.body.includes('<!-- earlier handoffs -->') && h('details', {},
        h('summary', {}, 'Earlier handoffs (not copied)'), rich(earlier)),
      !isRecipe && seen.el);
  }

  // Recipes only. Cases have no such button, so work details stay in their own space.
  async function copyAcross(item, note, other) {
    const ok = await ask(`Copy this recipe to ${NAMES[other.id]}?`,
      'Check first that it holds no names, company details or customer data.',
      [['Copy it', true, 'primary'], ['Cancel', null]]);
    if (!ok) return;
    const path = C.newPath('recipe', note.title, other.items.map((i) => i.path));
    if (await save(other, path, null, item.text, `Add ${note.title}`)) toast(`Copied to ${NAMES[other.id]}`);
  }

  async function removeNote(item, note) {
    const s = space;
    const ok = await ask(`Delete "${note.title}"?`, s.conn
      ? "It will be removed from every device. Older versions stay in the repo's history on GitHub."
      : "It is saved only in this browser, so this can't be undone.",
    [['Delete', true, 'danger'], ['Cancel', null]]);
    if (!ok) return;
    const here = view;
    try {
      if (s.conn) {
        await s.enqueue(async () => {
          const sha = s.latest(item.path, item.sha);
          if (sha) await s.client().remove(item.path, sha, `Delete ${note.title}`); // else it never reached GitHub
          s.drop(item.path);
        });
      } else s.drop(item.path);
      if (view === here) { if (here.repaint) redraw(); else go(place, { force: true }); }
      else if (s === space) renderList();
      toast('Deleted');
    } catch (e) {
      if (e.kind === 'missing') { toast('This note was already deleted, or the token can no longer reach the repo.'); sync(s, true); return; }
      toast(e.kind === 'conflict' ? 'Not deleted: this note changed on another device. Refresh and check it first.' : `Not deleted. ${e.message}`);
    }
  }

  function editPage() {
    const s = space;
    const item = view.path && s.find(view.path);
    const note = item ? noteOf(item) : view.from || { title: '', tags: [], aliases: [], body: '', extra: [], status: '', ...view.draft?.look };
    const draft = view.draft;
    const instead = view.instead || draft?.instead; // the sticky this grew out of
    const kind = item ? C.homeOf(item.path) : view.kind; // a kind, or the id of a book
    const book = BOOK[kind];
    const base = draft && draft.path ? { path: draft.path, sha: draft.sha } : item; // the version being edited
    const isCase = kind === 'case';
    const isNote = kind === 'note';
    const handoff = !!view.handoff && !!item;

    const title = h('input', { value: note.title, maxlength: 120, required: true });
    const tags = h('input', { value: note.tags.join(', ') });
    const aliases = h('input', { value: note.aliases.join(', ') });
    const body = h('textarea', { rows: book ? 24 : 16, value: handoff ? '' : note.body });
    const error = h('p', { class: 'error', role: 'alert' });
    const field = (label, hint, input) => h('label', { class: 'field' }, h('span', {}, label), hint && h('small', {}, hint), input);
    const date = book?.dated && h('input', { type: 'date', id: 'date', value: note.date || note.created || today() });
    const inputs = [title, tags, aliases, body, date].filter(Boolean);
    const snapshot = () => JSON.stringify(inputs.map((i) => i.value));
    if (draft) inputs.forEach((input, i) => { input.value = draft.fields[i] ?? input.value; });
    const start = draft ? null : snapshot();
    isDirty = () => snapshot() !== start;

    // While you type, the text is kept as a draft, so locking or a closed tab doesn't lose it.
    let timer;
    const here = view;
    here.flush = () => {
      clearTimeout(timer);
      s.draft = { path: base?.path, sha: base?.sha, kind, handoff, instead, look: draft?.look, fields: inputs.map((i) => i.value) };
      return s.storeDraft();
    };
    here.drop = () => {
      clearTimeout(timer);
      if (!s.draft) return;
      s.draft = null;
      s.storeDraft();
    };
    const seen = seenBefore(s, base?.path);
    const typed = () => `${title.value}\n${body.value}`;
    const looks = kind !== 'recipe' && kind !== 'about';
    if (looks) seen.look(typed());
    const oninput = () => {
      clearTimeout(timer);
      timer = setTimeout(here.flush, 800);
      if (looks) seen.soon(typed());
    };

    const split = (v) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))];
    const submit = h('button', { class: 'primary', title: 'Shortcut: Ctrl+S' }, 'Save');

    const onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      error.textContent = '';
      if (!title.value.trim() && !isNote) { error.textContent = 'Add a title.'; title.focus(); return; }
      if (!body.value.trim()) { error.textContent = isCase ? 'Paste the handoff note.' : isNote || book ? 'Write something first.' : 'Write the prompt.'; body.focus(); return; }
      const page = book && C.cleanPage(body.value, book.outline);
      if (book && C.isEmptyPage(page)) { error.textContent = 'Fill in at least one part.'; body.focus(); return; }
      if (date?.validity.badInput) { error.textContent = 'Finish the date, or press Today.'; date.focus(); return; }
      const found = C.findSecrets(inputs.map((i) => i.value).join('\n'));
      if (found.length) {
        const ok = await ask('This may contain a secret', `It looks like it includes ${found.join(' and ')}. Anything saved to GitHub stays in its history, even if you delete it later.`,
          [['Back to editing', null, 'primary'], ['Save anyway', true]]);
        if (!ok) return;
      }
      const name = title.value.trim() || C.titleFrom(body.value);
      const text = C.writeNote({
        ...note,
        title: name,
        tags: split(tags.value),
        aliases: split(aliases.value),
        body: handoff ? C.addHandoff(note.body, body.value, today()) : book ? page : body.value,
        status: isCase ? note.status || 'open' : note.status,
        extra: (note.extra || []).filter((l) => l !== 'sample: true'),
        date: date ? date.value || today() : note.date,
        created: note.created || (isNote ? stamp() : today()),
        updated: today(),
      });
      submit.disabled = true;
      submit.textContent = 'Saving...';
      const path = base ? base.path : C.newPath(kind, name, s.items.map((i) => i.path));
      const saved = await save(s, path, base ? base.sha : null, text, `${base ? 'Update' : 'Add'} ${name}`);
      submit.disabled = false;
      submit.textContent = 'Save';
      if (saved) {
        // A sticky goes back to the other stickies, a new one where it can be seen: first.
        if (view === here) await go(isNote && place.name === 'wall' ? (base ? place : { name: 'wall' }) : { name: 'note', path: saved.path }, { force: true });
        else if (s === space) renderList();
        const grown = instead && s.find(instead);
        if (grown) { tweak(s, instead, { archived: today() }); if (s === space) renderList(); }
        toast(`${s.conn ? 'Saved to GitHub' : 'Saved in this browser'}${grown ? '. The sticky is in the Archive' : ''}`);
      }
    };

    setTimeout(() => {
      const first = handoff || (isNote && !item) || (book && !draft && title.value) ? body : title;
      first.focus({ preventScroll: first === body });
      if (here.from && !instead && (book ? first === body : true)) first.select(); // so pasting replaces the outline
    });
    const form = h('form', { class: 'stack', onsubmit, oninput, novalidate: true },
      h('h1', {}, handoff ? 'Paste newer handoff' : `${base ? 'Edit' : 'New'} ${book ? book.one : kind}`),
      field('Title', isNote ? 'Optional. Left empty, the first line is used.' : null, title),
      date && h('div', { class: 'field' }, h('label', { for: 'date' }, book.dated),
        h('div', { class: 'row' }, date, button('Today', () => {
          date.value = today();
          date.dispatchEvent(new Event('input', { bubbles: true })); // so the draft keeps it
        }))),
      field(isCase ? 'Handoff note' : isNote ? 'Note' : book ? 'Page' : 'Prompt',
        handoff ? 'The current note moves to "Earlier handoffs" and stays searchable.'
          : isCase ? 'Remove passwords, keys, names and internal addresses.'
            : kind === 'about' ? 'It goes to every AI you paste it into, so leave out your name, employer and customers. Hints in brackets disappear when you save.'
            : book ? 'Fill in what you know and leave the rest. Hints in brackets disappear when you save.'
            : isNote ? "Don't keep passwords, bank details or ID numbers here."
            : 'Use {{double braces}} for parts that change each time.', body),
      seen.el,
      field('Tags', 'Separate with commas.', tags),
      field('Also find it by', 'Words you might search for instead, separated by commas.', aliases),
      error,
      h('div', { class: 'row' }, submit,
        button('Cancel', () => go(here.leaveTo), '', { title: 'Shortcut: Esc' })));
    here.leaveTo = here.origin || (item ? { name: 'note', path: item.path } : place);
    here.save = () => form.requestSubmit();
    return form;
  }

  function settingsPage() {
    const s = space;
    const other = s === spaces.personal ? spaces.official : spaces.personal;
    const repo = h('input', { placeholder: 'your-name/my-prompts', value: s.conn ? `${s.conn.owner}/${s.conn.repo}` : '', autocomplete: 'off', spellcheck: 'false' });
    const token = h('input', { type: 'password', autocomplete: 'off', placeholder: 'github_pat_...' });
    const remember = h('input', { type: 'checkbox' });
    const upload = h('input', { type: 'checkbox' });
    remember.checked = s.conn ? s.connStore === localStorage : true;
    upload.checked = true;
    const error = h('p', { class: 'error', role: 'alert' });
    const submit = h('button', { class: 'primary' }, s.conn ? 'Replace connection' : 'Connect');
    const lock = lockSection();
    isDirty = () => !!token.value || lock.typed();

    const onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      error.textContent = '';
      const where = C.parseRepo(repo.value);
      if (!where) { error.textContent = 'Enter the repo as owner/name, for example your-name/my-prompts.'; return; }
      if (!token.value.trim()) { error.textContent = 'Paste the token.'; return; }
      if (/^gh[pousr]_/.test(token.value.trim()) && !(await ask('This token can reach more than this repo',
        'It is an older type that usually opens every repo you have. A fine-grained token, starting with github_pat_, can be limited to this one.',
        [['Use another token', null, 'primary'], ['Use it anyway', true, 'danger']]))) return;
      const key = (x) => `${x.owner}/${x.repo}`.toLowerCase();
      if (other.conn && key(other.conn) === key(where)) {
        error.textContent = `The ${NAMES[other.id]} space already uses this repo. Use a separate one.`;
        return;
      }
      const here = view;
      submit.disabled = true;
      submit.textContent = 'Connecting...';
      try {
        const conn = { ...where, token: token.value.trim(), items: [], usage: {}, synced: Date.now() };
        const info = await new C.GitHub(conn).repo();
        if (!info.private) throw new Error('This repo is public, so anyone could read your notes. Make it private first.');
        conn.branch = info.default_branch;
        conn.items = await new C.GitHub(conn).pull([]);
        if (s.conn && key(s.conn) === key(where)) {
          conn.usage = s.conn.usage;
          for (const l of s.late()) { // changes made while the old token had stopped working
            const at = conn.items.findIndex((i) => i.path === l.path);
            if (at < 0 && !l.sha) conn.items.push(l);
            else if (at >= 0 && conn.items[at].sha === l.sha) conn.items[at] = l;
          }
        }
        s.connect(conn, remember.checked);
        if (s === space) renderTop();
        setStatus(s, 'Synced with GitHub');
        token.value = '';
        const ok = !upload.checked || await uploadWaiting(s);
        if (view === here) await go({ name: 'home' }, { force: true });
        else if (s === space) renderList();
        if (ok) toast('Connected to GitHub');
      } catch (err) {
        error.textContent = err.message;
      }
      submit.disabled = false;
      submit.textContent = s.conn ? 'Replace connection' : 'Connect';
    };

    const waiting = s.waiting().length;
    return h('div', { class: 'stack' }, back(),
      h('h1', {}, `${NAMES[s.id]} space: GitHub`),
      s.conn
        ? h('p', {}, `Connected to ${s.conn.owner}/${s.conn.repo}.`)
        : h('p', { class: 'soft' }, 'You are in demo mode. Notes are saved only in this browser until you connect a private repo.'),
      s.id === 'official' && h('p', { class: 'warn' }, 'Use only a repo and account your employer approves for work data.'),
      waiting > 0 && h('div', { class: 'row' },
        h('span', {}, `${waiting} note${waiting > 1 ? 's' : ''} from before you connected ${waiting > 1 ? 'are' : 'is'} only in this browser.`),
        button('Upload to GitHub', async () => {
          if (await uploadWaiting(s)) toast('Uploaded');
          if (s === space && view.name === 'settings') go({ name: 'settings' });
        })),
      h('form', { class: 'stack', onsubmit, novalidate: true },
        h('label', { class: 'field' }, h('span', {}, 'Private repo'), repo),
        h('label', { class: 'field' }, h('span', {}, 'Fine-grained token'),
          h('small', {}, 'Give it access to this one repo only, with the permission "Contents: Read and write".'), token),
        h('label', { class: 'check' }, remember, h('span', {}, 'Stay connected on this device',
          h('br'), h('span', { class: 'soft small' }, 'Turn this off on a shared computer. The token and downloaded notes are then cleared when you close the tab.'))),
        !s.conn && h('label', { class: 'check' }, upload, h('span', {}, 'Upload the starter recipes and notes I made in demo mode')),
        error,
        h('div', { class: 'row' }, submit)),
      lock.element,
      s.conn && h('div', { class: 'stack' },
        h('h2', {}, 'Disconnect this device'),
        h('p', { class: 'soft' }, 'Removes the token and downloaded notes from this browser. Your notes stay on GitHub.'),
        h('div', { class: 'row' }, button('Disconnect', async () => {
          await sendLate(s);
          await s.queue;
          const left = s.late().length;
          if (left && !(await ask('Some changes are not on GitHub yet', `${left} small ${left === 1 ? 'change' : 'changes'} would be lost.`,
            [['Stay connected', null, 'primary'], ['Disconnect anyway', true, 'danger']]))) return;
          s.disconnect();
          renderTop();
          go({ name: 'home' }, { force: true });
          toast('Disconnected');
        }, 'danger'))),
      h('p', { class: 'soft small' }, `App version ${VERSION}`));
  }

  // ---------- Lock ----------

  const secretInput = (kind) => h('input', { type: 'password', autocomplete: kind });

  function lockSection() {
    const had = !!key;
    const old = secretInput('current-password');
    const first = secretInput('new-password');
    const second = secretInput('new-password');
    const error = h('p', { class: 'error', role: 'alert' });
    const submit = h('button', { class: had ? '' : 'primary' }, had ? 'Change passphrase' : 'Turn on lock');
    const label = submit.textContent;
    const fields = [old, first, second];

    const onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      error.textContent = '';
      if (first.value.length < 12) { error.textContent = 'Use at least 12 characters. Four unrelated words work well.'; return; }
      if (first.value !== second.value) { error.textContent = "The two passphrases don't match."; return; }
      submit.disabled = true;
      submit.textContent = 'Encrypting...';
      const here = view;
      try {
        if (had && !(await C.openLock(old.value, JSON.parse(lockRaw)))) throw new Error("The current passphrase isn't right.");
        await changeLock(await C.createLock(first.value));
        fields.forEach((f) => { f.value = ''; });
        renderTop();
        if (view === here) await go({ name: 'home' }, { force: true });
        toast(had ? 'Passphrase changed' : 'Lock is on');
        if (!had && Object.values(spaces).some((s) => s.conn)) {
          await ask('Lock is on. Now replace your token',
            'The browser may keep traces of the old, unencrypted token on disk for a while. On GitHub, open the token and choose Regenerate, then paste the new one in Settings here. The old one stops working.',
            [['Got it', true, 'primary']]);
        }
      } catch (err) {
        error.textContent = err.message;
      }
      submit.disabled = false;
      submit.textContent = label;
    };

    const element = h('form', { class: 'stack', onsubmit, novalidate: true },
      h('h2', {}, 'Passphrase lock'),
      h('p', { class: 'soft' }, had
        ? `On for both spaces in this browser. It locks when you close or reload the app, or after ${IDLE_MINUTES} minutes without use. Anything you were typing is kept as a draft.`
        : "Encrypts the token and notes of both spaces in this browser. You'll type the passphrase each time you open the app. It can't be recovered, but notes on GitHub stay safe if you forget it."),
      had && h('label', { class: 'field' }, h('span', {}, 'Current passphrase'), old),
      h('label', { class: 'field' }, h('span', {}, 'New passphrase'), h('small', {}, 'At least 12 characters.'), first),
      h('label', { class: 'field' }, h('span', {}, 'New passphrase again'), second),
      error,
      h('div', { class: 'row' }, submit,
        had && button('Turn off lock', async () => {
          const ok = await ask('Turn off the lock?', 'Your token and notes will be stored unencrypted in this browser.',
            [['Keep it on', null, 'primary'], ['Turn off', true, 'danger']]);
          if (!ok) return;
          try {
            if (!(await C.openLock(old.value, JSON.parse(lockRaw)))) throw new Error('Enter the current passphrase first.');
            await changeLock(null);
            renderTop();
            await go({ name: 'home' }, { force: true });
            toast('Lock is off');
          } catch (err) { error.textContent = err.message; }
        }, 'danger')));
    return { element, typed: () => fields.some((f) => f.value) };
  }

  function lockScreen() {
    document.body.classList.add('locked');
    const pass = secretInput('current-password');
    pass.id = 'pass';
    const keyhole = h('span', { class: 'keyhole' });
    const padlock = h('div', { class: 'padlock', 'aria-hidden': 'true' }, h('span', { class: 'shackle' }), h('span', { class: 'case' }, keyhole));
    const message = h('p', { class: 'error', role: 'alert' });
    const caps = h('p', { class: 'small soft', role: 'status' });
    const submit = h('button', { class: 'primary' }, 'Unlock');
    const show = button('Show', () => {
      const hidden = pass.type === 'password';
      pass.type = hidden ? 'text' : 'password';
      show.textContent = hidden ? 'Hide' : 'Show';
      pass.focus();
    }, '', { 'aria-label': 'Show or hide the passphrase' });

    let turns = 0;
    let misses = 0;
    pass.addEventListener('input', () => {
      message.textContent = '';
      padlock.classList.remove('wrong');
      turns = pass.value ? turns + 1 : 0;
      keyhole.style.transform = `rotate(${turns * 30}deg)`; // the keyhole turns as you type
    });
    ['keydown', 'keyup'].forEach((type) => pass.addEventListener(type, (e) => {
      caps.textContent = e.getModifierState?.('CapsLock') ? 'Caps Lock is on.' : '';
    }));

    const onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      if (!pass.value) { message.textContent = 'Type your passphrase.'; pass.focus(); return; }
      message.textContent = '';
      submit.disabled = true;
      submit.textContent = 'Unlocking...';
      padlock.classList.remove('wrong');
      padlock.classList.add('working');
      let opened = null;
      try { opened = await C.openLock(pass.value, JSON.parse(lockRaw)); } catch { /* shown as a wrong passphrase */ }
      padlock.classList.remove('working');
      if (opened) {
        key = opened;
        pass.type = 'password';
        pass.value = '';
        submit.textContent = 'Unlocked';
        padlock.classList.add('open');
        await Promise.all([loadAll(), sleep(450)]);
        begin();
        return;
      }
      misses++;
      padlock.classList.add('wrong');
      message.textContent = misses < 3 ? "That passphrase isn't right."
        : "That passphrase isn't right. Press Show to check your typing. Each browser has its own passphrase.";
      submit.disabled = false;
      submit.textContent = 'Unlock';
      pass.focus();
      pass.select();
    };

    const forgot = button('Forgot it?', async () => {
      const ok = await ask("Erase this browser's copy?",
        "The passphrase can't be recovered. Erasing removes the token and notes from this browser, and you can then connect again with a new token. Notes on GitHub are safe. Notes never uploaded to GitHub will be lost.",
        [['Cancel', null, 'primary'], ['Erase', true, 'danger']]);
      if (!ok) return;
      for (const store of [localStorage, sessionStorage]) {
        Object.keys(store).filter((k) => k.startsWith('prompts.')).forEach((k) => store.removeItem(k));
      }
      location.reload();
    }, 'plain');

    const time = h('div', { class: 'clock', 'aria-hidden': 'true' });
    const date = h('p', { class: 'soft' });
    const tick = () => {
      const now = new Date();
      time.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[ap]m$/i, '');
      date.textContent = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    };
    tick();
    const ticking = setInterval(() => (time.isConnected ? tick() : clearInterval(ticking)), 1000);
    $('top').replaceChildren();
    $('main').replaceChildren(h('form', { class: 'stack lockform', onsubmit, novalidate: true },
      padlock, date, time,
      h('h1', {}, greeting()),
      h('div', { class: 'field' },
        h('label', { for: 'pass' }, 'Passphrase'),
        h('div', { class: 'reveal' }, pass, show)),
      caps, message,
      submit, forgot));
    pass.focus();
  }

  let lastUse = Date.now();
  function lockIfIdle() {
    if (!key || !ready || Date.now() - lastUse <= IDLE_MINUTES * 60000) return false;
    lockNow();
    return true;
  }
  // Checked before the timer restarts: after sleep, the first click must lock, not unlock more time.
  ['pointerdown', 'keydown', 'wheel'].forEach((type) =>
    document.addEventListener(type, (e) => {
      if (lockIfIdle()) e.stopImmediatePropagation(); else lastUse = Date.now();
    }, { passive: true, capture: true }));
  setInterval(lockIfIdle, 15000);
  document.addEventListener('visibilitychange', lockIfIdle);
  window.addEventListener('pageshow', lockIfIdle);

  // ---------- Start ----------

  $('q').addEventListener('input', renderList);
  $('q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && !e.ctrlKey) { const first = results()[0]; if (first) go({ name: 'note', path: first.path }); }
    if (e.key === 'ArrowDown') { e.preventDefault(); $('list').querySelector('button')?.focus(); }
  });
  $('list').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...$('list').querySelectorAll('button')];
    const to = all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
    const turned = to < 0 ? page - 1 : to >= all.length ? page + 1 : page;
    if (turned !== page && turned >= 0 && turned < pagesIn(results().length)) { // past the end: on to the next page
      turnTo(turned);
      const fresh = $('list').querySelectorAll('button');
      fresh[to < 0 ? fresh.length - 1 : 0].focus();
      return;
    }
    (to < 0 ? $('q') : all[Math.min(to, all.length - 1)]).focus();
  });

  const SHORTCUTS = [
    ['/ or Ctrl+K', 'Search'], ['1 2 3 4 5', 'Show all, recipes, cases, notes, Playbook'], ['J and K', 'Next and previous in the list'],
    ['Q', 'Quick sticky'], ['N', 'New note'], ['R', 'New recipe'], ['C', 'New case'], ['P', 'New Playbook page'],
    ['Ctrl+Enter', 'Copy the open note, or save while editing'], ['E', 'Edit'], ['F', 'Favorite'],
    ['Ctrl+S', 'Save while editing'], ['Esc', 'Cancel or go back'],
    ['S', 'Refresh from GitHub'], ['O', 'Switch Personal and Official'], ['L', 'Lock now'], ['T', 'Light or dark theme'], ['?', 'Show this list'],
  ];
  function showShortcuts() {
    ask('Keyboard shortcuts', h('div', { class: 'stack' },
      h('p', { class: 'soft' }, 'Single letters work when you are not typing in a box.'),
      h('dl', { class: 'shortcuts' }, SHORTCUTS.flatMap(([k, what]) => [h('dt', {}, k), h('dd', {}, what)]))),
    [['Close', null, 'primary']]);
  }

  async function step(by) {
    if (view.name === 'home') await browse('all');
    const rows = results();
    if (!rows.length) return;
    const at = rows.findIndex((r) => r.path === view.path);
    const to = at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + by));
    if (to === at) return;
    go({ name: 'note', path: rows[to].path }).then(() =>
      $('list').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }));
  }

  const LETTERS = {
    q: quickSticky,
    n: () => go({ name: 'edit', kind: 'note' }),
    r: () => go({ name: 'edit', kind: 'recipe' }),
    c: () => go({ name: 'edit', kind: 'case' }),
    p: createPage,
    5: () => go({ name: 'shelf' }),
    e: () => view.edit?.(),
    f: () => view.favorite?.(),
    j: () => step(1),
    k: () => step(-1),
    s: () => sync(space),
    o: () => switchTo(space === spaces.personal ? spaces.official : spaces.personal),
    l: () => lockNow(true),
    t: flipTheme,
    '?': showShortcuts,
  };
  ['all', 'recipe', 'case', 'note'].forEach((id, i) => {
    LETTERS[i + 1] = () => (id === 'note' ? openNotes() : browse(id));
  });
  document.addEventListener('keydown', (e) => {
    if (!ready || $('ask').open || e.isComposing || e.repeat) return;
    const mod = e.ctrlKey || e.metaKey;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && mod && !e.shiftKey && !e.altKey)) {
      e.preventDefault();
      if (view.find) view.find();
      else if (document.body.classList.contains('alone')) go({ name: 'wall' }).then((ok) => ok && view.find());
      else if (!$('q').offsetParent) browse(filter, { search: true }); // the list is hidden on this screen
      else { $('q').focus(); $('q').select(); }
    } else if (mod && !e.altKey && e.key === 'Enter') {
      if (view.save) { e.preventDefault(); view.save(); } else view.copy?.();
    } else if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault(); // never the browser's own "save page"
      view.save?.();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (document.activeElement === $('q') && $('q').value) { $('q').value = ''; renderList(); return; }
      if (typing && view.name !== 'edit') { document.activeElement.blur(); return; }
      if (view.name !== 'home') go(view.leaveTo || (isTop() ? { name: 'home' } : place));
    } else if (!typing && !mod && !e.altKey && Object.keys(LETTERS).includes(e.key.toLowerCase())) {
      e.preventDefault();
      LETTERS[e.key.toLowerCase()]();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    // Without "Stay connected", closing the tab clears everything, also what still has to be uploaded.
    if (isDirty() || Object.values(spaces).some((s) => s.conn && s.connStore === sessionStorage && s.late().length)) e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && ready) Object.values(spaces).forEach(sendLate); });
  // Another tab changed something: pick it up.
  window.addEventListener('storage', (e) => {
    if (e.key === LOCK || e.key === null) { if (!isDirty()) location.reload(); return; }
    if (e.key === LOCK_ALL) { if (ready) lockNow(); return; }
    if (!e.key.startsWith('prompts.')) return;
    const s = spaces[e.key.split('.')[1]];
    if (!ready || !s || !/\.(local|github)$/.test(e.key)) return;
    inOrder(s.load).then(() => { if (s === space && ready) { renderTop(); renderList(); refreshNote(); } });
  });
  window.addEventListener('focus', () => {
    if (!ready || lockIfIdle()) return;
    syncIfOld();
  });

  const loadAll = () => Promise.all(Object.values(spaces).map((s) => s.load()));

  function begin() {
    if (key) Object.values(spaces).forEach((s) => s.store()); // encrypts a token this tab held from before the lock
    ready = true;
    document.body.dataset.view = 'home';
    lastUse = Date.now();
    document.body.classList.remove('locked');
    renderTop();
    renderList();
    renderMain();
    resumeDraft();
    sync(space, true);
  }

  if (lockRaw) lockScreen(); else loadAll().then(begin);
})();
