/* file: studio/src/collab.ts
 * what: The collab editing panel — P2P rooms over Yjs/y-webrtc, co-editing one
 *   file at a time, live chat, guest aliases, a join field, auto-rejoin by room
 *   code on reload.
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
import { apiBase } from './api-host';
import { icon } from './icons';
import { mountTab, onOtherTabSelected, registerPanel, setTabActive as setActive } from './activity-bar';

let doc: Y.Doc | null = null;
let provider: WebrtcProvider | null = null;
let filesMap: Y.Map<string> | null = null;
let chatArr: Y.Array<{ name: string; color: string; text: string; ts: number }> | null = null;
let roomCode = '';
// Last room joined, kept in memory after leaving so the join field can offer it
// again. Not persisted on purpose: a reload must not rejoin a room you left.
let lastCode = '';
let localName = 'guest';
let localColor = '#ff8c1a';
let applyingRemote = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let lastSent = new Map<string, string>();
let perceived = new Map<string, string>();
// A tab that joins a room must not publish its own project first: the files
// map is last-writer-wins, so the arriving copy would replace the host's files
// with whatever that person happened to have open.
let adoptRemote = false;
let adoptTimer: ReturnType<typeof setTimeout> | null = null;
// Joining resolves the signaling host asynchronously, so two quick clicks (or
// a click that races a leave) could otherwise build two providers in one room
// and show each of them the other as a ghost peer.
let connectSeq = 0;
let peerDecorations = new Map<number, vscode.TextEditorDecorationType>();
let panel: HTMLDivElement | null = null;
let msgList: HTMLUListElement | null = null;
let peopleEl: HTMLDivElement | null = null;
let tabIcon: HTMLButtonElement | null = null;
let disposed = false;
// Listeners a session registers. They have to come off when it leaves, or the
// next join stacks a second copy of every listener on top of the first.
let disposables: vscode.Disposable[] = [];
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
  if (!filesMap || applyingRemote || adoptRemote) return;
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
  peopleEl.textContent = names.length
    ? 'In room: ' + names.join(', ')
    : 'In room: just you — waiting for others';
  // The dot is people, not `provider.connected`: that flag is true the moment
  // the provider exists, so a room that never found anyone still looked green
  // and a failed join was indistinguishable from an empty one.
  const st = panel?.querySelector('#collabStatus') as HTMLElement | null;
  if (st != null) {
    st.textContent = names.length ? '●' : '○';
    st.style.color = names.length
      ? 'var(--vscode-terminal-ansiGreen,#23d18b)'
      : 'var(--vscode-descriptionForeground,#9d9d9d)';
    st.title = names.length
      ? 'Connected to ' + names.length + (names.length === 1 ? ' other person' : ' others')
      : 'No one else in the room yet — send them the code';
  }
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
        // No session: open the join field, prefilled with the room we were last
        // in (or the project's usual one). Clicking used to join the project
        // room straight away, which left no place to paste a friend's code.
        openPanel();
      }
    }
  });
  return tabIcon != null;
}

function ensurePanel(): boolean {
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
    '#collabJoinCode{flex:1;min-width:0;height:32px;background:var(--raised);color:var(--ink);border:1px solid var(--line);' +
    'border-radius:6px;font:inherit;padding:0 10px;outline:none}' +
    '#collabJoinCode::placeholder{color:var(--mute)}' +
    '#collabJoinCode:focus{border-color:var(--signal)}' +
    '#collabJoinCode:focus-visible{outline:2px solid var(--signal);outline-offset:2px}' +
    '#collabJoinGo{height:32px;padding:0 14px;background:var(--signal);color:var(--on-signal);border:1px solid var(--signal);' + BTN + '}' +
    '#collabJoinGo:hover{background:var(--signal-hover);border-color:var(--signal-hover)}' +
    '#collabJoinGo:focus-visible,#collabNew:focus-visible{outline:2px solid var(--signal);outline-offset:2px}' +
    '#collabNew{width:100%;height:32px;background:transparent;color:var(--ash);border:1px solid var(--line);' + BTN + '}' +
    '#collabNew:hover{color:var(--ink);border-color:#4a4a4a;background:var(--raised)}' +
    '#collabHint{font-family:' + MONO + ';font-size:10.5px;line-height:1.7;letter-spacing:.02em;color:var(--mute)}' +
    // One panel, two states: a live room, or the join field. Leaving drops back
    // to the join field with the code you left still in it.
    '#cudic-collab-panel[data-mode="idle"] .cl-live{display:none!important}' +
    '#cudic-collab-panel[data-mode="live"] .cl-idle{display:none!important}' +
    '</style>' +
    '<div class="cl-row">' +
    '<span aria-hidden="true" class="cl-mark"></span>' +
    '<b class="cl-title">Collab</b>' +
    '<code id="collabCode" class="cl-live" title=""></code>' +
    '<button id="collabCopy" class="cl-live" title="Copy room code" aria-label="Copy room code" style="display:inline-flex;align-items:center;gap:4px">' +
    icon('copy', 12, 1.8) + 'copy</button>' +
    '<span id="collabStatus" class="cl-stamp cl-live" title="Connection status">…</span>' +
    '</div>' +
    '<div class="cl-row cl-idle">' +
    '<input id="collabJoinCode" placeholder="Room code" autocomplete="off" spellcheck="false" aria-label="Room code"/>' +
    '<button id="collabJoinGo">Join</button>' +
    '</div>' +
    '<div class="cl-row cl-idle" style="border-bottom:0">' +
    '<span id="collabHint">Paste a room code to join a session, or start a new one and share its code.</span>' +
    '</div>' +
    '<div class="cl-row cl-idle" style="border-bottom:0">' +
    '<button id="collabNew">Start a new session</button>' +
    '</div>' +
    '<div id="collabPeople" class="cl-row cl-people cl-live"></div>' +
    '<ul id="collabMsgs" class="cl-live"></ul>' +
    '<div class="cl-row cl-live" style="border-bottom:0">' +
    '<input id="collabChatInput" placeholder="Message…"/>' +
    '<button id="collabSend">Send</button>' +
    '</div>' +
    '<div class="cl-row cl-live" style="border-bottom:0;border-top:1px solid var(--line)">' +
    '<button id="collabLeave">Leave session</button>' +
    '</div>';

  side.appendChild(panel);
  msgList = panel.querySelector('#collabMsgs') as HTMLUListElement;
  peopleEl = panel.querySelector('#collabPeople') as HTMLDivElement;

  panel.querySelector('#collabCopy')!.addEventListener('click', () => {
    const shown = (panel?.querySelector('#collabCode') as HTMLElement | null)?.textContent || '';
    try { navigator.clipboard.writeText(shown); } catch (e) {}
  });
  panel.querySelector('#collabSend')!.addEventListener('click', sendChat);
  panel.querySelector('#collabChatInput')!.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendChat();
  });
  panel.querySelector('#collabLeave')!.addEventListener('click', leaveSession);
  panel.querySelector('#collabJoinGo')!.addEventListener('click', joinFromPanel);
  panel.querySelector('#collabJoinCode')!.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') { e.preventDefault(); joinFromPanel(); }
  });
  panel.querySelector('#collabJoinCode')!.addEventListener('input', () => {
    const el = panel?.querySelector('#collabJoinCode') as HTMLInputElement | null;
    if (el) el.style.borderColor = '';
  });
  panel.querySelector('#collabNew')!.addEventListener('click', () => {
    const el = panel?.querySelector('#collabJoinCode') as HTMLInputElement | null;
    if (el) el.value = '';
    void connectRoom(randomRoom());
  });

  setPanelMode('idle');
  return true;
}

function openPanel(): void {
  if (!ensurePanel()) return;
  setPanelMode(provider ? 'live' : 'idle');
  const input = panel?.querySelector('#collabJoinCode') as HTMLInputElement | null;
  if (input && provider == null) {
    if (!input.value) input.value = lastCode || defaultRoom();
    input.focus();
    input.select();
  }
}

function setPanelCode(code: string): void {
  const el = panel?.querySelector('#collabCode') as HTMLElement | null;
  if (el == null) return;
  el.textContent = code;
  el.title = code;
}

function setPanelMode(mode: 'idle' | 'live'): void {
  if (panel == null) return;
  panel.dataset.mode = mode;
  if (mode === 'live') { setTabActive(true); return; }
  // Idle keeps the tab lit only while the panel is actually on screen.
  setTabActive(panel.style.display !== 'none');
  const status = panel.querySelector('#collabStatus') as HTMLElement | null;
  if (status != null) {
    status.textContent = '…';
    status.style.color = '';
    status.title = 'Not in a session';
  }
}

function joinFromPanel(): void {
  const input = panel?.querySelector('#collabJoinCode') as HTMLInputElement | null;
  const code = (input?.value || '').trim();
  if (!code) {
    // An empty submit has to say so, or Join looks broken.
    if (input != null) { input.style.borderColor = '#ff5b3d'; input.focus(); }
    return;
  }
  void connectRoom(code, { adopt: true });
}

function leaveSession(): void {
  const left = roomCode;
  teardown();
  try { localStorage.removeItem('cudic_collab_room'); } catch (e) {}
  lastCode = left;
  // The panel stays up on the join field with the code you just left: rejoining
  // is one click, and the room you were in is still reachable after a mistake.
  const input = panel?.querySelector('#collabJoinCode') as HTMLInputElement | null;
  if (input != null && left) {
    input.value = left;
    input.focus();
    input.select();
  }
  vscode.window.showInformationMessage('Left the collab session.');
}

function wireStatus(): void {
  const el = panel?.querySelector('#collabStatus') as HTMLElement | null;
  if (el == null || provider == null) return;
  el.textContent = '…';
  el.title = 'Looking for other people in this room';
  // Peer count is the honest signal; see updatePeople().
  provider.on('status', () => updatePeople());
}

// Disconnect without hiding the panel — leaving a room has to leave somewhere
// to go, and the join field is that somewhere.
function teardown() {
  disposed = true;
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  if (adoptTimer) { clearTimeout(adoptTimer); adoptTimer = null; }
  adoptRemote = false;
  clearPeerDecorations();
  for (const d of disposables) { try { d.dispose(); } catch (e) {} }
  disposables = [];
  if (provider) { try { provider.destroy(); } catch (e) {} }
  if (doc) { try { doc.destroy(); } catch (e) {} }
  provider = null; doc = null; filesMap = null; chatArr = null;
  // A stale "already sent" hash would make the next room look like this one had
  // nothing to share, so the join would come up empty.
  lastSent.clear(); perceived.clear();
  if (msgList) msgList.innerHTML = '';
  if (peopleEl) peopleEl.textContent = '';
  if (panel != null) setPanelMode('idle');
  else setTabActive(false);
}

// Where the broker is. It used to be two public y-webrtc servers and both are
// gone — signaling.yjs.dev has no DNS record at all — so rooms stopped pairing
// between machines. Our own server answers on /collab-signal; the library's
// maintained public server stays as a fallback for pages hosted elsewhere.
async function signalingUrls(): Promise<string[]> {
  const urls: string[] = [];
  try {
    const base = await apiBase();
    if (base !== '') {
      urls.push(base.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + '/collab-signal');
    } else {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      urls.push(proto + '//' + location.host + '/collab-signal');
    }
  } catch (e) {
    // fall through to the public server
  }
  urls.push('wss://y-webrtc-eu.fly.dev');
  return urls;
}

function stopAdopting(): void {
  if (!adoptRemote) return;
  adoptRemote = false;
  if (adoptTimer) { clearTimeout(adoptTimer); adoptTimer = null; }
}

async function connectRoom(rawCode: string, opts: { adopt?: boolean } = {}) {
  const code = String(rawCode || '').trim();
  if (!code) return;
  const seq = ++connectSeq;
  teardown();
  disposed = false;
  roomCode = code;
  lastCode = code;
  localName = guestName(); // display_name replaces this below when signed in
  try { localStorage.setItem('cudic_collab_room', code); } catch (e) {}
  // Resolve the broker before the room comes up: a provider pointed at a dead
  // signaling server can never be re-pointed, and it fails silently.
  let signaling: string[];
  try { signaling = await signalingUrls(); } catch (e) { signaling = ['wss://y-webrtc-eu.fly.dev']; }
  // Left, or a newer connect won, while we were resolving the host.
  if (disposed || seq !== connectSeq) return;
  doc = new Y.Doc();
  filesMap = doc.getMap('files');
  chatArr = doc.getArray('chat');
  adoptRemote = opts.adopt === true;
  if (adoptRemote) {
    // Nobody answered (a brand-new code, or the host already left): publish
    // after a grace period so the room does not stay empty forever.
    if (adoptTimer) clearTimeout(adoptTimer);
    adoptTimer = setTimeout(() => { adoptTimer = null; stopAdopting(); void flushLocal(); }, 4000);
  }
  provider = new WebrtcProvider(code, doc, { signaling });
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
      // The room's state wins on arrival: a joiner takes the host's files
      // instead of pushing its own copy over them.
      if (adoptRemote && typeof text === 'string') stopAdopting();
      perceived.set(path, text);
      // Already the room's text — remember it so we don't echo it back.
      if (typeof text === 'string') lastSent.set(path, text);
      else lastSent.delete(path);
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

  disposables.push(
    vscode.window.onDidChangeTextEditorSelection(() => { publishCursor(); renderPeerCursors(); }),
    vscode.window.onDidChangeActiveTextEditor(() => { publishCursor(); renderPeerCursors(); }),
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
    }),
  );

  if (!ensurePanel()) {
    // The workbench is not mounted yet — retry, then show the room we joined.
    const timer = setInterval(() => {
      if (!ensurePanel()) return;
      clearInterval(timer);
      setPanelCode(roomCode);
      setPanelMode('live');
      wireStatus();
    }, 500);
    setTimeout(() => clearInterval(timer), 10000);
  }
  setPanelCode(roomCode);
  setPanelMode('live');
  wireStatus();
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
  return randomRoom();
}

function randomRoom(): string {
  return 'r-' + Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[(Math.random() * 32) | 0]).join('');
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
        await connectRoom(defaultRoom());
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
        if (code && code.trim()) await connectRoom(code.trim(), { adopt: true });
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
        leaveSession();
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
      connectRoom(saved, { adopt: true });
    } catch (e) {}
  })();
}
