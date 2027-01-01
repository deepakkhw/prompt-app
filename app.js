(function () {
  'use strict';
  const C = window.Core;
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  // Another page must not be able to show this one inside itself and trick clicks out of you.
  let refusal = window.top !== window.self && 'Open this app in its own tab.';
  try { localStorage.getItem('prompts.space'); } catch {
    refusal = 'This browser is blocking storage for this page, so the app cannot run. Allow site data, then reload.';
  }
  if (refusal) {
    document.body.classList.add('locked', 'reading');
    $('main').textContent = refusal;
    return;
  }

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
        h('div', { class: 'row' }, choices.map(([label, value, cls]) =>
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
  async function lockNow() {
    if (!key || locking) return;
    locking = true;
    if (view.name === 'edit' && isDirty() && !(await view.flush())) {
      locking = false;
      toast("Not locked: your draft couldn't be stored. Save or discard it first.");
      return;
    }
    ready = false;
    isDirty = () => false;
    view = { name: 'home' };
    document.body.classList.add('locked');
    $('main').replaceChildren();
    $('top').replaceChildren();
    if ($('ask').open) $('ask').close();
    await Promise.race([Promise.all([...Object.values(spaces).map((s) => s.queue), writing]), sleep(10000)]);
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
      get items() { return s.data.items; },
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
      put(item) {
        const items = s.items.filter((i) => i.path !== item.path);
        items.push(item);
        s.data.items = items;
        return s.store();
      },
      drop(path) {
        s.data.items = s.items.filter((i) => i.path !== path);
        delete s.data.usage[path];
        return s.store();
      },
      find(path) { return s.items.find((i) => i.path === path); },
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

  const spaces = { personal: makeSpace('personal'), official: makeSpace('official') };
  let space = localStorage.getItem('prompts.space') === 'official' ? spaces.official : spaces.personal;
  let filter = 'all';
  let view = { name: 'home' };
  let isDirty = () => false;

  async function mayLeave() {
    if (!isDirty()) return true;
    return (await ask('Discard your changes?', "You have changes that aren't saved.",
      [['Keep editing', null, 'primary'], ['Discard', true, 'danger']])) === true;
  }

  // The browser's Back button returns to the list instead of leaving the app.
  let pushed = false;
  window.addEventListener('popstate', async () => {
    if (!pushed || !ready) return;
    pushed = false;
    if (!(await go({ name: 'home' }))) { pushed = true; history.pushState(null, ''); }
  });

  async function go(next, { force } = {}) {
    if (!force && !(await mayLeave())) return false;
    if (view.name === 'edit') view.drop();
    isDirty = () => false;
    view = next;
    const reading = next.name !== 'home' || !!next.open;
    document.body.classList.toggle('reading', reading);
    if (reading && !pushed) { pushed = true; history.pushState(null, ''); }
    else if (!reading && pushed) { pushed = false; history.back(); }
    renderList();
    renderMain();
    $('main').scrollTop = 0;
    return true;
  }

  // ---------- Sync ----------

  function setStatus(s, text, bad) {
    s.status = text;
    s.bad = !!bad;
    const el = $('sync'); // only the text changes, so a click in progress isn't lost
    if (s !== space || !el) return;
    el.textContent = text;
    el.className = s.bad ? 'bad' : '';
  }

  // Redraws an open note only if it really changed.
  function refreshNote() {
    if (view.name === 'note' && view.item?.text !== space.find(view.path)?.text) renderMain();
  }

  async function sync(s, quiet) {
    if (!s.conn) return;
    setStatus(s, 'Checking GitHub...');
    await s.enqueue(async () => {
      const conn = s.conn;
      if (!conn) return;
      try {
        const info = await s.client().repo();
        conn.exposed = !info.private;
        if (conn.exposed) throw new C.GitHubError('public', `${conn.owner}/${conn.repo} is now public, so anyone can read your notes. Saving is stopped. Make the repo private on GitHub, then press Refresh.`);
        conn.branch = info.default_branch;
        const items = await s.client().pull(conn.items);
        if (s.conn !== conn) { setStatus(s, s.conn ? 'Synced with GitHub' : ''); return; } // replaced meanwhile
        // Keep unchanged objects, so an open note isn't redrawn while you fill it in.
        const old = new Map(conn.items.map((i) => [i.path, i]));
        const same = items.length === old.size && items.every((i) => old.get(i.path)?.sha === i.sha);
        conn.items = items.map((i) => (old.get(i.path)?.sha === i.sha ? old.get(i.path) : i));
        conn.synced = Date.now();
        s.store();
        setStatus(s, 'Synced with GitHub');
        if (!quiet) toast('Up to date');
        if (s === space && !same) { renderList(); refreshNote(); }
      } catch (e) {
        setStatus(s, { network: 'Offline: showing saved copy', public: 'Repo is public' }[e.kind] || 'Sync failed', true);
        if (!quiet || e.kind === 'auth' || e.kind === 'public') toast(e.message);
      }
    });
  }

  // Returns the saved item, or null if it wasn't saved (the editor then stays open).
  async function save(s, path, baseSha, text, message) {
    if (!s.conn) {
      const item = { path, sha: null, text };
      return (await s.put(item)) ? item : null;
    }
    if (s.conn.exposed) { toast('Not saved: this repo is public. Make it private on GitHub, then press Refresh.'); return null; }
    try {
      return await s.enqueue(async () => {
        const item = await s.client().put(path, text, baseSha, message);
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
        return save(s, C.newPath(C.kindOf(path), copyTitle, taken), null,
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
        const path = same ? C.newPath(C.kindOf(item.path), note.title, s.items.map((i) => i.path)) : item.path;
        try {
          await s.enqueue(async () => s.put(await s.client().put(path, item.text, null, `Add ${note.title}`)));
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

  function renderTop() {
    document.body.dataset.space = space.id;
    $('top').replaceChildren(
      button('Prompts and cases', () => go({ name: 'home', open: true }), 'plain name'),
      h('div', { class: 'switch', role: 'group', 'aria-label': 'Space' }, Object.values(spaces).map((s) =>
        button(NAMES[s.id], () => switchTo(s), '', { 'aria-pressed': String(s === space) }))),
      h('span', { class: 'grow' }),
      h('span', { id: 'sync', class: space.bad ? 'bad' : '' },
        space.conn ? space.status || 'Connected to GitHub' : 'Demo: saved only in this browser'),
      ...(space.conn ? [button('Refresh', () => sync(space), '', { title: 'Shortcut: S' })] : []),
      button(space.conn ? 'Settings' : 'Connect GitHub', () => go({ name: 'settings' })),
      ...(key ? [button('Lock', () => lockNow(), '', { title: 'Shortcut: L' })] : []),
    );
  }

  async function switchTo(s) {
    if (s === space || !(await go({ name: 'home' }))) return;
    space = s;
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

  function results() {
    const entries = space.items
      .filter((i) => filter === 'all' || C.kindOf(i.path) === filter)
      .map((item) => ({ path: item.path, note: noteOf(item) }));
    return C.search(entries, $('q').value, space.data.usage);
  }

  function renderList() {
    const focused = document.activeElement?.dataset.k;
    $('filters').replaceChildren(...[['all', 'All'], ['recipe', 'Recipes'], ['case', 'Cases'], ['note', 'Notes']].map(([id, label]) =>
      button(label, () => { filter = id; renderList(); }, 'plain', { 'aria-pressed': String(filter === id), 'data-k': id })));
    const rows = results();
    $('list').replaceChildren(...(rows.length ? rows.map(({ path, note }) => {
      const kind = { recipe: 'Recipe', note: 'Note', case: note.status === 'solved' ? 'Case, solved' : 'Case, open' }[C.kindOf(path)];
      return h('li', {}, button([
        h('strong', {}, (note.favorite ? '★ ' : '') + note.title),
        h('small', {}, [kind, ...note.tags].join(' · ')),
      ], () => go({ name: 'note', path }), '', { 'aria-current': String(view.path === path), 'data-k': path }));
    }) : [h('li', { class: 'none' }, $('q').value ? 'Nothing matches. Try fewer or different words.' : 'Nothing here yet.')]));
    $('new').replaceChildren(
      button('New note', () => go({ name: 'edit', kind: 'note' }), '', { title: 'Shortcut: N' }),
      button('New recipe', () => go({ name: 'edit', kind: 'recipe' }), '', { title: 'Shortcut: R' }),
      button('New case', () => go({ name: 'edit', kind: 'case' }), '', { title: 'Shortcut: C' }));
    // Redrawing replaces the buttons, so give the keyboard its place back.
    if (focused) [...$('side').querySelectorAll('[data-k]')].find((b) => b.dataset.k === focused)?.focus();
  }

  // ---------- Main pages ----------

  const back = () => button('Back to list', () => go({ name: 'home' }), 'back');

  function renderMain() {
    const page = { home: homePage, note: notePage, edit: editPage, settings: settingsPage }[view.name]();
    $('main').replaceChildren(page);
  }

  function homePage() {
    const step = (title, text, btn) => h('li', {}, h('div', {}, h('h2', {}, title), h('p', { class: 'soft' }, text)), btn);
    const open = !key && Object.values(spaces).some((s) => s.conn);
    return h('div', { class: 'stack' }, back(),
      open && h('div', { class: 'warn row' },
        h('span', {}, "Your GitHub token isn't encrypted in this browser."),
        button('Set a passphrase', () => go({ name: 'settings' }))),
      h('h1', {}, 'Switching to another AI?'),
      h('ul', { class: 'steps' },
        step('Get a handoff note', 'Paste this into the AI you are leaving. It will summarize everything so far.',
          button('Copy handoff request', () => copy(C.HANDOFF_REQUEST, 'Copied. Paste it into the AI you are leaving.'), 'primary')),
        step('Save it as a case', "Paste the AI's note here and check that nothing private is left in it.",
          button('New case', () => go({ name: 'edit', kind: 'case' }))),
        step('Continue anywhere', 'Open the case and copy it for the next AI, with instructions to carry on.',
          button('Show cases', () => { filter = 'case'; $('q').value = ''; go({ name: 'home' }); }))),
      h('p', { class: 'soft' }, 'For a new task, open a recipe, fill in the blanks and copy it. Save anything else worth remembering as a note.'),
      h('div', { class: 'row keys' }, button('Keyboard shortcuts', showShortcuts, '', { title: 'Shortcut: ?' })),
      space.id === 'official' && h('p', { class: 'warn' },
        'Official space: connect only a repo your employer approves for work data, and paste cases only into AIs approved for it.'));
  }

  function notePage() {
    const item = space.find(view.path);
    view.item = item;
    if (!item) return h('div', { class: 'stack' }, back(), h('p', {}, 'This note no longer exists.'));
    const note = noteOf(item);
    const kind = C.kindOf(item.path);
    const isCase = kind === 'case';
    const isRecipe = kind === 'recipe';
    const body = h('pre', { class: 'note' });
    const values = view.values ||= {}; // kept when the page is redrawn
    const blanks = isRecipe ? C.findBlanks(note.body) : [];

    const paint = () => {
      if (!isRecipe) { body.textContent = isCase ? C.latestHandoff(note.body) : note.body; return; }
      const text = C.fillBlanks(note.body, values);
      body.replaceChildren(...text.split(/(\{\{[^{}]+\}\})/).map((part) =>
        (/^\{\{/.test(part) ? h('mark', {}, part) : part)));
    };
    paint();

    const copyNote = async () => {
      const s = space;
      const text = isCase ? C.continuePrompt(note.title, note.body) : isRecipe ? C.fillBlanks(note.body, values) : note.body;
      const left = blanks.filter((b) => !(values[b] || '').trim()).length;
      if (await copy(text, left ? `Copied with ${left} blank${left > 1 ? 's' : ''} still empty` : kind === 'note' ? 'Copied' : 'Copied. Paste it into any AI.')) {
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
    Object.assign(view, { copy: copyNote, edit, favorite });

    const earlier = isCase && note.body.slice(note.body.indexOf('<!-- earlier handoffs -->') + 25).trim();
    const other = space === spaces.personal ? spaces.official : spaces.personal;

    return h('div', { class: 'stack' }, back(),
      h('div', { class: 'stack' },
        h('h1', {}, note.title),
        h('div', { class: 'row' },
          isCase && h('span', { class: 'soft' }, note.status === 'solved' ? 'Solved case' : 'Open case'),
          note.updated && h('span', { class: 'soft' }, `Updated ${note.updated}`),
          note.tags.map((t) => button(t, () => { $('q').value = t; renderList(); document.body.classList.remove('reading'); }, 'tag')))),
      blanks.length > 0 && h('div', { class: 'stack' }, blanks.map((b) => h('label', { class: 'field' },
        h('span', {}, b[0].toUpperCase() + b.slice(1)),
        h('textarea', { value: values[b] || '', rows: Math.min(10, (values[b] || '').split('\n').length), oninput: (e) => {
          values[b] = e.target.value;
          e.target.rows = Math.min(10, e.target.value.split('\n').length);
          paint();
        } })))),
      h('div', { class: 'row' },
        button({ case: 'Copy for next AI', recipe: 'Copy prompt', note: 'Copy note' }[kind], copyNote, 'primary', { title: 'Shortcut: Ctrl+Enter' }),
        kind === 'note' && button('Copy for AI', () =>
          copy(C.notePrompt(note.title, note.body), 'Copied. Paste it into any AI and add your request at the end.')),
        isCase && button('Paste newer handoff', once(() => go({ name: 'edit', path: item.path, handoff: true }))),
        isCase && (note.status === 'solved'
          ? button('Reopen', () => change({ status: 'open', updated: today() }, `Reopen ${note.title}`))
          : button('Mark solved', () => change({ status: 'solved', updated: today() }, `Solve ${note.title}`))),
        button('Edit', edit, '', { title: 'Shortcut: E' }),
        button(note.favorite ? 'Remove favorite' : 'Favorite', favorite, '', { title: 'Shortcut: F' }),
        isRecipe && button(`Copy to ${NAMES[other.id]}`, () => copyAcross(item, note, other)),
        button('Delete', once(() => removeNote(item, note)), 'danger')),
      body,
      isCase && note.body.includes('<!-- earlier handoffs -->') && h('details', {},
        h('summary', {}, 'Earlier handoffs (not copied)'), h('pre', { class: 'note' }, earlier)));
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
      if (s.conn) await s.enqueue(() => s.client().remove(item.path, item.sha, `Delete ${note.title}`));
      s.drop(item.path);
      if (view === here) go({ name: 'home' }, { force: true });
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
    const note = item ? noteOf(item) : { title: '', tags: [], aliases: [], body: '', extra: [], status: '' };
    const draft = view.draft;
    const kind = item ? C.kindOf(item.path) : view.kind;
    const base = draft && draft.path ? { path: draft.path, sha: draft.sha } : item; // the version being edited
    const isCase = kind === 'case';
    const isNote = kind === 'note';
    const handoff = !!view.handoff && !!item;

    const title = h('input', { value: note.title, maxlength: 120, required: true });
    const tags = h('input', { value: note.tags.join(', ') });
    const aliases = h('input', { value: note.aliases.join(', ') });
    const body = h('textarea', { rows: 16, value: handoff ? '' : note.body });
    const error = h('p', { class: 'error', role: 'alert' });
    const field = (label, hint, input) => h('label', { class: 'field' }, h('span', {}, label), hint && h('small', {}, hint), input);
    const snapshot = () => JSON.stringify([title.value, tags.value, aliases.value, body.value]);
    const inputs = [title, tags, aliases, body];
    if (draft) inputs.forEach((input, i) => { input.value = draft.fields[i]; });
    const start = draft ? null : snapshot();
    isDirty = () => snapshot() !== start;

    // While you type, the text is kept as a draft, so locking or a closed tab doesn't lose it.
    let timer;
    const here = view;
    here.flush = () => {
      clearTimeout(timer);
      s.draft = { path: base?.path, sha: base?.sha, kind, handoff, fields: inputs.map((i) => i.value) };
      return s.storeDraft();
    };
    here.drop = () => {
      clearTimeout(timer);
      if (!s.draft) return;
      s.draft = null;
      s.storeDraft();
    };
    const oninput = () => { clearTimeout(timer); timer = setTimeout(here.flush, 800); };

    const split = (v) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))];
    const submit = h('button', { class: 'primary', title: 'Shortcut: Ctrl+S' }, 'Save');

    const onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      error.textContent = '';
      if (!title.value.trim() && !isNote) { error.textContent = 'Add a title.'; title.focus(); return; }
      if (!body.value.trim()) { error.textContent = isCase ? 'Paste the handoff note.' : isNote ? 'Write something first.' : 'Write the prompt.'; body.focus(); return; }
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
        body: handoff ? C.addHandoff(note.body, body.value, today()) : body.value,
        status: isCase ? note.status || 'open' : note.status,
        extra: (note.extra || []).filter((l) => l !== 'sample: true'),
        created: note.created || today(),
        updated: today(),
      });
      submit.disabled = true;
      submit.textContent = 'Saving...';
      const path = base ? base.path : C.newPath(kind, name, s.items.map((i) => i.path));
      const saved = await save(s, path, base ? base.sha : null, text, `${base ? 'Update' : 'Add'} ${name}`);
      submit.disabled = false;
      submit.textContent = 'Save';
      if (saved) {
        if (view === here) await go({ name: 'note', path: saved.path }, { force: true });
        else if (s === space) renderList();
        toast(s.conn ? 'Saved to GitHub' : 'Saved in this browser');
      }
    };

    setTimeout(() => (handoff || (isNote && !item) ? body : title).focus());
    const form = h('form', { class: 'stack', onsubmit, oninput, novalidate: true },
      h('h1', {}, handoff ? 'Paste newer handoff' : `${base ? 'Edit' : 'New'} ${kind}`),
      field('Title', isNote ? 'Optional. Left empty, the first line is used.' : null, title),
      field(isCase ? 'Handoff note' : isNote ? 'Note' : 'Prompt',
        handoff ? 'The current note moves to "Earlier handoffs" and stays searchable.'
          : isCase ? 'Remove passwords, keys, names and internal addresses.'
            : isNote ? "Don't keep passwords, bank details or ID numbers here."
            : 'Use {{double braces}} for parts that change each time.', body),
      field('Tags', 'Separate with commas.', tags),
      field('Also find it by', 'Words you might search for instead, separated by commas.', aliases),
      error,
      h('div', { class: 'row' }, submit,
        button('Cancel', () => go(here.leaveTo), '', { title: 'Shortcut: Esc' })));
    here.leaveTo = item ? { name: 'note', path: item.path } : { name: 'home' };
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
      const key = (x) => `${x.owner}/${x.repo}`.toLowerCase();
      if (other.conn && key(other.conn) === key(where)) {
        error.textContent = `The ${NAMES[other.id]} space already uses this repo. Use a separate one.`;
        return;
      }
      const here = view;
      submit.disabled = true;
      submit.textContent = 'Connecting...';
      try {
        const conn = { ...where, token: token.value.trim(), items: [], usage: {} };
        const info = await new C.GitHub(conn).repo();
        if (!info.private) throw new Error('This repo is public, so anyone could read your notes. Make it private first.');
        conn.branch = info.default_branch;
        conn.items = await new C.GitHub(conn).pull([]);
        if (s.conn && key(s.conn) === key(where)) conn.usage = s.conn.usage;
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
          await s.queue;
          s.disconnect();
          renderTop();
          go({ name: 'home' }, { force: true });
          toast('Disconnected');
        }, 'danger'))));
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
    document.body.classList.add('locked', 'reading');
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

    const hour = new Date().getHours();
    $('top').replaceChildren(h('span', { class: 'name' }, 'Prompts and cases'));
    $('main').replaceChildren(h('form', { class: 'stack lockform', onsubmit, novalidate: true },
      padlock,
      h('h1', {}, hour < 5 ? 'Working late?' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'),
      h('div', { class: 'field' },
        h('label', { for: 'pass' }, 'Passphrase'),
        h('div', { class: 'reveal' }, pass, show)),
      caps, message,
      h('div', { class: 'row' }, submit, forgot)));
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
    (to < 0 ? $('q') : all[Math.min(to, all.length - 1)]).focus();
  });

  const SHORTCUTS = [
    ['/ or Ctrl+K', 'Search'], ['1 2 3 4', 'Show all, recipes, cases, notes'], ['J and K', 'Next and previous in the list'],
    ['N', 'New note'], ['R', 'New recipe'], ['C', 'New case'],
    ['Ctrl+Enter', 'Copy the open note, or save while editing'], ['E', 'Edit'], ['F', 'Favorite'],
    ['Ctrl+S', 'Save while editing'], ['Esc', 'Cancel or go back'],
    ['S', 'Refresh from GitHub'], ['O', 'Switch Personal and Official'], ['L', 'Lock now'], ['?', 'Show this list'],
  ];
  function showShortcuts() {
    ask('Keyboard shortcuts', h('div', { class: 'stack' },
      h('p', { class: 'soft' }, 'Single letters work when you are not typing in a box.'),
      h('dl', { class: 'shortcuts' }, SHORTCUTS.flatMap(([k, what]) => [h('dt', {}, k), h('dd', {}, what)]))),
    [['Close', null, 'primary']]);
  }

  function step(by) {
    const rows = results();
    if (!rows.length) return;
    const at = rows.findIndex((r) => r.path === view.path);
    const to = at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + by));
    if (to === at) return;
    go({ name: 'note', path: rows[to].path }).then(() =>
      $('list').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }));
  }

  const LETTERS = {
    n: () => go({ name: 'edit', kind: 'note' }),
    r: () => go({ name: 'edit', kind: 'recipe' }),
    c: () => go({ name: 'edit', kind: 'case' }),
    e: () => view.edit?.(),
    f: () => view.favorite?.(),
    j: () => step(1),
    k: () => step(-1),
    s: () => sync(space),
    o: () => switchTo(space === spaces.personal ? spaces.official : spaces.personal),
    l: () => lockNow(),
    '?': showShortcuts,
  };
  ['all', 'recipe', 'case', 'note'].forEach((id, i) => {
    LETTERS[i + 1] = () => { filter = id; renderList(); };
  });
  document.addEventListener('keydown', (e) => {
    if (!ready || $('ask').open || e.isComposing || e.repeat) return;
    const mod = e.ctrlKey || e.metaKey;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && mod && !e.shiftKey && !e.altKey)) {
      e.preventDefault();
      if (view.name === 'note' || view.name === 'home') document.body.classList.remove('reading');
      $('q').focus();
      $('q').select();
    } else if (mod && !e.altKey && e.key === 'Enter') {
      if (view.save) { e.preventDefault(); view.save(); } else view.copy?.();
    } else if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault(); // never the browser's own "save page"
      view.save?.();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (document.activeElement === $('q') && $('q').value) { $('q').value = ''; renderList(); return; }
      if (typing && view.name !== 'edit') { document.activeElement.blur(); return; }
      if (view.name !== 'home') go(view.leaveTo || { name: 'home' });
    } else if (!typing && !mod && !e.altKey && Object.hasOwn(LETTERS, e.key.toLowerCase())) {
      e.preventDefault();
      LETTERS[e.key.toLowerCase()]();
    }
  });
  window.addEventListener('beforeunload', (e) => { if (isDirty()) e.preventDefault(); });
  // Another tab changed something: pick it up.
  window.addEventListener('storage', (e) => {
    if (e.key === LOCK || e.key === null) { if (!isDirty()) location.reload(); return; }
    if (!e.key.startsWith('prompts.')) return;
    const s = spaces[e.key.split('.')[1]];
    if (!ready || !s || !/\.(local|github)$/.test(e.key)) return;
    inOrder(s.load).then(() => { if (s === space && ready) { renderTop(); renderList(); refreshNote(); } });
  });
  window.addEventListener('focus', () => {
    if (!ready || lockIfIdle()) return;
    if (space.conn && Date.now() - (space.conn.synced || 0) > 300000) sync(space, true);
  });

  const loadAll = () => Promise.all(Object.values(spaces).map((s) => s.load()));

  function begin() {
    if (key) Object.values(spaces).forEach((s) => s.store()); // encrypts a token this tab held from before the lock
    ready = true;
    lastUse = Date.now();
    document.body.classList.remove('locked', 'reading');
    renderTop();
    renderList();
    renderMain();
    resumeDraft();
    sync(space, true);
  }

  if (lockRaw) lockScreen(); else loadAll().then(begin);
})();
