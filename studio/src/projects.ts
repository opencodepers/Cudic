/* file: studio/src/projects.ts
 * what: The project picker dialog — lists the signed-in user's games, switches
 *   to one after saving, and starts, renames or duplicates projects from Studio.
 * invariants: leaving the open project always saves first; New project goes
 *   through offerTemplatePicker(true), and Duplicate uses the fork route so
 *   copied projects keep sharing their asset bytes.
 * see: AGENTS.md 2b, 12.17 */

import { apiBase, headers, liveToken } from './api-host';
import {
  getProjectId,
  getProjectTitle,
  offerTemplatePicker,
  READ_ONLY,
  saveBeforeSwitch,
  setProjectTitle
} from './project';
import { icon } from './icons';

interface MineProject {
  id: string;
  title?: string | null;
  published?: boolean;
  updated_at?: string | null;
  created_at?: string | null;
  has_thumb?: boolean;
}

let dialogEl: HTMLDialogElement | null = null;
let listEl: HTMLElement | null = null;
let searchEl: HTMLInputElement | null = null;
let countEl: HTMLElement | null = null;
let statusEl: HTMLElement | null = null;
let projects: MineProject[] = [];
let baseUrl = '';
let loadRun = 0;

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function projectName(p: MineProject): string {
  return (p.title || '').trim() || 'Untitled Project';
}

function timeAgo(value: string | null | undefined): string {
  const ts = value != null ? Date.parse(value) : NaN;
  if (!Number.isFinite(ts)) return '';
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + 'm ago';
  const hours = Math.round(mins / 60);
  if (hours < 24) return hours + 'h ago';
  const days = Math.round(hours / 24);
  if (days < 7) return days + 'd ago';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ensureStyle(): void {
  if (document.getElementById('cudic-projects-style') != null) return;
  const style = document.createElement('style');
  style.id = 'cudic-projects-style';
  style.textContent = `
#cudic-projects-dialog {
  --cp-panel: #222222;
  --cp-raised: #343434;
  --cp-line: #343434;
  --cp-line-soft: #2e2e2e;
  --cp-white: #ffffff;
  --cp-ash: #a6a6a6;
  --cp-mute: #8c8c8c;
  --cp-signal: #ff8c1a;
  --cp-signal-hover: #e67a00;
  --cp-tint: rgba(255, 140, 26, .14);
  --cp-on-signal: #1b1712;
  width: min(480px, calc(100vw - 32px));
  max-height: min(80vh, 640px);
  margin: auto;
  padding: 0;
  border: 1px solid #3d3d3d;
  border-radius: 16px;
  overflow: hidden;
  background: var(--cp-panel);
  color: var(--cp-white);
  font: 400 13px/1.5 "Geist", system-ui, -apple-system, "Segoe UI", sans-serif;
  box-shadow: 0 40px 100px -36px rgba(0, 0, 0, .9), inset 0 1px 0 rgba(255, 140, 26, .22);
}
#cudic-projects-dialog[open] {
  display: flex;
  flex-direction: column;
  animation: cp-dialog-in 260ms cubic-bezier(.22, 1, .36, 1) both;
}
@keyframes cp-dialog-in { from { opacity: 0; transform: translateY(12px); } }
#cudic-projects-dialog::backdrop {
  background: rgba(10, 14, 20, .58);
  -webkit-backdrop-filter: blur(3px);
  backdrop-filter: blur(3px);
}
#cudic-projects-dialog[open]::backdrop { animation: cp-veil-in 220ms ease-out both; }
@keyframes cp-veil-in { from { background: rgba(10, 14, 20, 0); } }
@media (prefers-reduced-motion: reduce) {
  #cudic-projects-dialog[open],
  #cudic-projects-dialog[open]::backdrop { animation: none; }
}
#cudic-projects-dialog :focus-visible { outline: 2px solid var(--cp-signal); outline-offset: 2px; }
#cudic-projects-dialog .cp-hit:focus-visible { outline-offset: -2px; }

/* head — a mono stamp, the name, then the one field */
#cudic-projects-dialog .cp-head { padding: 16px 20px; border-bottom: 1px solid var(--cp-line-soft); }
#cudic-projects-dialog .cp-top { display: flex; align-items: center; gap: 8px; }
#cudic-projects-dialog .cp-kicker {
  flex: 1;
  color: var(--cp-mute);
  font: 400 11px/1.3 "Geist Mono", ui-monospace, monospace;
  letter-spacing: .12em;
  text-transform: uppercase;
}
#cudic-projects-dialog .cp-close {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; flex: 0 0 auto; padding: 0;
  border: 1px solid transparent; border-radius: 6px;
  background: none; color: var(--cp-ash); cursor: pointer;
  transition: background-color 160ms ease-out, color 160ms ease-out;
}
#cudic-projects-dialog .cp-close:hover { background: var(--cp-raised); color: var(--cp-white); }
#cudic-projects-dialog .cp-title-row { display: flex; align-items: center; gap: 12px; margin-top: 5px; }
#cudic-projects-dialog h2 {
  flex: 1; min-width: 0; margin: 0;
  font: 600 20px/1.25 "Geist", system-ui, sans-serif;
  letter-spacing: -.02em;
}
#cudic-projects-dialog .cp-new {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 32px; flex: 0 0 auto; padding: 0 11px;
  border: 1px solid var(--cp-line); border-radius: 6px;
  background: transparent; color: var(--cp-white); cursor: pointer;
  font: 500 13px/1 "Geist", system-ui, sans-serif; letter-spacing: -.01em;
  transition: background-color 160ms ease-out, border-color 160ms ease-out;
}
#cudic-projects-dialog .cp-new svg { width: 15px; height: 15px; }
#cudic-projects-dialog .cp-new:hover { border-color: #4a4a4a; background: var(--cp-raised); }
#cudic-projects-dialog .cp-sub { margin: 6px 0 0; color: var(--cp-ash); font-size: 13px; line-height: 1.5; text-wrap: pretty; }
#cudic-projects-dialog .cp-search {
  display: flex; align-items: center; gap: 8px;
  margin-top: 14px; padding: 0 10px; height: 34px;
  border: 1px solid var(--cp-line); border-radius: 6px;
  background: #1f1f1f; color: var(--cp-mute);
  transition: border-color 160ms ease-out, box-shadow 160ms ease-out, color 160ms ease-out;
}
#cudic-projects-dialog .cp-search:focus-within {
  border-color: rgba(255, 140, 26, .6);
  box-shadow: 0 0 0 2px rgba(255, 140, 26, .16);
  color: var(--cp-ash);
}
#cudic-projects-dialog .cp-search svg { width: 15px; height: 15px; flex: 0 0 auto; }
#cudic-projects-dialog .cp-search input {
  width: 100%; min-width: 0; padding: 0;
  border: 0; outline: 0; background: none;
  color: var(--cp-white);
  font: 400 13px/1 "Geist", system-ui, sans-serif;
}
#cudic-projects-dialog .cp-search input::placeholder { color: var(--cp-mute); }
#cudic-projects-dialog .cp-search input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }

/* the list — one surface, hairlines between rows, no per-row cards */
#cudic-projects-dialog .cp-list {
  flex: 1; min-height: 120px; overflow-y: auto; overscroll-behavior: contain;
  scrollbar-color: #3b3b3b transparent; scrollbar-width: thin;
}
#cudic-projects-dialog .cp-list::-webkit-scrollbar { width: 10px; height: 10px; }
#cudic-projects-dialog .cp-list::-webkit-scrollbar-thumb { background: #3b3b3b; border: 2px solid var(--cp-panel); border-radius: 999px; }
#cudic-projects-dialog .cp-row {
  position: relative; display: flex; align-items: stretch;
  border-top: 1px solid var(--cp-line-soft);
  transition: background-color 140ms ease-out;
}
#cudic-projects-dialog .cp-row:first-child { border-top: 0; }
#cudic-projects-dialog .cp-row:hover { background: var(--cp-raised); }
#cudic-projects-dialog .cp-row.is-current { background: var(--cp-tint); }
#cudic-projects-dialog .cp-row.is-busy { opacity: .6; }
#cudic-projects-dialog .cp-row.is-current::before {
  content: ""; position: absolute; left: 0; top: 8px; bottom: 8px;
  width: 2px; border-radius: 0 2px 2px 0; background: var(--cp-signal);
}
#cudic-projects-dialog .cp-hit {
  display: grid; grid-template-columns: 40px minmax(0, 1fr) auto;
  align-items: center; gap: 12px; flex: 1; min-width: 0;
  padding: 10px 10px 10px 18px;
  border: 0; background: none; color: inherit;
  text-align: left; font: inherit; cursor: pointer;
}
#cudic-projects-dialog .cp-hit-editing { cursor: default; }
#cudic-projects-dialog .cp-hit-editing .cp-flag { display: none; }
#cudic-projects-dialog .cp-row.is-editing .cp-actions { display: none; }
#cudic-projects-dialog .cp-thumb {
  position: relative; display: flex; align-items: center; justify-content: center;
  width: 40px; height: 40px; overflow: hidden;
  border: 1px solid var(--cp-line); border-radius: 6px;
  background: #191919; color: var(--cp-ash);
  font: 500 14px/1 "Geist Mono", ui-monospace, monospace;
}
#cudic-projects-dialog .cp-thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#cudic-projects-dialog .cp-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
#cudic-projects-dialog .cp-name {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cp-white); font-size: 13.5px; font-weight: 500; letter-spacing: -.01em;
}
#cudic-projects-dialog .cp-meta {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cp-mute);
  font: 400 11px/1.4 "Geist Mono", ui-monospace, monospace;
  letter-spacing: .08em; text-transform: uppercase;
}
#cudic-projects-dialog .cp-flag {
  flex: 0 0 auto;
  color: var(--cp-signal);
  font: 500 11px/1.4 "Geist Mono", ui-monospace, monospace;
  letter-spacing: .1em; text-transform: uppercase;
}
#cudic-projects-dialog .cp-actions {
  display: flex; align-items: center; gap: 2px; padding: 0 8px 0 0;
  opacity: 0; transition: opacity 140ms ease-out;
}
#cudic-projects-dialog .cp-row:hover .cp-actions,
#cudic-projects-dialog .cp-row:focus-within .cp-actions { opacity: 1; }
#cudic-projects-dialog .cp-actions button {
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; padding: 0;
  border: 1px solid transparent; border-radius: 6px;
  background: none; color: var(--cp-ash); cursor: pointer;
  transition: border-color 160ms ease-out, color 160ms ease-out;
}
#cudic-projects-dialog .cp-actions button:hover { border-color: #4a4a4a; color: var(--cp-white); }
#cudic-projects-dialog .cp-actions button:disabled { opacity: .4; cursor: default; }

/* rename — an input and two buttons, no orange (the current row owns it) */
#cudic-projects-dialog .cp-rename { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; }
#cudic-projects-dialog .cp-rename input {
  flex: 1; min-width: 0; height: 30px; padding: 0 9px;
  border: 1px solid var(--cp-line); border-radius: 6px;
  outline: 0; background: #262626; color: var(--cp-white);
  font: 400 13px/1 "Geist", system-ui, sans-serif;
}
#cudic-projects-dialog .cp-rename input:focus {
  border-color: rgba(255, 140, 26, .6);
  box-shadow: 0 0 0 2px rgba(255, 140, 26, .16);
}
#cudic-projects-dialog .cp-rename button {
  height: 30px; flex: 0 0 auto; padding: 0 10px;
  border-radius: 6px; cursor: pointer;
  font: 500 12px/1 "Geist", system-ui, sans-serif; letter-spacing: -.01em;
}
#cudic-projects-dialog .cp-rename-save { border: 1px solid var(--cp-raised); background: var(--cp-raised); color: var(--cp-white); }
#cudic-projects-dialog .cp-rename-save:hover { border-color: #4a4a4a; }
#cudic-projects-dialog .cp-rename-cancel { border: 1px solid var(--cp-line); background: transparent; color: var(--cp-ash); }
#cudic-projects-dialog .cp-rename-cancel:hover { background: var(--cp-raised); color: var(--cp-white); }
#cudic-projects-dialog .cp-rename button:disabled { opacity: .5; cursor: default; }

/* states — a sentence, then the one thing to press */
#cudic-projects-dialog .cp-empty {
  display: flex; flex-direction: column; align-items: center;
  padding: 34px 28px 38px; text-align: center;
}
#cudic-projects-dialog .cp-empty strong {
  color: var(--cp-white); font-size: 16px; font-weight: 600; letter-spacing: -.02em;
}
#cudic-projects-dialog .cp-empty span {
  margin-top: 6px; max-width: 32ch;
  color: var(--cp-ash); font-size: 13px; line-height: 1.55; text-wrap: pretty;
}
#cudic-projects-dialog .cp-state { padding: 32px 20px; color: var(--cp-mute); text-align: center; font-size: 13px; }
#cudic-projects-dialog .cp-cta {
  display: inline-flex; align-items: center; justify-content: center;
  height: 32px; margin-top: 16px; padding: 0 14px;
  border: 1px solid var(--cp-signal); border-radius: 6px;
  background: var(--cp-signal); color: var(--cp-on-signal);
  font: 500 13px/1 "Geist", system-ui, sans-serif; letter-spacing: -.01em;
  text-decoration: none; cursor: pointer;
  transition: background-color 160ms ease-out, border-color 160ms ease-out;
}
#cudic-projects-dialog .cp-cta:hover { background: var(--cp-signal-hover); border-color: var(--cp-signal-hover); }
#cudic-projects-dialog .cp-retry {
  height: 32px; margin-top: 16px; padding: 0 12px;
  border: 1px solid var(--cp-line); border-radius: 6px;
  background: transparent; color: var(--cp-white); cursor: pointer;
  font: 500 13px/1 "Geist", system-ui, sans-serif; letter-spacing: -.01em;
}
#cudic-projects-dialog .cp-retry:hover { border-color: #4a4a4a; background: var(--cp-raised); }

/* foot — where you are, what just happened, how many */
#cudic-projects-dialog .cp-foot {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 18px 10px; border-top: 1px solid var(--cp-line-soft);
}
#cudic-projects-dialog .cp-who {
  max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cp-ash); font: 400 12px/1.4 "Geist", system-ui, sans-serif;
}
#cudic-projects-dialog .cp-status {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cp-mute);
  font: 400 11px/1.4 "Geist Mono", ui-monospace, monospace; letter-spacing: .04em;
}
#cudic-projects-dialog .cp-status.is-bad { color: var(--cp-white); }
#cudic-projects-dialog .cp-count {
  flex: 0 0 auto; color: var(--cp-mute);
  font: 400 11px/1.4 "Geist Mono", ui-monospace, monospace;
  letter-spacing: .1em; text-transform: uppercase;
}
@media (hover: none) {
  #cudic-projects-dialog .cp-actions { opacity: 1; }
}
`;
  document.head.appendChild(style);
}

function rowHtml(p: MineProject, base: string): string {
  const title = projectName(p);
  const current = p.id === getProjectId();
  const when = timeAgo(p.updated_at || p.created_at);
  // Status prints once. It used to sit in a pill and again in the same line.
  const meta =
    (p.published ? 'Published' : 'Draft') + ' · ' + (when ? 'Updated ' + when : 'Not saved yet');
  const thumb =
    '<span aria-hidden="true">' + esc(title.charAt(0).toUpperCase()) + '</span>' +
    (p.has_thumb
      ? '<img src="' + esc(base + '/api/games/' + encodeURIComponent(p.id) + '/thumbnail') + '" alt="" loading="lazy">'
      : '');
  return (
    '<div class="cp-row' + (current ? ' is-current' : '') + '" data-project-id="' + esc(p.id) + '">' +
      '<button type="button" class="cp-hit" data-act="open"' +
      (current ? ' aria-current="true"' : '') +
      ' aria-label="' + (current ? 'Current project: ' : 'Open ') + esc(title) + '">' +
        '<span class="cp-thumb">' + thumb + '</span>' +
        '<span class="cp-copy"><span class="cp-name">' + esc(title) + '</span>' +
        '<span class="cp-meta">' + esc(meta) + '</span></span>' +
        (current ? '<span class="cp-flag">Current</span>' : '') +
      '</button>' +
      '<span class="cp-actions">' +
        '<button type="button" data-act="rename" title="Rename project" aria-label="Rename ' + esc(title) + '">' +
          icon('pencil', 13, 1.8) + '</button>' +
        '<button type="button" data-act="duplicate" title="Duplicate project" aria-label="Duplicate ' + esc(title) + '">' +
          icon('copy', 13, 1.8) + '</button>' +
      '</span>' +
    '</div>'
  );
}

/** Signed out: one sentence and the one thing to press. */
function signInState(): string {
  // A same-tab hop to /login would throw away the project Studio has open, so
  // the sign-in page opens beside this one; the storage listener refills the list.
  return (
    '<div class="cp-empty"><strong>Sign in to switch projects</strong>' +
    '<span>Your projects are tied to your Cudic account. Sign in in a new tab and they show up here.</span>' +
    '<a class="cp-cta" href="/login" target="_blank" rel="noopener">Sign in</a></div>'
  );
}

function setFooter(text: string): void {
  if (countEl != null) countEl.textContent = text;
}

/**
 * The footer's middle line: what just happened.
 *
 * It used to be written into the count, so one rename replaced "6 projects"
 * with a sentence. Failures go white — orange means pressable, not wrong.
 */
function setStatus(text: string, bad = false): void {
  if (statusEl == null) return;
  statusEl.textContent = text;
  statusEl.classList.toggle('is-bad', bad);
}

function paintList(): void {
  if (listEl == null) return;
  const q = (searchEl?.value || '').trim().toLowerCase();
  if (projects.length === 0) {
    listEl.innerHTML =
      '<div class="cp-empty"><strong>No projects yet</strong>' +
      '<span>Start from a template and it will show up here.</span>' +
      '<button type="button" class="cp-cta" data-act="new">New project</button></div>';
    setFooter('0 projects');
    return;
  }
  const visible = projects.filter((p) => projectName(p).toLowerCase().includes(q));
  if (visible.length === 0) {
    listEl.innerHTML = '<div class="cp-state">No projects match “' + esc(q) + '”.</div>';
    setFooter('0 of ' + projects.length + ' projects');
    return;
  }
  listEl.innerHTML = visible.map((p) => rowHtml(p, baseUrl)).join('');
  for (const img of listEl.querySelectorAll('img')) {
    img.addEventListener('error', () => img.remove());
  }
  setFooter(visible.length + (visible.length === 1 ? ' project' : ' projects'));
}

function showState(html: string): void {
  if (listEl != null) listEl.innerHTML = html;
}

async function loadProjects(): Promise<void> {
  const run = ++loadRun;
  if (listEl == null) return;
  projects = [];
  showState('<div class="cp-state">Loading your projects…</div>');
  setFooter('Loading…');
  setStatus('');

  const token = await liveToken();
  if (run !== loadRun) return;
  if (token == null) {
    showState(signInState());
    setFooter('—');
    setStatus('Signed out');
    return;
  }

  const base = await apiBase();
  if (run !== loadRun) return;
  try {
    const res = await fetch(base + '/api/games/mine?t=' + Date.now(), {
      headers: headers(false, token),
      cache: 'no-store'
    });
    if (run !== loadRun) return;
    if (res.status === 401) {
      showState(signInState());
      setFooter('—');
      setStatus('Signed out');
      return;
    }
    if (!res.ok) throw new Error('Projects request failed (' + res.status + ').');
    const data = (await res.json().catch(() => null)) as { games?: MineProject[] } | null;
    if (run !== loadRun) return;
    projects = Array.isArray(data?.games)
      ? data.games.filter((p): p is MineProject => p != null && typeof p.id === 'string')
      : [];
    baseUrl = base;
    paintList();
  } catch (e) {
    if (run !== loadRun) return;
    showState(
      '<div class="cp-empty"><strong>Couldn’t load your projects</strong>' +
      '<span>' + esc((e as Error).message || 'Check your connection and try again.') + '</span>' +
      '<button type="button" class="cp-retry" id="cpRetry">Try again</button></div>'
    );
    setFooter('—');
    setStatus('Load failed', true);
    listEl.querySelector('#cpRetry')?.addEventListener('click', () => void loadProjects());
  }
}

function projectOf(row: HTMLElement): MineProject | null {
  const id = row.dataset.projectId;
  if (id == null) return null;
  return projects.find((p) => p.id === id) ?? null;
}

function setRowBusy(row: HTMLElement, busy: boolean): void {
  row.classList.toggle('is-busy', busy);
  row.setAttribute('aria-busy', busy ? 'true' : 'false');
  for (const button of row.querySelectorAll('button')) button.disabled = busy;
}

async function saveOpenProject(): Promise<boolean> {
  if (READ_ONLY || getProjectId() == null) return true;
  try {
    return await saveBeforeSwitch();
  } catch {
    return false;
  }
}

async function startNewProject(): Promise<void> {
  if (!(await saveOpenProject())) {
    setStatus('Save failed — staying on the current project', true);
    return;
  }
  dialogEl?.close();
  await offerTemplatePicker(true);
}

async function renameProject(p: MineProject, title: string): Promise<boolean> {
  const token = await liveToken();
  if (token == null) {
    setStatus('Sign in to rename projects', true);
    return false;
  }
  try {
    const base = await apiBase();
    const res = await fetch(base + '/api/games/' + encodeURIComponent(p.id), {
      method: 'PUT',
      headers: headers(true, token),
      body: JSON.stringify({ title })
    });
    const d = (await res.json().catch(() => null)) as { game?: { title?: string | null }; error?: string } | null;
    if (!res.ok || d?.game == null) throw new Error(d?.error || 'Rename failed (' + res.status + ').');
    p.title = (d.game.title || title).slice(0, 100);
    if (p.id === getProjectId()) setProjectTitle(p.title);
    return true;
  } catch (e) {
    setStatus('Rename failed: ' + ((e as Error).message || 'try again'), true);
    return false;
  }
}

function beginRename(row: HTMLElement, p: MineProject): void {
  if (row.classList.contains('is-busy')) return;
  const hit = row.querySelector<HTMLButtonElement>('.cp-hit');
  if (hit == null) return;
  const title = projectName(p);

  // Replace the row's open button with a div so the input and its two buttons
  // are not nested inside a button, which browsers treat as invalid markup.
  const form = document.createElement('div');
  form.className = 'cp-hit cp-hit-editing';
  row.classList.add('is-editing');
  while (hit.firstChild != null) form.appendChild(hit.firstChild);
  hit.replaceWith(form);
  const copy = form.querySelector('.cp-copy');
  if (copy == null) return;
  copy.innerHTML =
    '<span class="cp-rename">' +
      '<input class="cp-rename-input" type="text" maxlength="100" value="' + esc(title) + '" aria-label="Project name">' +
      '<button type="button" class="cp-rename-save">Save</button>' +
      '<button type="button" class="cp-rename-cancel">Cancel</button>' +
    '</span>';

  const input = copy.querySelector<HTMLInputElement>('.cp-rename-input');
  const saveBtn = copy.querySelector<HTMLButtonElement>('.cp-rename-save');
  const cancelBtn = copy.querySelector<HTMLButtonElement>('.cp-rename-cancel');
  input?.focus();
  input?.select();

  const cancel = (): void => {
    paintList();
  };
  const commit = async (): Promise<void> => {
    if (input == null) return;
    const next = input.value.trim();
    if (next === '') {
      input.setCustomValidity('Give the project a name.');
      input.reportValidity();
      return;
    }
    if (next === title) {
      paintList();
      return;
    }
    input.disabled = true;
    if (saveBtn != null) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
    }
    if (cancelBtn != null) cancelBtn.disabled = true;
    if (await renameProject(p, next)) {
      paintList();
      if (p.id === getProjectId()) {
        const currentLabel = dialogEl?.querySelector<HTMLElement>('.cp-who');
        if (currentLabel != null) currentLabel.textContent = p.title || next;
      }
      setStatus('Renamed to “' + next + '”');
      return;
    }
    input.disabled = false;
    if (saveBtn != null) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save';
    }
    if (cancelBtn != null) cancelBtn.disabled = false;
    input.focus();
  };

  input?.addEventListener('input', () => input.setCustomValidity(''));
  input?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void commit();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
    }
  });
  saveBtn?.addEventListener('click', () => void commit());
  cancelBtn?.addEventListener('click', cancel);
}

async function duplicateProject(row: HTMLElement, p: MineProject): Promise<void> {
  if (row.classList.contains('is-busy')) return;
  const token = await liveToken();
  if (token == null) {
    setStatus('Sign in to duplicate projects', true);
    return;
  }
  if (p.id === getProjectId() && !(await saveOpenProject())) {
    setStatus('Save failed — nothing was duplicated', true);
    return;
  }

  setRowBusy(row, true);
  setStatus('Duplicating “' + projectName(p) + '”…');
  try {
    const base = await apiBase();
    const res = await fetch(base + '/api/games/' + encodeURIComponent(p.id) + '/fork', {
      method: 'POST',
      headers: headers(false, token)
    });
    const d = (await res.json().catch(() => null)) as { game?: { id?: string }; error?: string } | null;
    if (!res.ok || d?.game?.id == null) {
      throw new Error(d?.error || 'Duplicate failed (' + res.status + ').');
    }
    const copyTitle = (projectName(p) + ' copy').slice(0, 100);
    let named = true;
    try {
      const namedRes = await fetch(base + '/api/games/' + encodeURIComponent(d.game.id), {
        method: 'PUT',
        headers: headers(true, token),
        body: JSON.stringify({ title: copyTitle })
      });
      named = namedRes.ok;
    } catch {
      named = false;
    }
    await loadProjects();
    if (dialogEl != null) {
      const listed = projects.some((project) => project.id === d.game?.id);
      setStatus(
        listed
          ? 'Duplicated — “' + (named ? copyTitle : projectName(p) + ' (fork)') + '” is ready to open'
          : 'Duplicated — refresh the list to see the copy'
      );
    }
  } catch (e) {
    if (dialogEl != null) {
      setRowBusy(row, false);
      setStatus('Duplicate failed: ' + ((e as Error).message || 'try again'), true);
    }
  }
}

async function chooseProject(row: HTMLElement, p: MineProject): Promise<void> {
  if (p.id === getProjectId()) {
    dialogEl?.close();
    return;
  }

  setRowBusy(row, true);
  setStatus(READ_ONLY ? 'Opening…' : 'Saving the current project…');

  if (!(await saveOpenProject())) {
    setRowBusy(row, false);
    setStatus('Save failed — staying on the current project', true);
    return;
  }

  location.assign('/studio?id=' + encodeURIComponent(p.id));
}

/** Open the project picker, or focus the one already open. */
export function openProjectPicker(): void {
  if (dialogEl != null) {
    dialogEl.querySelector<HTMLInputElement>('.cp-search input')?.focus();
    return;
  }
  ensureStyle();

  const dlg = document.createElement('dialog');
  dlg.id = 'cudic-projects-dialog';
  dlg.setAttribute('aria-labelledby', 'cudic-projects-title');
  const current = getProjectTitle();
  dlg.innerHTML =
    '<div class="cp-head">' +
      '<div class="cp-top"><span class="cp-kicker">Cudic Studio</span>' +
        '<button type="button" class="cp-close" id="cpClose" title="Close" aria-label="Close project picker">' +
        icon('x', 16, 1.8) + '</button></div>' +
      '<div class="cp-title-row"><h2 id="cudic-projects-title">Your projects</h2>' +
        '<button type="button" class="cp-new" id="cpNew">' + icon('plus', 15, 1.8) +
        '<span>New project</span></button></div>' +
      '<p class="cp-sub">Open another project, start a new one, or manage a copy. ' +
      (READ_ONLY ? 'This view is read-only.' : 'Studio saves the open one first.') + '</p>' +
      '<label class="cp-search">' + icon('search', 15, 1.8) +
        '<input type="search" placeholder="Filter projects" aria-label="Filter projects" autocomplete="off"></label>' +
    '</div>' +
    '<div class="cp-list" aria-live="polite"></div>' +
    '<div class="cp-foot"><span class="cp-who">' + esc(current) + '</span>' +
      '<span class="cp-status" id="cpStatus"></span>' +
      '<span class="cp-count" id="cpCount">Loading…</span></div>';

  document.body.appendChild(dlg);
  dialogEl = dlg;
  listEl = dlg.querySelector('.cp-list');
  searchEl = dlg.querySelector('.cp-search input');
  countEl = dlg.querySelector('#cpCount');
  statusEl = dlg.querySelector('#cpStatus');

  dlg.querySelector('#cpClose')?.addEventListener('click', () => dlg.close());
  dlg.querySelector('#cpNew')?.addEventListener('click', () => void startNewProject());
  dlg.addEventListener('click', (ev) => {
    if (ev.target === dlg) dlg.close();
  });
  // Signing in happens in the tab the CTA opened, which writes the session key
  // to localStorage — watch it so this dialog fills itself in.
  const onStorage = (ev: StorageEvent): void => {
    if (ev.key != null && ev.key.startsWith('sb-') && ev.key.endsWith('-auth-token')) {
      void loadProjects();
    }
  };
  window.addEventListener('storage', onStorage);
  dlg.addEventListener('close', () => {
    window.removeEventListener('storage', onStorage);
    dlg.remove();
    if (dialogEl === dlg) dialogEl = null;
    listEl = null;
    searchEl = null;
    countEl = null;
    statusEl = null;
    projects = [];
  });
  searchEl?.addEventListener('input', paintList);
  listEl?.addEventListener('click', (ev) => {
    const action = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-act]');
    if (action == null || action.disabled) return;
    if (action.dataset.act === 'new') {
      void startNewProject();
      return;
    }
    const row = action.closest<HTMLElement>('.cp-row');
    if (row == null) return;
    const p = projectOf(row);
    if (p == null) return;
    if (action.dataset.act === 'open') void chooseProject(row, p);
    else if (action.dataset.act === 'rename') beginRename(row, p);
    else if (action.dataset.act === 'duplicate') void duplicateProject(row, p);
  });

  dlg.showModal();
  searchEl?.focus();
  void loadProjects();
}
