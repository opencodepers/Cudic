/* file: studio/src/main.ts
 * what: Studio's entry point — boots the @codingame/monaco-vscode-api workbench,
 *   applies CIDE branding (#cudic-brand in the title bar), mounts the Cudic
 *   top-bar buttons, registers Cudic's commands and keybindings.
 * invariants: Ctrl+S stays bound to glox.saveProject inside initUserKeybindings —
 *   the built-in files.save is not wired up, so an unbound Ctrl+S is a silent
 *   no-op. READ_ONLY must lock every code editor, including ones opened later,
 *   or "See inside" is a read-only label on an editable file. The old purple
 *   cube icon is gone from the chrome; don't bring it back. Any edit here needs
 *   `cd studio && npm run build`.
 * see: AGENTS.md 12.17, 12.22 */

// Cudic Studio Phase 1 — workbench shell + built-in Cudic panels
import '@codingame/monaco-vscode-theme-defaults-default-extension';
import '@codingame/monaco-vscode-theme-seti-default-extension';
import '@codingame/monaco-vscode-javascript-default-extension';
import '@codingame/monaco-vscode-html-default-extension';
import '@codingame/monaco-vscode-css-default-extension';
import '@codingame/monaco-vscode-json-default-extension';
// Cudic extension: Preview webview, Run command, nav sidebar, toggle
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';
import ExtensionHostWorker from '@codingame/monaco-vscode-api/workers/extensionHost.worker?worker';
import TextMateWorker from '@codingame/monaco-vscode-textmate-service-override/worker?worker';
import SearchWorker from '@codingame/monaco-vscode-search-service-override/worker?worker';
import OutputLinkWorker from '@codingame/monaco-vscode-output-service-override/worker?worker';
// Extension-host iframe asks for a URL string via getWorkerUrl (not getWorker).
import extensionHostWorkerUrl from '@codingame/monaco-vscode-api/workers/extensionHost.worker?worker&url';
// Cudic built-ins (Preview as editor tab + commands) — registered directly with
// the workbench, no vsix, cannot be uninstalled.
import './glox';
import { seedPreviewDoc } from './glox';
import { icon, type IconName } from './icons';
import { openProjectPicker } from './projects';
import './style.css';
import {
  bootProject,
  READ_ONLY,
  applyProjectToProvider,
  registerProjectCommands,
  startSnapshotWatcher,
  offerTemplatePicker
} from './project';
import { registerRevisionCommands } from './revisions';
import { registerCollabCommands } from './collab';
import { registerSourceControl } from './source-control';
import { registerCudicAi, setSupaToken } from './cudic-ai/extension';
import { registerCudicMusic } from './cudic-music/extension';
import * as monaco from 'monaco-editor';
import * as vscode from 'vscode';
import {
  initialize as initializeMonacoService,
  type IEditorOverrideServices
} from '@codingame/monaco-vscode-api';
import getConfigurationServiceOverride, {
  initUserConfiguration
} from '@codingame/monaco-vscode-configuration-service-override';
import { initUserKeybindings } from '@codingame/monaco-vscode-keybindings-service-override';
import {
  RegisteredFileSystemProvider,
  RegisteredMemoryFile,
  registerFileSystemOverlay
} from '@codingame/monaco-vscode-files-service-override';
import getModelServiceOverride from '@codingame/monaco-vscode-model-service-override';
import getNotificationServiceOverride from '@codingame/monaco-vscode-notifications-service-override';
import getDialogsServiceOverride from '@codingame/monaco-vscode-dialogs-service-override';
import getTextmateServiceOverride from '@codingame/monaco-vscode-textmate-service-override';
import getThemeServiceOverride from '@codingame/monaco-vscode-theme-service-override';
import getLanguagesServiceOverride from '@codingame/monaco-vscode-languages-service-override';
import getWorkbenchServiceOverride from '@codingame/monaco-vscode-workbench-service-override';
import getQuickAccessServiceOverride from '@codingame/monaco-vscode-quickaccess-service-override';
import getStorageServiceOverride from '@codingame/monaco-vscode-storage-service-override';
import getExtensionServiceOverride from '@codingame/monaco-vscode-extensions-service-override';
import getExtensionGalleryServiceOverride from '@codingame/monaco-vscode-extension-gallery-service-override';
import getExplorerServiceOverride from '@codingame/monaco-vscode-explorer-service-override';
import getSearchServiceOverride from '@codingame/monaco-vscode-search-service-override';
import getMarkersServiceOverride from '@codingame/monaco-vscode-markers-service-override';
import getOutputServiceOverride from '@codingame/monaco-vscode-output-service-override';
import getStatusBarServiceOverride from '@codingame/monaco-vscode-view-status-bar-service-override';
import getTitleBarServiceOverride from '@codingame/monaco-vscode-view-title-bar-service-override';
import getLifecycleServiceOverride from '@codingame/monaco-vscode-lifecycle-service-override';
import getEnvironmentServiceOverride from '@codingame/monaco-vscode-environment-service-override';
import getWorkspaceTrustServiceOverride from '@codingame/monaco-vscode-workspace-trust-service-override';
import getWorkingCopyServiceOverride from '@codingame/monaco-vscode-working-copy-service-override';
import getPreferencesServiceOverride from '@codingame/monaco-vscode-preferences-service-override';
import getSnippetServiceOverride from '@codingame/monaco-vscode-snippets-service-override';
import getEmmetServiceOverride from '@codingame/monaco-vscode-emmet-service-override';
import getAccessibilityServiceOverride from '@codingame/monaco-vscode-accessibility-service-override';
import type { IWorkbenchConstructionOptions } from '@codingame/monaco-vscode-api';
import { EnvironmentOverride } from '@codingame/monaco-vscode-api/workbench';

// In-memory workspace, filled from the Cudic backend project (?id=) or demo files
const fileSystemProvider = new RegisteredFileSystemProvider(false);
const boot = await bootProject();
applyProjectToProvider(fileSystemProvider, boot);
// Nothing to protect in a read-only view: the project is someone else's, and
// autosaving their files into this browser's ring would only confuse a later
// visit of our own.
if (!READ_ONLY) startSnapshotWatcher();
fileSystemProvider.registerFile(
  new RegisteredMemoryFile(
    monaco.Uri.file('/workspace.code-workspace'),
    JSON.stringify({ folders: [{ path: '/workspace', name: boot.title }] }, null, 2)
  )
);
registerFileSystemOverlay(1, fileSystemProvider);
// Asset-only projects may have zero text files — never open a garbage URI.
const bootKeys = Object.keys(boot.files);
const firstFile =
  boot.files['index.html'] != null
    ? '/workspace/index.html'
    : bootKeys.length > 0
      ? '/workspace/' + bootKeys[0]
      : null;

// Workers as bundled constructors (Vite ?worker chunks — self-contained, correct URLs).
// NOTE: getWorkerUrl/getWorkerOptions are intentionally absent: the lib falls back
// to getWorker, and URL strings built with `new URL(pkg-path, import.meta.url)`
// 404 in production builds (Vite only rewrites relative asset paths).
const win = window as unknown as { MonacoEnvironment?: unknown };
win.MonacoEnvironment = {
  // Called by the web-worker extension-host iframe: must return a URL string.
  // Other labels fall through to getWorker below.
  getWorkerUrl: function (_moduleId: unknown, label: string) {
    if (label === 'extensionHostWorkerMain') return extensionHostWorkerUrl;
    return undefined;
  },
  // extensionHost.worker is an ES module (uses import.meta) — classic Worker
  // would crash on importScripts; the iframe path reads options from here.
  getWorkerOptions: function (_moduleId: unknown, label: string) {
    if (label === 'extensionHostWorkerMain') return { type: 'module' };
    return undefined;
  },
  getWorker: function (_moduleId: unknown, label: string) {
    switch (label) {
      case 'editorWorkerService':
      case 'TextEditorWorker':
        return new EditorWorker();
      case 'extensionHostWorkerMain':
        return new ExtensionHostWorker();
      case 'TextMateWorker':
        return new TextMateWorker();
      case 'LocalFileSearchWorker':
        return new SearchWorker();
      case 'OutputLinkDetectionWorker':
        return new OutputLinkWorker();
      default:
        throw new Error(`Worker ${label} not found`);
    }
  }
};

// Dark default before init (prevents theme flicker)
await Promise.all([
  initUserConfiguration(
    JSON.stringify({
      'workbench.colorTheme': 'Default Dark+',
      'workbench.iconTheme': 'vs-seti',
      'editor.fontSize': 13,
      // The workspace has to be read-only before the first editor is created.
      // Monaco's readOnly option alone leaves the native edit context able to
      // accept text, so mark every workspace file in VS Code's own config and
      // let the workbench derive editor read-only from the file.
      ...(READ_ONLY ? { 'files.readonlyInclude': { '**/*': true } } : {})
    })
  ),
  // Desktop VS Code (incl. Simple Browser) swallows Ctrl+Shift+P, so our own
  // palette gets an unbound-by-default chord that passes through to the page.
  // Ctrl+S: without this the built-in workbench.action.files.save runs — it
  // isn't wired up here, so the keystroke vanishes and users think saving
  // is broken ("Null extension description" surfaced through its old
  // extension-host save path). Route the keys to the Cudic save command.
  initUserKeybindings(
    JSON.stringify([
      { key: 'ctrl+shift+alt+p', command: 'workbench.action.showCommands' },
      { key: 'ctrl+s', command: 'glox.saveProject' },
    ])
  )
]);

const commonServices: IEditorOverrideServices = {
  ...getModelServiceOverride(),
  ...getNotificationServiceOverride(),
  ...getDialogsServiceOverride(),
  ...getConfigurationServiceOverride(),
  ...getTextmateServiceOverride(),
  ...getThemeServiceOverride(),
  ...getLanguagesServiceOverride(),
  ...getExtensionServiceOverride({ enableWorkerExtensionHost: true }),
  ...getExtensionGalleryServiceOverride({ webOnly: false }),
  ...getStorageServiceOverride(),
  ...getExplorerServiceOverride(),
  ...getSearchServiceOverride(),
  ...getMarkersServiceOverride(),
  ...getOutputServiceOverride(),
  ...getStatusBarServiceOverride(),
  ...getTitleBarServiceOverride(),
  ...getLifecycleServiceOverride(),
  ...getEnvironmentServiceOverride(),
  ...getWorkspaceTrustServiceOverride(),
  ...getWorkingCopyServiceOverride(),
  ...getPreferencesServiceOverride(),
  ...getSnippetServiceOverride(),
  ...getEmmetServiceOverride(),
  ...getAccessibilityServiceOverride()
};

const constructOptions: IWorkbenchConstructionOptions = {
  // Workspace trust disabled entirely: everything is always trusted (no Restricted Mode)
  enableWorkspaceTrust: false,
  windowIndicator: { label: 'CIDE', tooltip: 'Cudic IDE', command: '' },
  workspaceProvider: {
    trusted: true,
    async open() {
      window.open(window.location.href);
      return true;
    },
    workspace: { workspaceUri: monaco.Uri.file('/workspace.code-workspace') }
  },
  defaultLayout: {
    editors:
      firstFile != null ? [{ uri: monaco.Uri.file(firstFile), viewColumn: 1 }] : []
  },
  productConfiguration: {
    nameShort: 'CIDE',
    nameLong: 'Cudic IDE',
    extensionsGallery: {
      serviceUrl: 'https://open-vsx.org/vscode/gallery',
      resourceUrlTemplate:
        'https://open-vsx.org/vscode/unpkg/{publisher}/{name}/{version}/{path}',
      extensionUrlTemplate: 'https://open-vsx.org/vscode/gallery/{publisher}/{name}/latest',
      controlUrl: '',
      nlsBaseUrl: ''
    }
  },
  configurationDefaults: {
    'window.title': 'CIDE${separator}${dirty}${activeEditorShort}'
  }
};

const envOptions: EnvironmentOverride = {
  userHome: vscode.Uri.file('/')
};

// Shadow DOM keeps workbench CSS off the rest of the page (and vice versa)
let container: HTMLElement = document.getElementById('workbench')!;
container.style.height = '100vh';
const shadowRoot = container.attachShadow({ mode: 'open' });
const workbenchElement = document.createElement('div');
workbenchElement.style.height = '100vh';
shadowRoot.appendChild(workbenchElement);

await initializeMonacoService(
  {
    ...commonServices,
    ...getWorkbenchServiceOverride(),
    ...getQuickAccessServiceOverride({
      isKeybindingConfigurationVisible: () => true,
      shouldUseGlobalPicker: () => true
    })
  },
  workbenchElement,
  constructOptions,
  envOptions
);

// "See inside" is a read, not a silent edit: block typing in every code
// editor, including files opened after boot. Save/publish guards alone let the
// model accept keystrokes that could never be persisted.
if (READ_ONLY) {
  const lockEditor = (editor: monaco.editor.ICodeEditor): void => {
    editor.updateOptions({
      readOnly: true,
      domReadOnly: true,
      readOnlyMessage: { value: 'Read-only — fork this game to edit.' }
    });
  };
  monaco.editor.onDidCreateEditor(lockEditor);
  for (const editor of monaco.editor.getEditors()) lockEditor(editor);
}

// Cudic ads: slim banner strip under the workbench (#studioAd in
// index.html). Stays hidden until an ad actually fills it, so blockers
// and localhost lose zero status-bar space.
try {
  const strip = document.getElementById('studioAd');
  if (strip) {
    let tries = 0;
    const adTimer = setInterval(() => {
      tries++;
      if (strip.querySelector('iframe')) {
        strip.classList.add('ad-live');
        container.style.height = 'calc(100vh - 60px)';
        workbenchElement.style.height = 'calc(100vh - 60px)';
        clearInterval(adTimer);
      } else if (tries > 24) clearInterval(adTimer);
    }, 500);
  }
} catch {
  // ads never load — Studio keeps full height, no harm done
}

// Phase 2 — Cudic: Save project / Import files / Import folder / Export as zip
registerProjectCommands();
registerRevisionCommands();
registerCollabCommands(shadowRoot);
// Source Control: change list + commit box + history, in the sidebar.
registerSourceControl(shadowRoot);

// Template-first new projects: a fresh draft (no ?id, no ?template, no saved
// work in this browser) gets one pick of a starter game. Escaping just keeps
// the blank shell — the picker doesn't re-ask within this tab session.
if (boot.freshDraft) void offerTemplatePicker();

// Cudic AI built-in (right-side chat panel + ghost autocomplete).
void registerCudicAi(shadowRoot);
// Cudic Music tab (bottom-panel picker — your tracks + everyone's).
void registerCudicMusic(shadowRoot);
function pushSupaToken(): void {
  try {
    const raw = localStorage.getItem('sb-qgcydphkaujomxyzwcht-auth-token');
    const tok = raw ? (JSON.parse(raw).access_token as string) ?? null : null;
    // Don't send dead tokens: an expired JWT only buys a confusing proxy
    // 401. Null reads as "not logged in" everywhere downstream.
    if (tok) {
      const parts = tok.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')) as string);
        if (payload.exp && payload.exp * 1000 < Date.now()) {
          setSupaToken(null);
          return;
        }
      }
    }
    setSupaToken(tok);
  } catch {
    setSupaToken(null);
  }
}
pushSupaToken();
setInterval(pushSupaToken, 60000);

// Seed Preview's fallback doc so first-open Preview renders with zero clicks.
void seedPreviewDoc();

// Storage compat hook: bump GLOX_STORE_V when stored UI state may be
// incompatible with a new build. Advisory toast only — never auto-wipe
// (unsaved work is memory-only, sessions live in storage).
try {
  const seenStoreV = localStorage.getItem('glox-store-v');
  localStorage.setItem('glox-store-v', '1');
  if (seenStoreV != null && seenStoreV !== '1') {
    vscode.window.showInformationMessage(
      'Cudic Studio updated — reload once more if any tab misbehaves.'
    );
  }
} catch {
  // private mode etc. — non-fatal
}

// ---- Cudic actions in the title bar -----------------------------------------
// Save, Preview and Exit were only reachable from the palette or the File menu,
// and the review said it plainly: the first place anyone looks for them is the
// top bar. They now sit there in the site's colours, next to the cube.
// A failed command has to say so: a top-bar button that quietly does
// nothing is indistinguishable from a broken feature.
function runCommand(id: string): void {
  void vscode.commands.executeCommand(id).then(undefined, (e: unknown) => {
    void vscode.window.showErrorMessage('Cudic: ' + id + ' failed — ' + String(e));
  });
}

// Ctrl/Cmd+S has to stay ours even when Monaco owns focus. The keybinding above
// routes it too, but a workbench with no extension description can still fall
// through to the built-in save and show "Null extension description". Capture
// it before the editor sees it and call the Cudic command directly.
window.addEventListener('keydown', (ev) => {
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey) return;
  if (String(ev.key).toLowerCase() !== 's') return;
  ev.preventDefault();
  ev.stopPropagation();
  runCommand('glox.saveProject');
}, true);

function topAction(
  label: string,
  title: string,
  onClick: () => void,
  primary = false,
  iconName?: IconName
): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  if (iconName != null) {
    const glyph = document.createElement('span');
    glyph.setAttribute('aria-hidden', 'true');
    glyph.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;flex:0 0 auto;';
    glyph.innerHTML = icon(iconName, 13, 1.8);
    b.append(glyph);
  }
  const text = document.createElement('span');
  text.textContent = label;
  b.append(text);
  b.title = title;
  b.setAttribute('aria-label', title);
  // design.md v3: the one primary action in the title bar is orange, the rest
  // are ghost buttons on the same hairline.
  const paint = (hover: boolean): void => {
    b.style.background = primary
      ? hover
        ? '#e67a00'
        : '#ff8c1a'
      : hover
        ? '#343434'
        : 'transparent';
    b.style.borderColor = primary ? (hover ? '#e67a00' : '#ff8c1a') : hover ? '#4a4a4a' : '#343434';
    b.style.color = primary ? '#1b1712' : hover ? '#ffffff' : '#a6a6a6';
  };
  b.style.cssText =
    'font:500 12px/1 "Geist",system-ui,sans-serif;letter-spacing:-.01em;' +
    'padding:0 11px;height:26px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;border-radius:6px;' +
    'border:1px solid #343434;background:transparent;color:#a6a6a6;' +
    'transition:background-color 160ms ease-out,color 160ms ease-out,border-color 160ms ease-out;';
  paint(primary);
  b.onmouseenter = () => paint(true);
  b.onmouseleave = () => paint(false);
  b.onclick = onClick;
  return b;
}

// The workbench's own layout cluster lands in the same title bar as Cudic's
// Save, and it reads as a second, broken save button: the primary-sidebar icon
// is a blue square, the panel/secondary toggles are unlabelled squares, and
// Customize Layout offers a layout this build does not use. Cudic's own
// Projects / Preview / Save / Exit are the only actions that belong there. The
// commands stay reachable from the View menu and their shortcuts (Ctrl+B,
// Ctrl+J), and a renamed upstream label simply stops matching rather than
// hiding something else.
const VSCODE_LAYOUT_ACTION =
  /^(Customize Layout|Toggle Primary Side Bar|Toggle Panel|Toggle Secondary Side Bar)\b/;

function hideWorkbenchLayoutControls(titleBar: HTMLElement): void {
  for (const item of Array.from(titleBar.querySelectorAll('.action-item'))) {
    const label = item.querySelector('.action-label');
    const name = label?.getAttribute('aria-label') ?? '';
    if (VSCODE_LAYOUT_ACTION.test(name)) (item as HTMLElement).style.display = 'none';
  }
  // The window app icon is an empty 35px square in a browser build — it sat
  // beside the Cudic wordmark as a second blue logo/save-looking button.
  const appIcon = titleBar.querySelector('.window-appicon') as HTMLElement | null;
  if (appIcon != null) appIcon.style.display = 'none';
}

async function mountTitleBarActions(): Promise<void> {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const titleBar = shadowRoot.querySelector(
      '[class*="titlebar"], [class*="title-bar"], .part.titlebar'
    ) as HTMLElement | null;
    if (titleBar != null) {
      // Top corner of the IDE: Cudic's logo and the name CIDE (Cudic + IDE).
      // Non-interactive on purpose — it marks the app, it is not a button, and
      // pointer-events:none keeps it out of the title bar's drag region.
      const brand = document.createElement('div');
      brand.id = 'cudic-brand';
      brand.title = 'Cudic IDE';
      brand.setAttribute('aria-label', 'Cudic IDE');
      brand.style.cssText =
        'display:flex;align-items:center;gap:8px;height:100%;padding:0 12px 0 6px;' +
        'flex:0 0 auto;pointer-events:none;user-select:none;';
      const img = document.createElement('img');
      img.src = '/cudic_sfsvg.svg';
      img.alt = 'Cudic';
      img.style.cssText =
        'width:18px;height:18px;display:block;flex:0 0 auto;border-radius:3px;object-fit:contain;';
      const word = document.createElement('span');
      word.textContent = 'CIDE';
      word.style.cssText =
        'font:600 12px/1 "Geist Mono",ui-monospace,monospace;letter-spacing:.14em;color:#ffffff;';
      brand.append(img, word);
      const left =
        titleBar.querySelector('[class*="navigation"]') ??
        titleBar.querySelector('[class*="left"]') ??
        titleBar;
      left.prepend(brand);

      const bar = document.createElement('div');
      bar.id = 'cudic-top-actions';
      // pointer-events and stacking order are load-bearing: the workbench marks
      // the title bar as a drag region, and a row appended into that region
      // renders perfectly while swallowing every click — which is exactly how
      // Preview / Save / Exit looked broken.
      bar.style.cssText =
        'display:flex;align-items:center;gap:6px;margin-left:auto;padding:0 10px;flex:0 0 auto;' +
        'pointer-events:auto;position:relative;z-index:2500;-webkit-app-region:no-drag;';
      const actions: HTMLElement[] = [
        topAction('Projects', 'Switch project', () => openProjectPicker(), false, 'folder-open'),
        topAction('Preview', 'Run this project in the preview tab', () => runCommand('glox.openPreview'), false, 'play')
      ];
      if (READ_ONLY) {
        // Say it in the chrome, not only when someone tries to save: a view that
        // looks editable and silently discards work is worse than a locked one.
        const note = document.createElement('a');
        note.href = boot.id != null ? '/view?id=' + encodeURIComponent(boot.id) : '/games';
        note.textContent = 'Read-only — fork to edit';
        note.title = 'You can read and run this project; nothing you change is saved. Fork it to make your own copy.';
        note.style.cssText =
          'display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;' +
          'background:#3d2a00;color:#ffd479;border:1px solid #7a5600;' +
          'font:600 11px/1.4 "Geist Mono",ui-monospace,monospace;text-decoration:none;white-space:nowrap;';
        actions.push(note);
      } else {
        actions.push(
          topAction('Save', 'Save this project to Cudic (Ctrl+S)', () => runCommand('glox.saveProject'), true, 'save')
        );
      }
      actions.push(
        topAction('Exit', 'Leave Studio and go back to your account', () => {
          // The account page is served at /profile. There is no /account route,
          // so Exit landed on Cudic's 404 page and read as a broken button.
          window.location.assign('/profile');
        }, false, 'log-out')
      );
      bar.append(...actions);
      // `.titlebar-right` is the workbench's own interactive cluster, so buttons
      // put there behave like VS Code's. Appending to the bare bar is a fallback
      // and needs pointer events re-enabled by hand.
      const right =
        (titleBar.querySelector('.titlebar-right') as HTMLElement | null) ??
        (titleBar.querySelector('[class*="titlebar-right"], [class*="title-actions"]') as HTMLElement | null) ??
        (titleBar.querySelector('.titlebar-container') as HTMLElement | null) ??
        titleBar;
      if (right === titleBar) {
        right.style.pointerEvents = 'auto';
        bar.style.marginLeft = '0';
        bar.style.position = 'absolute';
        bar.style.top = '0';
        bar.style.bottom = '0';
        bar.style.right = '8px';
      }
      right.append(bar);
      // Hide the built-in cluster now and whenever the bar re-renders (toggling
      // a part rebuilds these items). The observer only watches childList, so
      // setting display:none cannot feed itself.
      hideWorkbenchLayoutControls(titleBar);
      new MutationObserver(() => hideWorkbenchLayoutControls(titleBar)).observe(titleBar, {
        childList: true,
        subtree: true
      });
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}
void mountTitleBarActions();
