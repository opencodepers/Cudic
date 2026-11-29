/* file: studio/src/collab.ts
 * what: The collab editing panel — P2P rooms over Yjs/y-webrtc, co-editing one
 *   file at a time, live chat, guest aliases, auto-rejoin by room code.
 * invariants: the panel overlays the sidebar, so it must register a closer with
 *   onOtherTabSelected or it hangs over a tab the user just picked.
 * see: AGENTS.md 7b, 12.21 */

// Collab editing: peer-to-peer via Yjs + y-webrtc (open source).
// Mounted as a left-sidebar panel (like Explorer/Search) instead of a
// floating widget. Auto-reconnects on reload using the saved room code.
import * as vscode from 'vscode';
import * as monaco from 'monaco-editor';
import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';
import {
  registerAction2,
  Action2,
  MenuId
} from '@codingame/monaco-vscode-api/vscode/vs/platform/actions/common/actions';
import { collectTextFiles } from './project';
import { getProjectId } from './project';
import { icon } from './icons';
import { mountTab, onOtherTabSelected, registerPanel, setTabActive as setActive } from './activity-bar';

let doc: Y.Doc | null = null;
let provider: WebrtcProvider | null = null;
let filesMap: Y.Map<string> | null = null;
let chatArr: Y.Array<{ name: string; color: string; text: string; ts: number }> | null = null;
let roomCode = '';
let localName = 'guest';
let localColor = '#ff8c1a';
let applyingRemote = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let lastSent = new Map<string, string>();
let perceived = new Map<string, string>();
let peerDecorations = new Map<number, vscode.TextEditorDecorationType>();
let panel: HTMLDivElement | null = null;
let msgList: HTMLUListElement | null = null;
let peopleEl: HTMLDivElement | null = null;
let tabIcon: HTMLButtonElement | null = null;
let disposed = false;
// Workbench shadow root, injected from main.ts (same pattern as registerCudicAi).
let sr: ShadowRoot | null = null;

const PALETTE = ['#ff8c1a', '#3f7cff', '#9fd0ff', '#ff5b3d', '#c77dff', '#f2c94c', '#5bd695', '#ff9d6b'];

const GUEST_ADJ = ['brave', 'zippy', 'quiet', 'cosmic', 'lucky', 'fuzzy', 'bold', 'pixel', 'mellow', 'tidy', 'noble', 'nimble', 'snappy', 'soft'];
const GUEST_NOUN = ['otter', 'tortoise', 'falcon', 'gecko', 'panda', 'ferret', 'walrus', 'raven', 'axolotl', 'lemur', 'puffin', 'badger', 'ocelot', 'ibex'];

// Guests get an anonymous two-word name, kept across reloads so peers see one
// stable identity; signed-in users override it with their display name.
function guestName(): string {
  try {
    const saved = localStorage.getItem('cudic_collab_name');
    if (saved) return saved;
    const n = GUEST_ADJ[(Math.random() * GUEST_ADJ.length) | 0] + ' ' + GUEST_NOUN[(Math.random() * GUEST_NOUN.length) | 0];
    localStorage.setItem('cudic_collab_name', n);
    return n;
  } catch (e) {
    return 'guest ' + ((Math.random() * 90 + 10) | 0);
  }
}

function colorFor(id: number): string {
  return PALETTE[id % PALETTE.length];
}

function wsPath(uri: vscode.Uri): string {
  const p = uri.path;
  return p.replace(/^\/workspace\//, '');
}

async function currentFiles(): Promise<Record<string, string>> {
  try { return await collectTextFiles(); } catch (e) { return {}; }
}

async function flushLocal() {
  if (!filesMap || applyingRemote) return;
  const files = await currentFiles();
  const next = new Set<string>();
  for (const [p, text] of Object.entries(files)) {
    next.add(p);
    if (lastSent.get(p) !== text) {
      lastSent.set(p, text);
      perceived.set(p, text);
      try { filesMap.set(p, text); } catch (e) {}
    }
  }
  for (const p of Array.from(lastSent.keys())) {
    if (!next.has(p)) {
      lastSent.delete(p); perceived.delete(p);
      try { filesMap.delete(p); } catch (e) {}
      try { await vscode.workspace.fs.delete(vscode.Uri.file('/workspace/' + p)); } catch (e) {}
    }
  }
}

async function applyRemoteFile(path: string, text: string | undefined) {
  applyingRemote = true;
  try {
    const uri = vscode.Uri.file('/workspace/' + path);
    if (text === undefined) {
      try { await vscode.workspace.fs.delete(uri); } catch (e) {}
      return;
    }
    let doc: vscode.TextDocument;
    try {
      doc = await vscode.workspace.openTextDocument(uri);
    } catch (e) {
      try { await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(text)); } catch (e2) {}
      return;
    }
    // Partial replace: trim the common prefix/suffix so only the changed middle
    // region is edited. Whole-file replacement yanked the peer's cursor and ate
    // keystrokes when two people typed in the same file.
    const cur = doc.getText();
    if (cur === text) return;
    const min = Math.min(cur.length, text.length);
    let start = 0;
    while (start < min && cur.charCodeAt(start) === text.charCodeAt(start)) start++;
    let suffix = 0;
    while (
      suffix < cur.length - start && suffix < text.length - start &&
      cur.charCodeAt(cur.length - 1 - suffix) === text.charCodeAt(text.length - 1 - suffix)
    ) suffix++;
    const rep = text.slice(start, text.length - suffix);
    const end = cur.length - suffix;
    const edit = new vscode.WorkspaceEdit();
    edit.replace(uri, new vscode.Range(doc.positionAt(start), doc.positionAt(end)), rep);
    const ok = await vscode.workspace.applyEdit(edit);
    if (!ok) {
      const full = new vscode.WorkspaceEdit();
      full.replace(uri, new vscode.Range(doc.positionAt(0), doc.positionAt(cur.length)), text);
      try { await vscode.workspace.applyEdit(full); } catch (e2) {}
    }
  } finally {
    applyingRemote = false;
  }
}

function publishCursor() {
  if (!provider) return;
  const ed = vscode.window.activeTextEditor;
  if (!ed) return;
  const path = wsPath(ed.document.uri);
  const sel = ed.selection;
  provider.awareness.setLocalStateField('cursor', {
    path,
    start: { line: sel.start.line, character: sel.start.character },
    end: { line: sel.end.line, character: sel.end.character }
  });
}

function clearPeerDecorations() {
  for (const [key, d] of peerDecorations) {
    try { d.dispose(); } catch (e) {}
  }
  peerDecorations.clear();
}

function renderPeerCursors() {
  if (!provider || !panel) return;
  const states = provider.awareness.getStates();
  const ed = vscode.window.activeTextEditor;
  const openPath = ed ? wsPath(ed.document.uri) : null;
  clearPeerDecorations();
  for (const [clientId, state] of states.entries()) {
    const s = state as any;
    if (!s || !s.cursor || clientId === provider.awareness.clientID) continue;
    const c = s.cursor;
    if (!openPath || c.path !== openPath) continue;
    try {
      const dec = vscode.window.createTextEditorDecorationType({
        backgroundColor: (s.user && s.user.color || '#fff') + '33',
        before: {
          contentText: (s.user && s.user.name || '?') + ' ',
          color: s.user && s.user.color || '#fff',
          fontWeight: '600',
          margin: '0 4px 0 0'
        }
      });
      const range = new vscode.Range(
        new vscode.Position(c.start.line, c.start.character),
        new vscode.Position(c.end.line, c.end.character)
      );
      ed.setDecorations(dec, [range]);
      peerDecorations.set(clientId, dec);
    } catch (e) {}
  }
}

function updatePeople() {
  if (!provider || !peopleEl) return;
  const states = provider.awareness.getStates();
  const names: string[] = [];
  for (const [clientId, state] of states.entries()) {
    const s = state as any;
    if (s && s.user && clientId !== provider.awareness.clientID) names.push(s.user.name);
  }
  peopleEl.textContent = names.length ? 'In room: ' + names.join(', ') : 'In room: just you';
}

function renderChat() {
  if (!chatArr || !msgList) return;
  const items = chatArr.toArray();
  msgList.innerHTML = '';
  items.slice(-50).forEach((m) => {
    const li = document.createElement('li');
    const who = document.createElement('b');
    who.textContent = m.name + ': ';
    who.style.color = m.color;
    const txt = document.createElement('span');
    txt.textContent = m.text;
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    li.appendChild(who); li.appendChild(txt); li.appendChild(t);
    msgList.appendChild(li);
  });
  if (msgList.scrollHeight) msgList.scrollTop = msgList.scrollHeight;
}

function sendChat() {
  // Panel lives in the workbench shadow root — document.getElementById can't see it.
  const input = panel?.querySelector('#collabChatInput') as HTMLInputElement | null;
  if (!input || !chatArr || !provider) return;
  const text = input.value.trim();
  if (!text) return;
  try {
    chatArr.push([{ name: localName, color: localColor, text, ts: Date.now() }]);
    input.value = '';
    renderChat(); // local echo now, don't wait on the observer wiring
    input.focus();
  } catch (err) {
    // Surface instead of vanishing silently.
    const st = panel?.querySelector('#collabStatus') as HTMLElement | null;
    if (st) { st.textContent = '!'; st.title = 'Send failed: ' + String(err); }
  }
}

// Permanent activity-bar tab (like Explorer/Search icons). Click toggles the
// session panel; clicking with no session starts one.
// Active state = left accent bar + faint tint (VS Code item style) — never a
// filled background, that painted a big pale box over the icon.
function setTabActive(on: boolean): void {
  setActive(tabIcon, on);
}

const COLLAB_SVG = icon('users');

function buildTabIcon(): boolean {
  if (tabIcon != null || !sr) return true;
  const act = sr.querySelector('.part.activitybar') as HTMLElement | null;
  if (act == null) return false;
  // A real action item: the workbench spaces it with the built-in icons, so it
  // cannot drift into the account/settings cluster the way a hardcoded offset did.
  tabIcon = mountTab(sr, act, {
    id: 'cudic-collab-tab',
    title: 'Collab',
    svg: COLLAB_SVG,
    onClick: () => {
      if (panel) {
        const show = panel.style.display === 'none';
        panel.style.display = show ? 'flex' : 'none';
        setTabActive(show);
      } else {
        connectRoom(defaultRoom());
      }
    }
  });
  return tabIcon != null;
}

function buildSidebarPanel(code: string) {
  if (!sr) return false;
  const side = sr.querySelector('.part.sidebar') as HTMLElement | null;
  if (!side) return false;
  if (getComputedStyle(side).position === 'static') side.style.position = 'relative';

  // Panel overlays the sidebar content (Explorer etc.) while visible.
  if (panel) { panel.style.display = 'flex'; setTabActive(true); return true; }

  // Cudic brand tokens (design.md v3, orange on steel), declared on the panel
  // itself so they resolve inside the workbench shadow root.
  panel = document.createElement('div');
  panel.id = 'cudic-collab-panel';
  panel.style.cssText =
    'position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;z-index:100;' +
    '--panel:#222222;--raised:#343434;--line:#343434;--line-soft:#2e2e2e;--ink:#ffffff;--ash:#a6a6a6;' +
    '--mute:#8c8c8c;--signal:#ff8c1a;--signal-hover:#e67a00;--on-signal:#1b1712;--tint:rgba(255,140,26,.14);' +
    'font:400 13px/1.5 "Geist",system-ui,sans-serif;color:var(--ink);background:var(--panel);';

  const MONO = '"Geist Mono",ui-monospace,monospace';
  const BTN =
    'font-family:"Geist",system-ui,sans-serif;font-size:13px;font-weight:500;letter-spacing:-.01em;' +
    'border-radius:6px;cursor:pointer;' +
    'transition:background-color 160ms ease-out,border-color 160ms ease-out,color 160ms ease-out;';
  panel.innerHTML =
    '<style>' +
    '#cudic-collab-panel .cl-row{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line-soft)}' +
    '#cudic-collab-panel .cl-mark{width:7px;height:7px;flex:none;border-radius:2px;background:var(--signal)}' +
    '#cudic-collab-panel .cl-title{font-weight:500;letter-spacing:-.02em;font-size:14px}' +
    '#cudic-collab-panel .cl-stamp{font-family:' + MONO + ';font-size:10px;letter-spacing:.12em;' +
    'text-transform:uppercase;color:var(--mute)}' +
    '#cudic-collab-panel .cl-people{font-family:' + MONO + ';font-size:11px;letter-spacing:.02em;color:var(--mute)}' +
    '#collabCode{flex:1;min-width:0;height:24px;line-height:22px;padding:0 8px;border-radius:6px;' +
    'font-family:' + MONO + ';font-size:11px;letter-spacing:.04em;color:var(--ash);' +
    'background:var(--raised);border:1px solid var(--line);' +
    'white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#collabChatInput{flex:1;min-width:0;height:32px;background:var(--raised);color:var(--ink);border:1px solid var(--line);' +
    'border-radius:6px;font:inherit;padding:0 10px;outline:none}' +
    '#collabChatInput::placeholder{color:var(--mute)}' +
    '#collabChatInput:focus{border-color:var(--signal)}' +
    '#collabChatInput:focus-visible{outline:2px solid var(--signal);outline-offset:2px}' +
    '#collabSend{height:32px;padding:0 14px;background:var(--signal);color:var(--on-signal);border:1px solid var(--signal);' + BTN + '}' +
    '#collabSend:hover{background:var(--signal-hover);border-color:var(--signal-hover)}' +
    '#collabCopy{height:24px;padding:0 9px;background:transparent;color:var(--ash);border:1px solid var(--line);' +
    'border-radius:6px;font-family:' + MONO + ';font-size:10px;letter-spacing:.1em;text-transform:uppercase;cursor:pointer}' +
    '#collabCopy:hover{color:var(--ink);border-color:#4a4a4a;background:var(--raised)}' +
    '#collabSend:focus-visible,#collabCopy:focus-visible,#collabLeave:focus-visible{outline:2px solid var(--signal);outline-offset:2px}' +
    '#collabLeave{width:100%;height:32px;background:transparent;color:var(--ink);border:1px solid var(--line);' + BTN + '}' +
    '#collabLeave:hover{border-color:#4a4a4a;background:var(--raised)}' +
    '#collabMsgs{flex:1;margin:0;padding:10px 12px;list-style:none;overflow-y:auto;background:var(--panel)}' +
    '#collabMsgs li{margin:0 0 10px;font-size:12.5px}' +
    '#collabMsgs b{font-weight:600;color:var(--ink)}' +
    '#collabMsgs .t{font-family:' + MONO + ';font-size:10px;letter-spacing:.06em;color:var(--mute);margin-left:6px}' +
    '</style>' +
    '<div class="cl-row">' +
    '<span aria-hidden="true" class="cl-mark"></span>' +
    '<b class="cl-title">Collab</b>' +
    '<code id="collabCode" title="' + code + '">' + code + '</code>' +
    '<button id="collabCopy" title="Copy room code" aria-label="Copy room code" style="display:inline-flex;align-items:center;gap:4px">' +
    icon('copy', 12, 1.8) + 'copy</button>' +
    '<span id="collabStatus" class="cl-stamp" title="Connection status">…</span>' +
    '</div>' +
    '<div id="collabPeople" class="cl-row cl-people"></div>' +
    '<ul id="collabMsgs"></ul>' +
    '<div class="cl-row" style="border-bottom:0">' +
    '<input id="collabChatInput" placeholder="Message…"/>' +
    '<button id="collabSend">Send</button>' +
    '</div>' +
    '<div class="cl-row" style="border-bottom:0;border-top:1px solid var(--line)">' +
    '<button id="collabLeave">Leave session</button>' +
    '</div>';

  side.appendChild(panel);
  msgList = panel.querySelector('#collabMsgs') as HTMLUListElement;
  peopleEl = panel.querySelector('#collabPeople') as HTMLDivElement;

  panel.querySelector('#collabCopy')!.addEventListener('click', () => {
    try { navigator.clipboard.writeText(code); } catch (e) {}
  });
  panel.querySelector('#collabSend')!.addEventListener('click', sendChat);
  panel.querySelector('#collabChatInput')!.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendChat();
  });
  panel.querySelector('#collabLeave')!.addEventListener('click', () => {
    teardown();
    try { localStorage.removeItem('cudic_collab_room'); } catch (e) {}
    vscode.window.showInformationMessage('Left the collab session.');
  });

  return true;
}

function teardown() {
  disposed = true;
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  clearPeerDecorations();
  if (provider) { try { provider.destroy(); } catch (e) {} }
  if (doc) { try { doc.destroy(); } catch (e) {} }
  provider = null; doc = null; filesMap = null; chatArr = null;
  if (panel) { panel.remove(); panel = null; }
  setTabActive(false);
  msgList = null; peopleEl = null;
}

function connectRoom(code: string) {
  teardown();
  disposed = false;
  roomCode = code;
  localName = guestName(); // display_name replaces this below when signed in
  try { localStorage.setItem('cudic_collab_room', code); } catch (e) {}
  doc = new Y.Doc();
  filesMap = doc.getMap('files');
  chatArr = doc.getArray('chat');
  provider = new WebrtcProvider(code, doc, {
    signaling: ['wss://signaling.yjs.dev', 'wss://y-webrtc-signaling-eu.herokuapp.com']
  });
  localColor = colorFor(provider.awareness.clientID);
  provider.awareness.setLocalStateField('user', { name: localName, color: localColor });

  // Use the signed-in display name when available.
  (async () => {
    try {
      const tokRaw = localStorage.getItem('sb-qgcydphkaujomxyzwcht-auth-token');
      if (!tokRaw) return;
      const tok = (() => { try { const j = JSON.parse(tokRaw); return j && j.access_token || tokRaw; } catch (e) { return tokRaw; } })();
      const r = await fetch('/api/profile', { headers: { 'Authorization': 'Bearer ' + tok } });
      if (r.ok) {
        const d = await r.json();
        if (d.profile && d.profile.display_name) {
          localName = d.profile.display_name;
          provider.awareness.setLocalStateField('user', { name: localName, color: localColor });
          updatePeople();
        }
      }
    } catch (e) {}
  })();

  filesMap.observeDeep(() => {
    if (!filesMap) return;
    filesMap.forEach((text, path) => {
      const known = perceived.get(path);
      if (known === text) return;
      perceived.set(path, text);
      if (text === undefined) {
        void applyRemoteFile(path, undefined);
      } else if (typeof text === 'string') {
        void applyRemoteFile(path, text);
      }
    });
  });

  chatArr.observe(() => renderChat());
  provider.awareness.on('change', () => {
    updatePeople();
    renderPeerCursors();
  });

  vscode.window.onDidChangeTextEditorSelection(() => { publishCursor(); renderPeerCursors(); });
  vscode.window.onDidChangeActiveTextEditor(() => { publishCursor(); renderPeerCursors(); });
  vscode.workspace.onDidChangeTextDocument((e) => {
    if (applyingRemote || !filesMap) return;
    const raw = e.document.uri.path;
    if (!raw.startsWith('/workspace/')) return; // ignore non-project docs
    const p = wsPath(e.document.uri);
    // Fast path: exactly the changed doc goes out now (no full rescan delay).
    const text = e.document.getText();
    if (lastSent.get(p) !== text) {
      lastSent.set(p, text);
      perceived.set(p, text);
      try { filesMap.set(p, text); } catch (err) {}
    }
    // Slow path: housekeeping for file adds/deletes only.
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => void flushLocal(), 1500);
  });

  if (!buildSidebarPanel(roomCode)) {
    const timer = setInterval(() => {
      if (buildSidebarPanel(roomCode)) clearInterval(timer);
    }, 500);
    setTimeout(() => clearInterval(timer), 10000);
  }
  const statusEl = panel?.querySelector('#collabStatus');
  if (statusEl) {
    (statusEl as HTMLElement).textContent = 'connecting';
    provider.on('status', (e: { connected: boolean }) => {
      (statusEl as HTMLElement).textContent = e.connected ? '●' : '○';
      (statusEl as HTMLElement).style.color = e.connected
        ? 'var(--vscode-terminal-ansiGreen,#23d18b)'
        : 'var(--vscode-descriptionForeground,#9d9d9d)';
      (statusEl as HTMLElement).title = e.connected ? 'Connected to room' : 'Not connected (P2P blocked?)';
    });
  }
  updatePeople();
  renderChat();
  void flushLocal();
  publishCursor();
  vscode.window.showInformationMessage('Collab room ready: ' + code + ' — share this code to invite others.');
}

function defaultRoom(): string {
  const saved = localStorage.getItem('cudic_collab_room');
  if (saved) return saved;
  const pid = getProjectId();
  if (pid) return 'p-' + pid.slice(0, 8);
  const rnd = Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[(Math.random() * 32) | 0]).join('');
  return 'r-' + rnd;
}

function hideCollabPanel(): void {
  if (panel != null && panel.style.display !== 'none') {
    panel.style.display = 'none';
    setTabActive(false);
  }
}

export function registerCollabCommands(shadowRoot: ShadowRoot): void {
  sr = shadowRoot;
  // The panel covers the sidebar, so choosing Explorer/Search/Source Control
  // has to remove it — otherwise those tabs look like they do nothing. The
  // Source Control tab is registered separately so it closes this panel too.
  onOtherTabSelected(hideCollabPanel);
  registerPanel('cudic-collab-tab', hideCollabPanel);
  // The panel uses the Cudic brand type (Geist / Geist Mono) — load once per page.
  try {
    if (!document.querySelector('link[data-cudic-fonts]')) {
      const lf = document.createElement('link');
      lf.rel = 'stylesheet';
      lf.href = 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap';
      lf.setAttribute('data-cudic-fonts', '1');
      document.head.appendChild(lf);
    }
  } catch (e) {}
  // The tab icon races the workbench mount — retry until the part exists.
  const icoTimer = setInterval(() => { if (buildTabIcon()) clearInterval(icoTimer); }, 400);
  setTimeout(() => clearInterval(icoTimer), 15000);
  registerAction2(
    class extends Action2 {
      constructor() {
        super({
          id: 'glox.startCollab',
          title: { value: 'Cudic: Start collab session', original: 'Cudic: Start collab session' },
          menu: [{ id: MenuId.CommandPalette }]
        });
      }
      async run(): Promise<void> {
        connectRoom(defaultRoom());
      }
    }
  );
  registerAction2(
    class extends Action2 {
      constructor() {
        super({
          id: 'glox.joinCollab',
          title: { value: 'Cudic: Join collab session…', original: 'Cudic: Join collab session…' },
          menu: [{ id: MenuId.CommandPalette }]
        });
      }
      async run(): Promise<void> {
        const code = await vscode.window.showInputBox({ prompt: 'Paste the collab code', value: '', ignoreFocusOut: true });
        if (code && code.trim()) connectRoom(code.trim());
      }
    }
  );
  registerAction2(
    class extends Action2 {
      constructor() {
        super({
          id: 'glox.stopCollab',
          title: { value: 'Cudic: Leave collab session', original: 'Cudic: Leave collab session' },
          menu: [{ id: MenuId.CommandPalette }]
        });
      }
      async run(): Promise<void> {
        teardown();
        try { localStorage.removeItem('cudic_collab_room'); } catch (e) {}
        vscode.window.showInformationMessage('Left the collab session.');
      }
    }
  );
  // Auto-reconnect on reload if a room was active.
  (async () => {
    try {
      const saved = localStorage.getItem('cudic_collab_room');
      if (!saved) return;
      // small delay to let the workbench + project load first
      await new Promise((r) => setTimeout(r, 1500));
      connectRoom(saved);
    } catch (e) {}
  })();
}
