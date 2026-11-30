const listEl = document.getElementById('list');
const emptyEl = document.getElementById('empty');
const searchEl = document.getElementById('search');
const statusEl = document.getElementById('status');
const privateBtn = document.getElementById('private-toggle');
const purgeBtn = document.getElementById('purge-btn');

let privateMode = false;
let debounceTimer = null;

function fmtTime(ts) {
  try { return new Date(ts).toLocaleString(); } catch { return String(ts); }
}

function isExpired(e) {
  return e.expiresAt != null && e.expiresAt <= Date.now();
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function load() {
  const q = searchEl.value.trim();
  const url = q ? `/api/entries?q=${encodeURIComponent(q)}` : '/api/entries';
  try {
    const data = await api(url);
    privateMode = data.privateMode;
    privateBtn.classList.toggle('active', privateMode);
    render(data.entries);
    statusEl.textContent = `${data.entries.length} entr${data.entries.length === 1 ? 'y' : 'ies'}`;
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
  }
}

function render(entries) {
  listEl.innerHTML = '';
  emptyEl.hidden = entries.length > 0;
  for (const e of entries) {
    const expired = isExpired(e);
    const card = document.createElement('article');
    card.className = 'entry' + (e.pinned ? ' pinned' : '') + (expired ? ' expired' : '');

    const head = document.createElement('div');
    head.className = 'entry-head';
    if (e.pinned) head.appendChild(badge('pinned', '📌 pinned'));
    if (expired) head.appendChild(badge('expired', 'expired'));
    else if (e.expiresAt != null) head.appendChild(badge('type', `expires ${fmtTime(e.expiresAt)}`));
    head.appendChild(badge('type', e.type));
    head.appendChild(badge('type', fmtTime(e.timestamp)));
    card.appendChild(head);

    const content = document.createElement('div');
    content.className = 'entry-content';
    content.textContent = e.content;
    card.appendChild(content);

    const prov = document.createElement('div');
    prov.className = 'provenance';
    if (e.source) prov.appendChild(span(`app: ${e.source}`));
    if (e.windowTitle) prov.appendChild(span(`window: ${e.windowTitle}`));
    if (e.url) {
      const a = document.createElement('a');
      a.href = e.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = e.url;
      prov.appendChild(a);
    }
    if (prov.childNodes.length) card.appendChild(prov);

    const actions = document.createElement('div');
    actions.className = 'entry-actions';
    const pinBtn = document.createElement('button');
    pinBtn.textContent = e.pinned ? 'Unpin' : 'Pin';
    pinBtn.onclick = async () => { await api(`/api/entries/${e.id}/pin`, { method: 'POST', body: JSON.stringify({ pinned: !e.pinned }) }); load(); };
    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Re-paste';
    copyBtn.onclick = async () => {
      try { await navigator.clipboard.writeText(e.content); copyBtn.textContent = 'Copied ✓'; setTimeout(() => { copyBtn.textContent = 'Re-paste'; }, 1200); }
      catch { copyBtn.textContent = 'Failed'; }
    };
    const delBtn = document.createElement('button');
    delBtn.textContent = 'Delete';
    delBtn.onclick = async () => { await api(`/api/entries/${e.id}`, { method: 'DELETE' }); load(); };
    actions.append(pinBtn, copyBtn, delBtn);
    card.appendChild(actions);

    listEl.appendChild(card);
  }
}

function badge(cls, text) { const s = document.createElement('span'); s.className = `badge ${cls}`; s.textContent = text; return s; }
function span(text) { const s = document.createElement('span'); s.textContent = text; return s; }

searchEl.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(load, 200);
});

privateBtn.addEventListener('click', async () => {
  const data = await api('/api/private', { method: 'POST', body: JSON.stringify({ enabled: !privateMode }) });
  privateMode = data.privateMode;
  load();
});

purgeBtn.addEventListener('click', async () => {
  const data = await api('/api/purge', { method: 'POST' });
  statusEl.textContent = `Purged ${data.purged.length} expired entr${data.purged.length === 1 ? 'y' : 'ies'}`;
  load();
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === '/' && document.activeElement !== searchEl) { ev.preventDefault(); searchEl.focus(); }
});

load();
