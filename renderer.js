(() => {
  "use strict";
  const KEY = "codex-tide-glass-v1";
  const POSTER_KEY = KEY + "-video-poster";
  if (window.__cglLiquidGlass?.version === "2.0.2") return;
  function videoFramePoster(source) {
    if (!source || source.readyState < 2 || !source.videoWidth) return "";
    try {
      const scale = Math.min(960 / source.videoWidth, 540 / source.videoHeight, 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(source.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(source.videoHeight * scale));
      canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.78);
    } catch {
      return "";
    }
  }
  let cachedPoster = "";
  try {
    const value = localStorage.getItem(POSTER_KEY) || "";
    if (value.length < 1000000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value))
      cachedPoster = value;
  } catch {}
  const previousPanelOpen =
    document.getElementById("cgl-liquid-controls")?.shadowRoot?.getElementById("panel")?.hidden ===
    false;
  const previousVideo = document.querySelector("#cgl-liquid-background video");
  const previousVideoTime = previousVideo?.currentTime || 0;
  const previousPoster = videoFramePoster(previousVideo);
  if (previousPoster) {
    cachedPoster = previousPoster;
    try {
      localStorage.setItem(POSTER_KEY, cachedPoster);
    } catch {}
  }
  window.__cglLiquidGlass?.dispose();
  // Do not apply to an unrecognized application window.
  if (
    !document.querySelector("aside.app-shell-left-panel") ||
    !document.querySelector('main.main-surface, main, [role="main"]')
  )
    return;
  const defaults = {
    toneMode: "auto",
    tone: "#71C4DB",
    enabled: true,
    adaptive: true,
    glow: true,
    motion: true,
    alpha: 82,
    radius: 20,
    frost: 15,
    depth: 34,
    blur: 3,
    opacity: 24,
    shade: 6,
    refraction: 14,
    paused: false,
    material: 3,
  };
  let settings = { ...defaults };
  try {
    settings = { ...settings, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {}
  if (!/^#[0-9a-f]{6}$/i.test(settings.tone)) settings.tone = defaults.tone;
  if (settings.toneMode !== "manual") settings.toneMode = "auto";
  if (settings.material !== 3) {
    settings = { ...settings, blur: 0, opacity: 0, material: 3 };
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {}
  }
  for (const [k, min, max] of [
    ["alpha", 65, 94],
    ["radius", 4, 30],
    ["frost", 0, 32],
    ["depth", 0, 85],
    ["blur", 0, 12],
    ["opacity", 0, 55],
    ["shade", 0, 65],
    ["refraction", 0, 45],
  ]) {
    const number = Number(settings[k]);
    settings[k] = Math.max(min, Math.min(max, Number.isFinite(number) ? number : defaults[k]));
  }
  let blobURL = null,
    disposed = false,
    generation = 0,
    db;
  const style = document.createElement("style");
  style.id = "cgl-liquid-style";
  style.textContent = `html.cgl-liquid main [class*="footer-"].pointer-events-none.bottom-0:has([data-thread-scroll-footer], [class*="ComposerLayoutRoot-"])::before,
html.cgl-liquid main [class*="footer-"].pointer-events-none.bottom-0:has([data-thread-scroll-footer], [class*="ComposerLayoutRoot-"])::after{background:transparent!important}
html.cgl-liquid .shell-debug-panel-margins .pointer-events-none.top-0[class*="--app-shell-content-fade"]{background-image:none!important}
html.cgl-liquid :is(.composer-surface-chrome,[class*="ComposerLayoutRoot-"])[data-cgl-lens]{background:radial-gradient(ellipse 80% 150% at var(--lens-x,10%) var(--lens-y,0%),#cbf2ff12,transparent 90%),linear-gradient(115deg,rgba(var(--tide-seed,128,207,239),.10),#a7afff06 55%,#aea8ff13),rgba(var(--tide-panel,23,37,59),calc(.42 + var(--cgl-opacity, .24)*.35))!important;backdrop-filter:blur(24px) saturate(135%)!important}
@media(prefers-reduced-transparency:reduce){html.cgl-liquid :is(.composer-surface-chrome,[class*="ComposerLayoutRoot-"])[data-cgl-lens]{background:#1c2a42!important;backdrop-filter:none!important}}
/* Tide: embedded Dot conversations */
html.cgl-liquid main:has(.messaging-root.messaging-embedded) [class*="header-"].pointer-events-none[class*="--app-shell-content-fade"]{background-image:none!important}
html.cgl-liquid .messaging-root.messaging-embedded .conversation-footer .composer-wrap{border-bottom-color:transparent!important}

html.cgl-liquid .messaging-root.messaging-embedded,
html.cgl-liquid .messaging-root.messaging-embedded .thread-pane {
 background:transparent!important;
 --color-background-dot-message:rgba(160,201,238,.12);
}
html.cgl-liquid .messaging-root.messaging-embedded .conversation-viewport>.messages-scroll {
 mask-image:linear-gradient(to bottom, transparent var(--messaging-header-inset,0px), #000 calc(var(--messaging-header-inset,0px) + 14px), #000 calc(100% - var(--messaging-footer-height,0px) - 14px),transparent calc(100% - var(--messaging-footer-height,0px)))!important;
}
html.cgl-liquid .messaging-root.messaging-embedded .message-row .message-bubble {
 background:linear-gradient(118deg,#95d9f515,#c5d3ff09),rgba(var(--tide-panel,29,46,70),.76)!important;
 color:#e6eef9!important;box-shadow:inset 0 0 0 1px #cbecff13;
}
html.cgl-liquid .messaging-root.messaging-embedded .message-row.self .message-bubble {
 background:linear-gradient(118deg,rgba(var(--tide-seed,76,172,202),.16),#798ae045),rgba(var(--tide-bubble,25,55,87),.81)!important;
 color:#eefaff!important;box-shadow:inset 0 0 0 1px #a8e8ff26;
}
html.cgl-liquid .messaging-root.messaging-embedded .timestamp-divider{color:#abbed6}
html.cgl-liquid .messaging-root.messaging-embedded .conversation-footer .rounded-full.bg-surface{background:#203653ee!important}
@media(prefers-reduced-transparency:reduce){html.cgl-liquid .messaging-root.messaging-embedded .thread-pane{background:#142037!important}}

html.cgl-liquid [data-composer-rail-item]:has(.vertical-scroll-fade-mask.min-h-token-button-composer){
 background:linear-gradient(115deg,#80cfef10,#a7afff05 55%,#aea8ff14),rgba(var(--tide-panel,23,37,59),.78)!important;
 backdrop-filter:blur(24px) saturate(135%)!important;
 border-color:#b9ddff29!important;box-shadow:inset 0 1px 0 #d8efff15!important;
 --color-text-secondary:#c2d5ec;--color-text-tertiary:#9fbad5;color:#e3edfb!important
}
html.cgl-liquid [data-composer-rail-item]:has(.vertical-scroll-fade-mask.min-h-token-button-composer)::after{border-bottom-color:#aed6ff16!important}
html.cgl-liquid [data-composer-rail-item]:has(.vertical-scroll-fade-mask.min-h-token-button-composer) .text-size-chat{color:#dceafa!important}
html.cgl-liquid [data-composer-rail-item]:has(.vertical-scroll-fade-mask.min-h-token-button-composer) button:not(:disabled):hover{background-color:#96d4ff1c!important;color:#e3f6ff!important}
html.cgl-liquid [data-composer-rail-item]:has(.vertical-scroll-fade-mask.min-h-token-button-composer) .composer-attachment-surface{border-color:#bdeaff40!important}
@media(prefers-reduced-transparency:reduce){html.cgl-liquid [data-composer-rail-item]:has(.vertical-scroll-fade-mask.min-h-token-button-composer){background:#20324b!important;backdrop-filter:none!important}}
/* Shared materials. Keep document viewers, destructive buttons and diffs native. */
html.cgl-liquid {
 --tide-float:linear-gradient(136deg,#bceaff0b,transparent 62%,#a3a4ff0c),rgba(var(--tide-panel,16,29,50),.91);
 --tide-line:#c5e5ff26;
 --tide-hover:rgba(var(--tide-bright,158,220,255),.14);
 --tide-glow:inset 0 1px 0 #ddf5ff17,0 12px 38px #02091645;
 --tide-frost:blur(24px) saturate(132%);
}
html.cgl-liquid :is([role=dialog],[role=alertdialog],[role=menu],[role=listbox],[role=tooltip],[data-sonner-toast],[data-radix-popper-content-wrapper]>[data-side],.composer-attachment-surface:not(img):not(video)) {
 background:var(--tide-float)!important;backdrop-filter:var(--tide-frost);
 color:#e6f2ff!important;box-shadow:var(--tide-glow)!important;
 border-color:var(--tide-line)!important;--color-surface:#182940;--color-text-secondary:#b8cde4;--color-text-tertiary:#a2bad3;
}
html.cgl-liquid :is([role=menu],[role=listbox],[role=dialog]) :is([role=option],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]):is([data-highlighted],:hover,[aria-selected=true]),
html.cgl-liquid .app-shell-left-panel .sidebar-item:is(:hover,[aria-current=page],[data-active=true]){
 background-color:var(--tide-hover)!important;
}
html.cgl-liquid :is([role=dialog],[role=alertdialog]) :is(input:not([type]),input[type=search],input[type=text],textarea){
 background-color:var(--tide-field);border-color:var(--tide-line);caret-color:rgb(var(--tide-bright,167,230,255));
}
html.cgl-liquid :is([role=dialog],[role=menu],[role=listbox],.app-shell-left-panel,.messages-scroll,.thread-scroll-container){scrollbar-color:#a9c8e350 transparent}
html.cgl-liquid .app-shell-left-panel [class*="face-"].rounded-full,
html.cgl-liquid .thread-scroll-container .rounded-full.bg-surface.shadow-md,
html.cgl-liquid main [class*="scroll-to-bottom"] .rounded-full.bg-surface,
html.cgl-liquid main:has(.messaging-embedded) [class*="orbit-profile"].bg-surface,
html.cgl-liquid .messaging-embedded .rounded-full.bg-surface-secondary,
html.cgl-liquid .messaging-embedded .typing-indicator:not(:empty){
 background:var(--tide-float)!important;backdrop-filter:var(--tide-frost);border-color:var(--tide-line)!important;color:#d6eaff;
}
html.cgl-liquid .messaging-embedded .reply-chain-panel,
html.cgl-liquid [data-composer-rail-item].bg-surface-elevated-secondary,
html.cgl-liquid .composer-attachment-surface:not(img):not(video),
html.cgl-liquid [data-thread-scroll-footer] :is(.bg-surface-secondary,.bg-surface-elevated-secondary):not(button){
 background:var(--tide-float)!important;border-color:var(--tide-line)!important;backdrop-filter:var(--tide-frost);
}
html.cgl-liquid :is(.thread-scroll-container,[data-local-conversation-final-assistant],.messaging-embedded) :is([class^="CodeBlock-"],[class*=" CodeBlock-"]){
 background:rgba(var(--tide-ink,11,23,43),.9)!important;border-color:var(--tide-line)!important;--color-surface:#15253c;--color-surface-secondary:#1b2d46;
}
html.cgl-liquid :is([class^="CodeBlock-"],[class*=" CodeBlock-"]) :is(pre,.bg-surface-secondary){background:transparent!important}
html.cgl-liquid :is(.thread-scroll-container,.messaging-embedded) :not(pre)>code:not([class*="language-"]){background-color:#a4cbff17;border-color:var(--tide-line)}
html.cgl-liquid .thread-scroll-container table :is(th,td){border-color:var(--tide-line)}
html.cgl-liquid .thread-scroll-container table th{background-color:#8bc8fe14}
html.cgl-liquid .thread-scroll-container :is(.bg-composer-primary,.bg-primary-solid):is(button,[role=button]):not(:disabled),
html.cgl-liquid .messaging-embedded button.bg-composer-primary:not(:disabled){
 background:linear-gradient(126deg,rgb(var(--tide-button,52,122,152)),rgb(var(--tide-alt,66,95,158)))!important;color:#fff;box-shadow:inset 0 1px 0 #c0ecff47;
}
@media(prefers-reduced-transparency:reduce){
 html.cgl-liquid{--tide-float:#172840;--tide-frost:none}
 html.cgl-liquid .shell-debug-panel-margins [class*="ComposerLayoutRoot-"][data-cgl-lens]{background:#1c2a42!important}
}

html.cgl-liquid {color-scheme:dark;--color-text-primary:#e5edf8;--color-background-primary:transparent;--color-background-secondary:#a8ceff0c}
html.cgl-liquid,.cgl-liquid body{background:#10192b!important}
.cgl-liquid body>#root{position:relative;isolation:isolate;background:transparent!important}
.cgl-liquid .shell-debug-panel-margins{background:none!important}
.cgl-liquid .shell-debug-panel-margins div[class*="backing-"].pointer-events-none.absolute.inset-y-0.end-0::before{
 background:linear-gradient(110deg,#a5ceff06,transparent 35%,#c9afff04),rgba(var(--tide-ink,9,16,31),var(--tide-depth,.34))!important;
 box-shadow:inset 1px 1px 0 #cddfff0d!important}
.cgl-liquid :is(main.main-surface,main.bg-surface,main[class*="MainContentSurface-"],[role=main],.thread-scroll-container,[data-thread-scroll-container],aside.app-shell-left-panel .sidebar-navigation,[data-thread-scroll-footer=true],[data-thread-scroll-footer=true]>.pointer-events-none.bg-surface){background:transparent!important}
.cgl-liquid [class*="MainContentTopFade-"],.cgl-liquid main .from-surface.pointer-events-none{background-image:none!important}
.cgl-liquid [data-composer-utility-bar-variant=home] :is([class*="ComposerLayoutBody-"],[data-composer-utility-rail]){background:transparent!important;box-shadow:none!important;backdrop-filter:none!important}
.cgl-liquid :is(aside.app-shell-left-panel,main.main-surface,main:has([data-thread-scroll-footer])){--color-text:#e4ebf7;--color-text-secondary:#b4c3d8;--color-text-tertiary:#95a9c3;color:#e4ebf7;--color-text-link:rgb(var(--tide-bright,159,218,250))}
.cgl-liquid [data-cgl-lens]{
 position:relative;isolation:isolate;
 background:radial-gradient(ellipse 75% 150% at var(--lens-x,14%) var(--lens-y,0%),rgba(var(--tide-seed,188,233,255),.085),transparent 92%),linear-gradient(123deg,#d3f3ff0c,transparent 60%,#b7afff0a),rgba(var(--tide-ink,10,21,40),var(--cgl-opacity))!important;
 border:0!important;box-shadow:inset 0 1px 0 #e1f8ff26,inset 0 -1px 0 #a6baf50b,0 10px 32px #03081a25!important}
.cgl-liquid [data-cgl-lens]::before{content:'';position:absolute;inset:0;pointer-events:none;border-radius:inherit;padding:1px;
 background:conic-gradient(from var(--lens-angle,142deg),#9babf620,#e7edff0a 22%,#bcf4ff50 41%,#b3daff0a 56%,#dde1ff08 79%,#bab1ff4d 94%,#9babf620);
 mask:linear-gradient(white 0 0) content-box,linear-gradient(white 0 0);mask-composite:exclude}
.cgl-liquid aside.app-shell-left-panel[data-cgl-lens]{border-radius:20px;margin:8px 0 8px 0;height:calc(100% - 16px);box-shadow:inset 0 1px 0 #ebfaff12,0 6px 25px #03091c1a!important}
.cgl-liquid aside.app-shell-left-panel::before{inset:0 5px;opacity:.45}
.cgl-liquid aside :is([aria-current=page],[aria-selected=true]){background:rgba(var(--tide-seed,176,218,255),.18)!important;border-radius:11px}
.cgl-liquid :is(.composer-surface-chrome,[class*="ComposerLayoutRoot-"])[data-cgl-lens]{border-radius:25px;box-shadow:inset 0 1px 0 #eafaff33,0 12px 40px #03091d47!important}
.cgl-liquid :is(.composer-surface-chrome,[class*="ComposerLayoutRoot-"]):focus-within{box-shadow:inset 0 1px 0 #c3efff44,0 0 0 1px #a3deff26,0 10px 45px #0b243b66!important}
.cgl-liquid :is(.bg-user-message,article[data-message-author-role=user]){background:linear-gradient(120deg,rgba(var(--tide-seed,116,207,237),.20),#a3afff23),rgba(var(--tide-bubble,20,40,64),.72)!important;color:#e6f6ff!important;box-shadow:inset 0 0 0 1px #afdeff16;border-radius:21px!important}
.cgl-liquid :is(.cgl-assistant-turn,[data-local-conversation-final-assistant]){color:#e1e9f5; text-shadow:none}
.cgl-liquid :is(.cgl-assistant-turn,[data-local-conversation-final-assistant]) a{color:rgb(var(--tide-bright,156,220,246))}
.cgl-liquid pre{background:rgba(var(--tide-ink,9,19,38),.72)!important;border-radius:13px}
.cgl-liquid :is([role=dialog],[role=menu],[role=listbox]){background:#17243af7!important;color:#eaf1ff!important;border-color:#c0d4ff20!important;box-shadow:0 15px 65px #020a1e50}
.cgl-liquid ::selection{background:rgba(var(--tide-seed,109,169,209),.42);color:white}
@media(prefers-reduced-transparency:reduce){.cgl-liquid [data-cgl-lens],.cgl-liquid .shell-debug-panel-margins{background:#142037!important;backdrop-filter:none!important}}
`;
  style.textContent += `
/* Paint one layer per panel. Keep image pixels and hit targets unobscured. */
html.cgl-liquid [class*="--app-shell-panel-background"]:has(.px-panel.bg-surface),
html.cgl-liquid [role=toolbar][class*="annotationTheme-"],
html.cgl-liquid .composer-attachment-surface > button.rounded-full.bg-surface-elevated-secondary {
 background:var(--tide-float)!important;backdrop-filter:var(--tide-frost)!important;
 border-color:var(--tide-line)!important;color:#deedff!important;
}
html.cgl-liquid [class*="--app-shell-panel-background"] .px-panel.bg-surface {
 background:transparent!important;scrollbar-color:#9bc6e54d transparent;
}
html.cgl-liquid .composer-attachment-surface .composer-attachment-surface.absolute.inset-0,
html.cgl-liquid .command-menu-dialog [role=listbox] {
 background:transparent!important;box-shadow:none!important;backdrop-filter:none!important;
}
html.cgl-liquid .composer-attachment-surface .composer-attachment-surface.pointer-events-none.ring-inset {
 box-shadow:inset 0 0 0 1px #c5e5ff36!important;
}
html.cgl-liquid .composer-attachment-surface > button.rounded-full.bg-surface-elevated-secondary:hover {
 background:#355976!important;
}
html.cgl-liquid .command-menu-dialog[role=dialog] {
 border-radius:22px;--color-background-primary:transparent;--color-surface:transparent;
}
html.cgl-liquid .command-menu-dialog :is([cmdk-root],[data-cmdk-root]) {
 background:transparent!important;border-color:var(--tide-line)!important;box-shadow:none!important;backdrop-filter:none!important;
}
html.cgl-liquid .command-menu-dialog [role=option][aria-selected=true]{background-color:var(--tide-hover)!important}
html.cgl-liquid .command-menu-dialog [role=option]:focus-visible{outline:2px solid rgb(var(--tide-bright,150,207,243));outline-offset:-2px}
html.cgl-liquid :is(.bg-surface,.bg-surface-secondary).select-none:has([data-settings-panel],[data-settings-nav-scroll-container]){
 background:linear-gradient(130deg,#152b43cb,#192640bd)!important;
}
html.cgl-liquid :is([data-settings-panel],[data-settings-nav-scroll-container]){scrollbar-color:#9bc6e54d transparent}
@media(prefers-reduced-transparency:reduce){
 html.cgl-liquid :is(.bg-surface,.bg-surface-secondary).select-none:has([data-settings-panel],[data-settings-nav-scroll-container]){background:#142339!important}
}
html.cgl-liquid main [class~="group/summary-panel"].bg-surface-elevated-secondary {
 background:var(--tide-float)!important;backdrop-filter:var(--tide-frost);
 border-color:var(--tide-line)!important;box-shadow:var(--tide-glow)!important;
 --color-text-secondary:#c2d4e6;--color-surface:#1b2c43;
}
html.cgl-liquid main [class*="controlSurface-"][class*="--color-background-viewer-control"] {
 --color-background-viewer-control:rgba(var(--tide-panel,24,43,67),.85)!important;
}
`;
  style.textContent += `
/* Shared tint for the search dialog, composer action picker and new-tab launcher. */
html.cgl-liquid {
 --tide-field:rgba(var(--tide-bright,190,205,225),.105);
 --tide-pressed:rgba(var(--tide-bright,190,205,225),.21);
 --tide-surface-line:rgba(var(--tide-bright,190,205,225),.22);
 --tide-sheet:linear-gradient(135deg,rgba(var(--tide-bright,190,205,225),.065),transparent 62%),rgba(var(--tide-panel,16,29,50),.78);
}
html.cgl-liquid :is(.command-menu-dialog[role=dialog],
 .bg-surface-elevated-secondary:is([class*="--radius-suggestion-menu"],:has(>[data-mention-list-scroll-area])),
 [class*="--app-shell-panel-background"]:has(.px-panel.bg-surface)) {
 background:var(--tide-sheet)!important;
 backdrop-filter:var(--tide-frost)!important;
 border-color:var(--tide-surface-line)!important;
 --color-text: #f2f4f7;
 --color-text-secondary:rgb(var(--tide-bright,190,205,225));
 --color-text-tertiary:rgba(245,248,255,.68);
 --color-secondary-ghost-hover:var(--tide-hover);
 --color-border:var(--tide-surface-line);
 --color-surface-elevated-secondary:rgb(var(--tide-panel,16,29,50));
 --suggestion-menu-header-background:rgba(var(--tide-panel,16,29,50),.92);
 color:#f2f4f7;
}
html.cgl-liquid .command-menu-dialog .unified-search-surface input[role=combobox],
html.cgl-liquid .command-menu-dialog input[cmdk-input],
html.cgl-liquid .command-menu-dialog input[data-cmdk-input] {
 background:transparent!important;caret-color:rgb(var(--tide-bright,190,205,225));
 color:#f2f4f7!important;box-shadow:none!important;
}
html.cgl-liquid .command-menu-dialog .unified-search-surface input::placeholder,
html.cgl-liquid .px-panel input[role=combobox]::placeholder {color:rgb(var(--tide-bright,190,205,225))!important}
html.cgl-liquid .bg-surface-elevated-secondary [data-mention-list-scroll-area]{
 background:transparent!important;scrollbar-color:var(--tide-surface-line) transparent
}
html.cgl-liquid [data-mention-list-scroll-area] .sticky[class*="--suggestion-menu-header-background"]{
 background:var(--suggestion-menu-header-background)!important;color:rgb(var(--tide-bright,190,205,225));backdrop-filter:var(--tide-frost)
}
html.cgl-liquid [data-mention-list-scroll-area] button:is(:hover,:focus-visible,[data-highlighted],[aria-selected=true]):not(:disabled),
html.cgl-liquid .command-menu-dialog :is([role=tab],[role=option])[aria-selected=true]{background-color:var(--tide-pressed)!important}
html.cgl-liquid .px-panel [class*="controlSurface-"]:has(input[role=combobox]){
 --color-background-viewer-control:var(--tide-field)!important;
 background:var(--tide-field)!important;border-color:var(--tide-surface-line)!important;backdrop-filter:none!important;
 box-shadow:inset 0 0 0 1px var(--tide-surface-line)!important
}
html.cgl-liquid .px-panel [class*="controlSurface-"]:focus-within{outline:1px solid rgb(var(--tide-bright));outline-offset:1px}
html.cgl-liquid .px-panel .bg-secondary-soft.rounded-2xl,
html.cgl-liquid aside.app-shell-left-panel .sidebar-item[aria-current=page],
html.cgl-liquid [class~="group/tab"]:has(>[role=tab][aria-selected=true]){
 background:var(--tide-field)!important;box-shadow:inset 0 0 0 1px var(--tide-surface-line)
}
html.cgl-liquid .px-panel .bg-secondary-soft.rounded-2xl:hover,
html.cgl-liquid [class~="group/tab"]:hover{background:var(--tide-pressed)!important}
@media(prefers-reduced-transparency:reduce){
 html.cgl-liquid{--tide-sheet:rgb(var(--tide-panel,16,29,50))}
}
`;
  style.textContent += `
/* Keep the action row outside the assistant bubble. */
@media screen {
 html.cgl-liquid .thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"]:not(:empty) {
  box-sizing:border-box;
  width:fit-content;
  max-width:100%;
  min-width:0;
  padding:12px clamp(12px,2vw,18px);
  border-radius:6px 20px 20px 20px;
  background:rgba(var(--tide-ink,12,19,31),.82);
  box-shadow:inset 0 0 0 1px rgba(var(--tide-bright,190,205,225),.16),0 4px 14px #00000012;
  backdrop-filter:blur(15px);
  color:#f3f5f9;
  --color-text:#f3f5f9;
  --color-text-link:color-mix(in srgb,rgb(var(--tide-bright,170,220,255)) 70%,white);
  overflow-wrap:anywhere;
 }
 html.cgl-liquid .thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"] a {
  color:var(--color-text-link);
  text-decoration:underline;
  text-underline-offset:3px;
 }
}
@media screen and (prefers-reduced-transparency:reduce) {
 html.cgl-liquid .thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"]:not(:empty) {
  background:rgb(var(--tide-ink,12,19,31));backdrop-filter:none
 }
}
@media screen {
 html.cgl-liquid .thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"]:has([class*="MediaWideBlock-"]) {
  width:100%;
 }
 html.cgl-liquid .thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"] [class*="MediaWideBlock-"] {
  max-width:100%;min-width:0;
 }
}
`;
  style.textContent += `
/* One layer per project field, including the folder icon and input. */
html.cgl-liquid [role=dialog] form:has(.divide-y.bg-primary-soft) :is(.border:has(>input.bg-transparent),.divide-y.bg-primary-soft) {
 background:var(--tide-field)!important;
}
html.cgl-liquid [role=dialog] form:has(.divide-y.bg-primary-soft) .border > input.bg-transparent {
 background:transparent!important;box-shadow:none!important;
}
html.cgl-liquid [role=dialog] form:has(.divide-y.bg-primary-soft) .border:has(>input.bg-transparent:focus):not([aria-invalid=true]):not(:has([aria-invalid=true])) {
 outline:1px solid rgb(var(--tide-bright));outline-offset:1px;
}
html.cgl-liquid [role=dialog] form:has(.divide-y.bg-primary-soft) button[type=submit]:enabled {
 background:rgb(var(--tide-bright))!important;color:rgb(var(--tide-ink))!important;
}
html.cgl-liquid [role=dialog] form:has(.divide-y.bg-primary-soft) button[type=submit]:enabled:hover {filter:brightness(1.1)}
@media screen and (prefers-reduced-transparency:no-preference) {
 html.cgl-liquid .thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"]:not(:empty){
  background-color:rgba(var(--tide-ink,12,19,31),var(--t2-local,var(--t2-alpha,.82)));
  backdrop-filter:blur(var(--t2-frost,15px));
 }
}
@media screen {
 html.cgl-liquid .thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"]:not(:empty){
  border-radius:min(7px,var(--t2-radius)) var(--t2-radius) var(--t2-radius) var(--t2-radius);
 }
 html.cgl-liquid :is(.bg-user-message,article[data-message-author-role=user]){border-radius:var(--t2-radius)!important}
}
@media (prefers-reduced-motion:no-preference) {
 html.cgl-liquid[data-tide-glow] [data-cgl-lens]:hover::before {
  background:radial-gradient(160px at var(--lens-x,50%) var(--lens-y,50%),#ffffffda,transparent),conic-gradient(from var(--lens-angle,130deg),#fff1,#fff5,#fff1,#fff4,#fff1);
  opacity:.85;
 }
 html.cgl-liquid[data-tide-motion] :is([data-cgl-lens],.sidebar-item,[role=menuitem],[role=option],.bg-user-message,[data-markdown-text-style="assistant-message"],[role=dialog],[role=menu],.bg-surface-elevated-secondary:has(>[data-mention-list-scroll-area])){
  transition:background-color .28s ease,box-shadow .22s ease,border-color .22s ease,border-radius .24s ease,opacity .18s ease,translate .22s cubic-bezier(.2,.7,.2,1);
 }
 @starting-style {
  html.cgl-liquid[data-tide-motion] :is([role=dialog],[role=menu],.bg-surface-elevated-secondary:has(>[data-mention-list-scroll-area]),[data-markdown-text-style="assistant-message"],.bg-user-message){
   opacity:0;translate:0 5px;
  }
  html.cgl-liquid[data-tide-motion] aside.app-shell-left-panel[data-cgl-lens]{opacity:0;translate:-6px 0}
 }
}
`;
  style.textContent += `
/* Inline page headers, launcher grids and workspace lists. */
html.cgl-liquid [data-app-shell-inline-page-header] {
 --color-surface:rgba(var(--tide-panel),.62);
 --color-text-secondary:rgb(var(--tide-bright));
 --color-text-tertiary:rgba(245,248,255,.74);
 --color-secondary-soft:var(--tide-field);
 --color-secondary-ghost-hover:var(--tide-hover);
 --color-border:var(--tide-surface-line);
 background-color:rgba(var(--tide-ink),.46)!important;
}
html.cgl-liquid [data-app-shell-inline-page-header] [data-sticky][data-expand-search]::before {
 background:var(--tide-sheet)!important;
 backdrop-filter:var(--tide-frost)!important;
 box-shadow:inset 0 -1px var(--tide-surface-line);
}
html.cgl-liquid [data-app-shell-inline-page-header] [data-expand-search] .border:has(> input.bg-transparent) {
 background:var(--tide-field)!important;border-color:var(--tide-surface-line)!important;
}
html.cgl-liquid [data-app-shell-inline-page-header] [data-expand-search] .border:focus-within {outline:1px solid rgb(var(--tide-bright))}
html.cgl-liquid [data-app-shell-inline-page-header] [data-expand-search] :is([aria-selected=true],[aria-pressed=true],.bg-secondary-soft){background:var(--tide-pressed)!important}
html.cgl-liquid [data-app-shell-inline-page-header] [data-expand-search] :is(button.bg-primary,button.bg-primary-solid,button.bg-token-button-primary,button[class*="bg-primary-default"]){
 background:rgb(var(--tide-bright))!important;color:rgb(var(--tide-ink))!important
}
html.cgl-liquid [data-app-shell-inline-page-header] :is(.grid[class*="/page-grid:grid-cols-"] > *,ul.auto-rows-fr .border-dashed) {
 background:rgba(var(--tide-panel),.71)!important;
 border-radius:17px;box-shadow:inset 0 0 0 1px var(--tide-surface-line);
}
html.cgl-liquid [data-app-shell-inline-page-header] :is(.grid[class*="/page-grid:grid-cols-"] > *,ul.auto-rows-fr .border-dashed):is(:hover,:focus-within) {
 background:rgba(var(--tide-bubble),.88)!important;
}
html.cgl-liquid [data-app-shell-inline-page-header] :is(.bg-surface,table,[role=grid],[class*="group-"][class*="--padding-row-cell-x"]) {
 background-color:rgba(var(--tide-panel),.60)!important;
}
html.cgl-liquid [data-app-shell-inline-page-header] :is(.animate-pulse,.bg-surface-secondary){background-color:var(--tide-field)!important}
html.cgl-liquid [data-composer-utility-rail][data-composer-rail-item] {
 background:var(--tide-sheet)!important;backdrop-filter:var(--tide-frost)!important;
 box-shadow:inset 0 1px var(--tide-surface-line)!important;
}
html.cgl-liquid [class*="HomeComposer-"][data-composer-layout] [data-composer-body] {
 background:transparent!important;box-shadow:none!important;backdrop-filter:none!important;
}
html.cgl-liquid [class*="HomeComposer-"][data-composer-layout][data-cgl-lens] {
 backdrop-filter:blur(26px) saturate(125%)!important;
 --color-text-tertiary:rgb(var(--tide-bright));
}
@media(prefers-reduced-transparency:reduce){
 html.cgl-liquid [data-app-shell-inline-page-header]{background:rgb(var(--tide-ink))!important}
 html.cgl-liquid [class*="HomeComposer-"][data-composer-layout][data-cgl-lens]{backdrop-filter:none!important;background:rgb(var(--tide-panel))!important}
}
`;
  style.textContent += `
/* Tide window chrome. Preserve the app's drag region and native caption buttons. */
html.cgl-liquid [data-app-shell-frame] > [class*="h-(--app-shell-application-menu-height)"] {
 --color-text-tertiary:#f5f8fc;
 --color-text-secondary:#f5f8fc;
 background:linear-gradient(110deg,rgba(var(--tide-seed),.07),transparent 55%),rgba(var(--tide-ink),.81)!important;
 backdrop-filter:blur(22px) saturate(120%);
 box-shadow:inset 0 -1px rgba(var(--tide-bright),.18);
}
html.cgl-liquid [data-app-shell-frame] > [class*="h-(--app-shell-application-menu-height)"] button {
 color:#f5f8fc!important;
 --button-text-color:#f5f8fc;
}
html.cgl-liquid [data-app-shell-frame] > [class*="h-(--app-shell-application-menu-height)"] button:is(:disabled,[aria-disabled=true],[data-disabled]) {
 opacity:.54!important;
}
html.cgl-liquid [data-app-shell-frame] > [class*="h-(--app-shell-application-menu-height)"] button:not(:disabled,[aria-disabled=true],[data-disabled]):is(:hover,:focus-visible,[data-state=open]) {
 background:var(--tide-pressed)!important;
 box-shadow:inset 0 0 0 1px var(--tide-surface-line);
}
html.cgl-liquid [data-app-shell-workspace-row] aside.app-shell-left-panel[data-cgl-lens] {
 margin-block:0;height:100%;border-radius:0 0 0 var(--radius-xl-base,12px);
 --color-text-secondary:#eaf2fc;--color-text-tertiary:#c5d3e5;
 background:linear-gradient(rgba(var(--tide-ink),.56) 0,rgba(var(--tide-ink),.47) var(--height-toolbar,46px),transparent 135px),radial-gradient(ellipse 75% 150% at var(--lens-x,14%) var(--lens-y,0%),rgba(var(--tide-seed),.085),transparent 92%),rgba(var(--tide-ink),var(--cgl-opacity,.24))!important;
}
html.cgl-liquid [data-app-shell-workspace-row] aside.app-shell-left-panel[data-cgl-lens]::before{inset:0}
html.cgl-liquid .shell-debug-panel-margins div[data-app-shell-surface-backing][class*="backing-"].pointer-events-none.absolute.inset-y-0.end-0::before {
 background:linear-gradient(rgba(var(--tide-ink),.55) 0,rgba(var(--tide-ink),.46) var(--height-toolbar,46px),transparent 135px),linear-gradient(110deg,#a5ceff06,transparent 35%,#c9afff04),rgba(var(--tide-ink),var(--tide-depth,.34))!important;
}
@media(prefers-reduced-transparency:reduce){
 html.cgl-liquid [data-app-shell-frame] > [class*="h-(--app-shell-application-menu-height)"]{background:rgb(var(--tide-ink))!important;backdrop-filter:none}
}
`;
  style.textContent += `
html.cgl-liquid [data-app-shell-frame] :is(main[data-app-shell-main-surface],[data-app-shell-surface-backing]),
html.cgl-liquid [data-app-shell-frame] [data-app-shell-surface-backing]::before,
html.cgl-liquid [data-app-shell-frame] [data-app-shell-surface-backing]::after {
 border-start-start-radius:0!important;
 border-end-start-radius:0!important;
}
`;
  document.head.append(style);
  const background = document.createElement("div");
  background.id = "cgl-liquid-background";
  background.setAttribute("aria-hidden", "true");
  Object.assign(background.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "0",
    background: "var(--cgl-menu-bg,#15191e)",
  });
  const scenery = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1100" width="1800" height="1100" preserveAspectRatio="none">
<defs>
<radialGradient id="water"><stop stop-color="#468e9e"/><stop offset=".52" stop-color="#23516a"/><stop offset="1" stop-color="#142139" stop-opacity="0"/></radialGradient>
<radialGradient id="iris"><stop stop-color="#7169a5"/><stop offset=".55" stop-color="#363e72"/><stop offset="1" stop-color="#15223e" stop-opacity="0"/></radialGradient>
<linearGradient id="edge" x2=".24" y2="1"><stop stop-color="#98faff" stop-opacity="0"/><stop offset=".46" stop-color="#8de6ff" stop-opacity=".48"/><stop offset=".67" stop-color="#b2ceff" stop-opacity=".07"/><stop offset="1" stop-color="#919aff" stop-opacity="0"/></linearGradient>
<linearGradient id="fold" x1="0" y1=".6" x2="1" y2=".3"><stop stop-color="#060f25" stop-opacity=".08"/><stop offset=".72" stop-color="#0a162f" stop-opacity=".46"/><stop offset="1" stop-color="#77c5e1" stop-opacity=".11"/></linearGradient>
<filter id="mist" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="28"/></filter>
<path id="arc" d="M-50 996 C410 721 36 217 680 -110"/>
<path id="swell" d="M880 1200 C1210 845 1730 1140 1860 210"/>
</defs>
<rect width="1800" height="1100" fill="#121d33"/>
<ellipse cx="66" cy="200" rx="750" ry="870" fill="url(#water)"/>
<ellipse cx="1820" cy="930" rx="830" ry="820" fill="url(#iris)"/>
<ellipse cx="1450" cy="-250" rx="880" ry="600" fill="url(#water)" opacity=".52"/>
<ellipse cx="210" cy="1240" rx="820" ry="670" fill="url(#iris)" opacity=".68"/>
<path fill="url(#fold)" d="M-50 996 C410 721 36 217 680 -110H-50Z"/>
<g fill="none" stroke="url(#edge)">
<use href="#arc" stroke-width="70" filter="url(#mist)"/><use href="#arc" stroke-width="1.5"/>
<use href="#arc" transform="translate(-57 -90) rotate(5 260 320)" opacity=".4"/>
<use href="#swell" stroke-width="95" filter="url(#mist)"/><use href="#swell" stroke-width="2"/>
<use href="#swell" transform="translate(36 12)" opacity=".35"/>
</g>
<path d="M880 1200 C1210 845 1730 1140 1860 210V1200Z" fill="url(#fold)" opacity=".72"/>
</svg>
`;
  const demoBackground = `url("data:image/svg+xml,${encodeURIComponent(scenery)}") center / cover no-repeat`;
  background.style.background = demoBackground;
  // Resolve the local video before ever selecting the demo wallpaper. A small
  // synchronous cached frame bridges IndexedDB and video-decoder startup.
  background.dataset.startup = cachedPoster ? "video-poster" : "pending-video";
  if (cachedPoster)
    background.style.background = `var(--cgl-menu-bg,#15191e) url("${cachedPoster}") center / cover no-repeat`;
  const video = document.createElement("video");
  function silenceVideo() {
    if (!video.defaultMuted) video.defaultMuted = true;
    if (!video.muted) video.muted = true;
    if (video.volume !== 0) video.volume = 0;
  }
  const audioEvents = ["loadstart", "play", "playing", "volumechange"];
  silenceVideo();
  for (const event of audioEvents) video.addEventListener(event, silenceVideo);
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  if (cachedPoster) video.poster = cachedPoster;
  Object.assign(video.style, {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: cachedPoster ? "block" : "none",
  });
  const dimmer = document.createElement("div");
  Object.assign(dimmer.style, {
    position: "absolute",
    inset: "0",
    background: "black",
    pointerEvents: "none",
  });
  background.append(video, dimmer);
  document.body.prepend(background);

  const optics = window.CGLGlassOptics ? new window.CGLGlassOptics() : null;
  // Settings live in an isolated shadow tree, outside the application's React tree.
  const host = document.createElement("div");
  host.id = "cgl-liquid-controls";
  Object.assign(host.style, {
    position: "fixed",
    right: "18px",
    bottom: "20px",
    zIndex: "2147483600",
    pointerEvents: "auto",
  });
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>
 :host{font:13px/1.55 "Segoe UI","Microsoft YaHei",sans-serif;color:#f5f8ff;color-scheme:dark;--light:rgb(var(--tide-bright,180,218,239));--line:#f7fbff20;--wash:#f7fbff0c}
 *{box-sizing:border-box}
 [hidden]{display:none!important}
 button,input,select{font:inherit;color:inherit;min-width:0}
 button,select,#toneHex{border:1px solid var(--line);border-radius:11px;background:var(--wash);padding:6px 11px;cursor:pointer}
 option{background:#1c2531}
 button:hover,select:hover{background-color:#ffffff18}
 :focus-visible{outline:2px solid var(--light);outline-offset:2px}
 .top,.row,.actions,.tide-color-row,#swatches,#tabs{display:flex;align-items:center;gap:8px}
 .top,.row{justify-content:space-between}
 .row{margin:12px 0 5px}
 .actions{flex-wrap:wrap;margin:12px 0}
 .hint,#status,#toneInfo,output,small{font-size:12px;color:var(--light);overflow-wrap:anywhere}
 output{font-variant-numeric:tabular-nums}
 #toggle,#panel{position:relative;isolation:isolate;box-shadow:inset 0 1px #ffffff16,0 14px 44px #02071544;background:rgba(var(--tide-ink,13,25,41),.93);border:1px solid var(--line)}
 #toggle{border-radius:40px;display:block;margin-left:auto}
 #panel{margin-bottom:10px;width:min(394px,calc(100vw - 36px));max-height:calc(100dvh - 84px);border-radius:24px;display:flex;flex-direction:column;overflow:hidden;background:linear-gradient(145deg,rgba(var(--tide-seed,125,200,245),.13),transparent 48%),rgba(var(--tide-ink,13,25,41),.96)}
 .bar{padding:16px 18px 12px}
 h2{margin:0;font-size:20px;font-weight:600;letter-spacing:.02em}
 h2 small{font-size:11px;letter-spacing:.12em;margin-left:6px}
 #close{font-size:20px;line-height:1;padding:4px 8px;border-radius:50%}
 #tabs{margin-top:15px;background:#0003;border-radius:13px;padding:4px;gap:2px}
 #tabs button{flex:1;background:transparent;border:0;color:var(--light)}
 #tabs [aria-pressed=true]{background:rgba(var(--tide-bright),.15);box-shadow:inset 0 1px #ffffff21;color:white}
 .page{padding:0 19px 17px;overflow:auto;scrollbar-width:thin;scrollbar-color:#ffffff38 transparent;overscroll-behavior:contain;min-height:0}
 #sample{position:relative;isolation:isolate;display:flex;flex-direction:column;gap:8px;border-radius:17px;padding:16px;overflow:hidden;box-shadow:inset 0 0 0 1px var(--line);background:radial-gradient(ellipse at 12% 96%,var(--light),transparent 45%),radial-gradient(ellipse at 85% 10%,var(--tide-accent),transparent 63%),#111826}
 #sample:before{content:"";position:absolute;inset:-70% -10% 12% -20%;border-radius:50%;border-bottom:2px solid #ffffff70;box-shadow:0 9px 25px #ffffff26;transform:rotate(-18deg);z-index:-1}
 #sample span{width:fit-content;max-width:100%;padding:7px 12px;border-radius:var(--t2-radius);box-shadow:inset 0 0 0 1px var(--line);background:rgba(var(--tide-ink),var(--t2-alpha));backdrop-filter:blur(var(--t2-frost))}
 #sample span:first-child{align-self:flex-end;background:rgba(var(--tide-bubble),.85)}
 #presets{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:8px 0 16px}
 #presets button{padding:4px 4px 6px;font-size:12px;border-radius:13px}
 #presets i{display:block;height:37px;border-radius:9px;margin-bottom:4px;background:linear-gradient(145deg,transparent 40%,#fff6 42%,transparent 48%),radial-gradient(ellipse at 85% 10%,var(--sky),transparent 76%),linear-gradient(45deg,var(--sea),#101728)}
 #presets [aria-pressed=true]{border-color:var(--light);background:#ffffff18}
 input[type=checkbox]{appearance:none;width:33px;height:20px;border-radius:20px;background:#ffffff2b;margin:0;cursor:pointer;padding:3px}
 input[type=checkbox]:before{display:block;content:"";width:14px;height:14px;background:white;border-radius:50%}
 input:checked{background:var(--light)}
 input:checked:before{transform:translateX(13px);background:rgb(var(--tide-ink,16,25,45))}
 input[type=range]{width:100%;height:6px;margin:7px 0 9px;cursor:pointer;accent-color:var(--light)}
 #toneHex{font:14px Consolas,monospace;width:104px;cursor:text}
 #toneColor{height:35px;width:44px;border:0;background:transparent;cursor:pointer;padding:0}
 #toneColor::-webkit-color-swatch{border:1px solid var(--line);border-radius:9px}
 #swatches{padding:7px 2px}
 #swatches button{width:24px;height:24px;border-radius:50%}
 #swatches button[aria-pressed=true]{outline:2px solid white;outline-offset:2px}
 #file{width:100%;margin:7px 0;font-size:12px}
 footer{display:flex;align-items:center;justify-content:space-between;padding:11px 18px;border-top:1px solid var(--line)}
 footer button{font-size:12px}
 @media(prefers-reduced-motion:no-preference){
 :host([data-motion]) :is(button,input[type=checkbox],input:before,#sample span){transition:background-color .2s,transform .2s,border-color .2s,border-radius .2s}
 :host([data-motion]) :is(.page,#panel){animation:rise .22s ease-out}
 @keyframes rise{from{opacity:0;translate:0 5px}}
 :host([data-glow]) #panel::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;padding:1px;background:radial-gradient(150px at var(--lens-x,50%) var(--lens-y,0%),#fff9,transparent);mask:linear-gradient(white 0 0) content-box,linear-gradient(white 0 0);mask-composite:exclude}
 }
 @media(max-height:500px){.bar{padding:8px 14px}#tabs{margin-top:5px}footer{padding:5px 14px}}
</style>
<section id="panel" hidden aria-label="潮汐外观设置">
 <div class="bar">
  <div class="top"><h2>潮汐 <small>TIDE 2.0</small></h2><div class="top"><input type="checkbox" id="enabled" aria-label="启用主题"><button id="close" aria-label="关闭设置">×</button></div></div>
  <nav id="tabs" aria-label="外观分区"><button aria-controls="looks" aria-pressed="true">主题</button><button aria-controls="glass" aria-pressed="false">玻璃</button><button aria-controls="wall" aria-pressed="false">壁纸</button></nav>
 </div>
 <div id="looks" class="page">
  <div id="sample" aria-label="气泡预览"><span>今晚去看海吗？</span><span>好，在灯塔下见。</span></div>
  <div class="row"><b>风格预设</b><small id="current"></small></div>
  <div id="presets"></div>
  <div id="toneControls">
   <div class="row"><label for="toneMode">主题色</label><select id="toneMode"><option value="auto">从背景取色</option><option value="manual">自定义</option></select></div>
   <div class="tide-color-row"><input type="color" aria-label="选择主题色" id="toneColor"><input id="toneHex" aria-label="主题色十六进制值" maxlength="7" spellcheck="false"><small id="toneInfo"></small></div><div id="swatches"></div>
  </div>
 </div>
 <div id="glass" class="page" hidden>
  <label class="row">根据壁纸亮度调节气泡<input type="checkbox" id="adaptive"></label>
  <label class="row">鼠标跟随高光<input type="checkbox" id="glow"></label>
  <label class="row">界面过渡动画<input type="checkbox" id="motion"></label>
  <div class="hint" id="motionHint" hidden>系统已开启减少动态效果，跟随高光和动画已暂停。</div>
  <div id="glassSliders"></div>
 </div>
 <div id="wall" class="page" hidden>
  <div id="wallSliders"></div>
  <label class="row" for="file">本地视频背景</label>
  <input id="file" type="file" accept="video/mp4,.mp4,video/webm,.webm">
  <div id="status" role="status">当前背景 · 潮汐</div>
  <div class="actions"><button id="pause">暂停视频</button><button id="remove">移除视频</button></div>
  <div class="hint">视频保存在本机，静音循环，后台自动暂停。</div>
 </div>
 <footer><small id="liveAlpha" aria-live="off"></small><button id="reset">重置外观</button></footer>
</section>
<button id="toggle" aria-expanded="false" aria-controls="panel">◌　外观</button>`;
  document.body.append(host);
  const $ = (id) => shadow.getElementById(id);
  const root = document.documentElement;
  const sliders = {
    alpha: ["气泡基础不透明度", 65, 94],
    frost: ["气泡模糊", 0, 32, " px"],
    radius: ["气泡圆角", 4, 30, " px"],
    blur: ["侧栏柔化", 0, 12, " px", 0.2],
    opacity: ["玻璃染色", 0, 55],
    refraction: ["透镜折射", 0, 45, " px"],
    depth: ["聊天区遮光", 0, 85],
    shade: ["壁纸压暗", 0, 65],
  };
  for (const [id, [title, min, max, unit, step]] of Object.entries(sliders)) {
    const holder = $(["depth", "shade"].includes(id) ? "wallSliders" : "glassSliders");
    holder.insertAdjacentHTML(
      "beforeend",
      '<label class="row" for="' +
        id +
        '">' +
        title +
        '<output id="' +
        id +
        '-value"></output></label><input type="range" id="' +
        id +
        '" min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        (step || 1) +
        '">',
    );
    $(id).oninput = () => {
      settings[id] = Number($(id).value);
      save();
      paintGlass();
    };
  }
  for (const tab of $("tabs").children)
    tab.onclick = () => {
      for (const button of $("tabs").children) {
        button.setAttribute("aria-pressed", String(button === tab));
        $(button.getAttribute("aria-controls")).hidden = button !== tab;
      }
    };
  const presets = {
    极光: ["#70DBC9", "#7763DE", 76, 18, 22, 3, 24, 15, 28, 5],
    深海: ["#539FED", "#123670", 84, 22, 18, 5, 33, 12, 43, 12],
    曜石: ["#ACB1BD", "#30333E", 89, 12, 10, 4, 42, 6, 50, 18],
    冰川: ["#9CDDF5", "#3E8CA7", 73, 24, 26, 6, 17, 20, 25, 4],
    樱花: ["#F19DB6", "#8E538F", 79, 19, 24, 4, 26, 13, 34, 8],
  };
  const keys = Object.keys(sliders);
  for (const [name, [tone, sea, ...values]] of Object.entries(presets)) {
    const b = document.createElement("button");
    b.style.setProperty("--sky", tone);
    b.style.setProperty("--sea", sea);
    b.append(document.createElement("i"), name);
    b.onclick = () => {
      keys.forEach((k, i) => (settings[k] = values[i]));
      settings.toneMode = "manual";
      settings.tone = tone;
      save();
      syncTone();
      paintGlass();
    };
    $("presets").append(b);
  }
  function indicate() {
    let label = settings.toneMode === "auto" ? "跟随壁纸" : "自定义";
    for (const b of $("presets").children) {
      const [tone, , ...values] = presets[b.textContent];
      const active =
        settings.toneMode === "manual" &&
        tone === settings.tone &&
        keys.every((key, i) => settings[key] === values[i]);
      b.setAttribute("aria-pressed", String(active));
      if (active) label = b.textContent;
    }
    $("current").textContent = label;
  }
  const replySelector =
    '.thread-scroll-container [data-response-update-host] > [data-markdown-text-style="assistant-message"]:not(:empty)';
  const motionQuery = matchMedia("(prefers-reduced-motion:reduce)");
  let lightMap,
    pendingScroll,
    tracked = new Set();
  // Map the cropped wallpaper grid to visible replies. Use the brightest small
  // patch, not the mean of the entire screen, to protect text over white details.
  function refreshLight() {
    const next = new Set();
    const alpha = Math.max(0.65, settings.alpha / 100);
    let maxAlpha = alpha;
    if (settings.enabled && settings.adaptive && lightMap && !document.hidden) {
      for (const el of document.querySelectorAll(replySelector)) {
        const r = el.getBoundingClientRect();
        if (!r.width || r.bottom <= 0 || r.top >= innerHeight) continue;
        const left = Math.max(0, Math.floor((48 * r.left) / innerWidth)),
          right = Math.min(48, Math.ceil((48 * r.right) / innerWidth));
        const top = Math.max(0, Math.floor((27 * r.top) / innerHeight)),
          bottom = Math.min(27, Math.ceil((27 * r.bottom) / innerHeight));
        let light = 0;
        for (let y = top; y < bottom; y++)
          for (let x = left; x < right; x++) light = Math.max(light, lightMap[y * 48 + x]);
        const local = Math.min(0.96, 0.67 + (alpha - 0.65) * 0.65 + 0.15 * light);
        const value = local.toFixed(2);
        if (el.style.getPropertyValue("--t2-local") !== value) el.style.setProperty("--t2-local", value);
        next.add(el);
        if (next.size === 1 || local > maxAlpha) maxAlpha = local;
      }
    }
    for (const el of tracked) if (!next.has(el)) el.style.removeProperty("--t2-local");
    tracked = next;
    $("liveAlpha").textContent = !settings.enabled
      ? "主题已暂停"
      : (settings.adaptive ? "自适应 · " : "固定 · ") + "气泡 " + Math.round(maxAlpha * 100) + "%";
    $("sample").style.setProperty("--t2-alpha", maxAlpha);
  }
  function scheduleLight() {
    if (!settings.enabled || !settings.adaptive || pendingScroll) return;
    pendingScroll = setTimeout(() => {
      pendingScroll = 0;
      refreshLight();
    }, 120);
  }
  function paintGlass() {
    for (const [key, [, , , unit]] of Object.entries(sliders)) {
      $(key).value = settings[key];
      $(key + "-value").textContent = settings[key] + (unit || "%");
    }
    for (const key of ["adaptive", "motion", "glow"]) $(key).checked = !!settings[key];
    for (const key of ["motion", "glow"]) {
      const on = !!settings[key] && !motionQuery.matches;
      root.toggleAttribute("data-tide-" + key, on && settings.enabled);
      host.toggleAttribute("data-" + key, on);
    }
    $("motionHint").hidden = !motionQuery.matches;
    root.style.setProperty("--t2-radius", settings.radius + "px");
    root.style.setProperty("--t2-alpha", settings.alpha / 100);
    root.style.setProperty("--t2-frost", settings.frost + "px");
    root.style.setProperty("--cgl-blur", settings.blur + "px");
    root.style.setProperty("--cgl-opacity", settings.opacity / 100);
    root.style.setProperty("--tide-depth", settings.depth / 100);
    dimmer.style.opacity = settings.shade / 100;
    if (optics) {
      optics.reduced = motionQuery.matches || !settings.glow;
      if (optics.reduced || !settings.enabled) for (const item of optics.items.values()) item.leave();
      optics.set({ strength: settings.refraction, frost: settings.blur, active: settings.enabled });
    }
    indicate();
    refreshLight();
  }
  for (const key of ["adaptive", "glow", "motion"])
    $(key).onchange = () => {
      settings[key] = $(key).checked;
      save();
      paintGlass();
      if (key === "adaptive") syncTone();
    };
  motionQuery.addEventListener("change", paintGlass);
  document.addEventListener("scroll", scheduleLight, true);
  window.addEventListener("resize", scheduleLight);
  function clearGlass() {
    clearTimeout(pendingScroll);
    window.removeEventListener("resize", scheduleLight);
    document.removeEventListener("scroll", scheduleLight, true);
    motionQuery.removeEventListener("change", paintGlass);
    for (const el of tracked) el.style.removeProperty("--t2-local");
    for (const key of ["motion", "glow"]) root.removeAttribute("data-tide-" + key);
    for (const key of ["radius", "alpha", "frost"]) root.style.removeProperty("--t2-" + key);
  }
  const updateColor = (color) => {
    $("toneColor").value = color;
    $("toneHex").value = color;
    for (const b of $("swatches").children) b.setAttribute("aria-pressed", String(b.title === color));
  };
  const adaptivePalette = new window.CGLVideoPalette(
    video,
    "data:image/svg+xml," + encodeURIComponent(scenery),
    updateColor,
    (grid) => {
      lightMap = grid;
      refreshLight();
    },
  );
  function syncTone() {
    const auto = settings.toneMode !== "manual";
    $("toneMode").value = auto ? "auto" : "manual";
    $("toneHex").readOnly = auto;
    $("toneInfo").textContent = auto ? "自动取色" : "HEX";
    $("swatches").hidden = auto;
    adaptivePalette.configure(settings.toneMode, settings.tone, settings.adaptive && settings.enabled);
    indicate();
    updateColor(adaptivePalette.last);
  }
  function custom(color) {
    if (!/^#[A-F0-9]{6}$/i.test(color)) return;
    settings.toneMode = "manual";
    settings.tone = color.toUpperCase();
    syncTone();
    save();
  }
  for (const [name, color] of Object.entries({
    冰川: "#71C4DB",
    薄荷: "#67C8A2",
    紫藤: "#A68CFF",
    玫瑰: "#E38CA9",
    琥珀: "#F0B66B",
    银灰: "#ABB2BA",
  })) {
    const b = document.createElement("button");
    b.title = color;
    b.style.background = color;
    b.setAttribute("aria-label", name);
    b.onclick = () => custom(color);
    $("swatches").append(b);
  }
  $("toneMode").onchange = (e) => {
    settings.toneMode = e.target.value;
    syncTone();
    save();
  };
  $("toneColor").oninput = (e) => custom(e.target.value);
  $("toneHex").onchange = (e) => {
    const text = e.target.value.trim().replace(/^#/, "");
    if (/^[A-F0-9]{6}$/i.test(text)) custom("#" + text);
    else updateColor(adaptivePalette.last);
  };
  $("toneHex").onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      e.target.blur();
    }
  };

  if (previousPanelOpen) {
    $("panel").hidden = false;
    $("toggle").setAttribute("aria-expanded", "true");
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      $("status").textContent = "设置无法持久保存，当前会话仍可使用。";
    }
  }
  function playback() {
    if (disposed || settings.paused || !settings.enabled || document.hidden) video.pause();
    else if (video.src)
      video.play().catch(() => {
        if (!disposed) $("status").textContent = "点击“继续视频”开始播放，或换用 H.264 编码的 MP4。";
      });
    $("pause").textContent = settings.paused ? "继续视频" : "暂停视频";
  }
  function apply() {
    syncTone();
    document.documentElement.classList.toggle("cgl-liquid", !!settings.enabled);
    background.hidden = !settings.enabled;
    $("enabled").checked = !!settings.enabled;
    paintGlass();
    playback();
  }
  function openDB() {
    if (!db)
      db = new Promise((resolve, reject) => {
        const req = indexedDB.open(KEY, 1);
        req.onupgradeneeded = () => req.result.createObjectStore("media");
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    return db;
  }
  async function mediaStore(action, value) {
    const database = await openDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction("media", action === "get" ? "readonly" : "readwrite");
      const s = tx.objectStore("media");
      const r =
        action === "get"
          ? s.get("background")
          : action === "put"
            ? s.put(value, "background")
            : s.delete("background");
      let result;
      r.onsuccess = () => {
        result = r.result;
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  function cacheVideoPoster() {
    if (disposed || !video.getAttribute("src")) return;
    const poster = videoFramePoster(video);
    if (!poster) return;
    cachedPoster = poster;
    video.poster = poster;
    background.style.background = `var(--cgl-menu-bg,#15191e) url("${poster}") center / cover no-repeat`;
    background.dataset.startup = "video-ready";
    try {
      localStorage.setItem(POSTER_KEY, poster);
    } catch {}
  }
  function setVideo(file) {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (blobURL) URL.revokeObjectURL(blobURL);
    blobURL = null;
    if (file) {
      background.dataset.startup = cachedPoster ? "video-poster" : "video-loading";
      if (cachedPoster) video.poster = cachedPoster;
      blobURL = URL.createObjectURL(file);
      video.src = blobURL;
      video.style.display = "block";
      $("status").textContent = "当前背景：" + (file.name || "本地视频");
      playback();
    } else {
      cachedPoster = "";
      video.removeAttribute("poster");
      video.style.display = "none";
      adaptivePalette?.reset();
      try {
        localStorage.removeItem(POSTER_KEY);
      } catch {}
      background.style.background = demoBackground;
      background.dataset.startup = "demo";
      $("status").textContent = "当前背景 · 潮汐";
    }
  }
  for (const event of ["loadeddata", "seeked", "pause"]) video.addEventListener(event, cacheVideoPoster);
  window.addEventListener("pagehide", cacheVideoPoster);
  video.addEventListener("error", () => {
    $("status").textContent = "视频无法解码。请使用 H.264 编码的 MP4，或 WebM。";
  });
  if (previousVideoTime > 0)
    video.addEventListener(
      "loadedmetadata",
      () => {
        if (previousVideoTime < video.duration) video.currentTime = previousVideoTime;
      },
      { once: true },
    );
  $("toggle").onclick = () => {
    const opened = $("panel").hidden;
    $("panel").hidden = !opened;
    $("toggle").setAttribute("aria-expanded", String(opened));
  };
  $("close").onclick = () => {
    $("panel").hidden = true;
    $("toggle").setAttribute("aria-expanded", "false");
    $("toggle").focus();
  };
  shadow.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $("close").click();
  });
  $("enabled").onchange = () => {
    settings.enabled = $("enabled").checked;
    save();
    apply();
  };
  $("pause").onclick = () => {
    settings.paused = !settings.paused;
    save();
    playback();
  };
  let writeQueue = Promise.resolve();
  function enqueue(fn) {
    writeQueue = writeQueue.then(fn, fn);
    return writeQueue;
  }
  $("file").onchange = async () => {
    const file = $("file").files[0];
    if (!file) return;
    if (!/\.(mp4|webm)$/i.test(file.name)) {
      $("status").textContent = "请选择 MP4 或 WebM 视频。";
      return;
    }
    const stamp = ++generation;
    settings.paused = false;
    save();
    setVideo(file);
    try {
      await enqueue(() => mediaStore("put", file));
      if (stamp === generation) $("status").textContent = "已在本地保存：" + file.name;
    } catch {
      if (stamp === generation)
        $("status").textContent = "当前视频可播放，但空间不足或本地存储不可用，重启后需重新选择。";
    }
    $("file").value = "";
  };
  $("remove").onclick = async () => {
    const stamp = ++generation;
    setVideo(null);
    try {
      await enqueue(() => mediaStore("delete"));
    } catch {
      if (stamp === generation) $("status").textContent = "当前已移除，但本地记录删除失败。";
    }
  };
  $("reset").onclick = () => {
    settings = { ...defaults };
    save();
    apply();
  };
  document.addEventListener("visibilitychange", playback);
  // Decorate complete assistant turns without reading or sending chat content.
  function markTurns() {
    optics?.prune();
    scheduleLight();
    for (const el of document.querySelectorAll(
      'aside.app-shell-left-panel,.composer-surface-chrome,[class*="ComposerLayoutRoot-"]',
    ))
      optics?.attach(el);
    for (const heading of document.querySelectorAll("h4.sr-only")) {
      if (!/^(ChatGPT|Codex)\s*(说|says?)\s*[：:]?$/i.test(heading.textContent.trim())) continue;
      const turn = heading.closest("[data-local-conversation-final-assistant]") || heading.parentElement;
      if (turn && !turn.hasAttribute("data-local-conversation-final-assistant"))
        turn.classList.add("cgl-assistant-turn");
    }
  }
  let timer;
  const observer = new MutationObserver((records) => {
    if (!records.some((r) => r.addedNodes.length || r.removedNodes.length)) return;
    clearTimeout(timer);
    timer = setTimeout(markTurns, 180);
  });
  observer.observe(document.body, { subtree: true, childList: true });
  optics?.attach($("panel"));
  optics?.attach($("toggle"));
  window.__cglLiquidGlass = {
    // Keep the session identifier recognized by an already-running 1.1 bridge.
    design: "tide-1.1",
    version: "2.0.2",
    dispose() {
      cacheVideoPoster();
      disposed = true;
      generation++;
      observer.disconnect();
      clearTimeout(timer);
      clearGlass();
      adaptivePalette?.dispose();
      for (const event of ["loadeddata", "seeked", "pause"])
        video.removeEventListener(event, cacheVideoPoster);
      window.removeEventListener("pagehide", cacheVideoPoster);
      document.removeEventListener("visibilitychange", playback);
      video.pause();
      for (const event of audioEvents) video.removeEventListener(event, silenceVideo);
      video.removeAttribute("src");
      video.load();
      optics?.dispose();
      if (blobURL) URL.revokeObjectURL(blobURL);
      host.remove();
      background.remove();
      style.remove();
      document.documentElement.classList.remove("cgl-liquid");
      for (const prop of ["--cgl-blur", "--cgl-opacity", "--tide-depth"])
        document.documentElement.style.removeProperty(prop);
      document
        .querySelectorAll(".cgl-assistant-turn")
        .forEach((n) => n.classList.remove("cgl-assistant-turn"));
      delete window.__cglLiquidGlass;
    },
  };
  apply();
  markTurns();
  const initialGeneration = generation;
  mediaStore("get")
    .then((file) => {
      if (!disposed && initialGeneration === generation) setVideo(file || null);
    })
    .catch(() => {
      if (!disposed && initialGeneration === generation)
        $("status").textContent = cachedPoster
          ? "视频暂未载入，已保留上次背景画面。"
          : "本地视频暂未载入，请重新选择。";
    });
})();

(() => {
  const theme = window.__cglLiquidGlass,
    sheet = document.getElementById("cgl-liquid-style");
  if (!theme || !sheet || theme.tideFade) return;
  theme.tideFade = true;
  sheet.append(`
 html.cgl-liquid .thread-scroll-container > [data-tide-fade]{mask-image:linear-gradient(to bottom,transparent var(--tide-top),rgba(0,0,0,.12) calc(var(--tide-top) + 7px),rgba(0,0,0,.5) calc(var(--tide-top) + 16px),rgba(0,0,0,.88) calc(var(--tide-top) + 25px),#000 calc(var(--tide-top) + 32px),#000 calc(var(--tide-edge) - 20px),transparent var(--tide-edge))!important}
 html.cgl-liquid .shell-debug-panel-margins [class*="ComposerLayoutRoot-"][data-cgl-lens]{background-color:rgba(var(--tide-panel,23,37,59),calc(.62 + var(--cgl-opacity,.24)*.25))!important}
 `);
  let pairs = [];
  function clear(col) {
    col.removeAttribute("data-tide-fade");
    col.style.removeProperty("--tide-edge");
    col.style.removeProperty("--tide-top");
  }
  function draw() {
    for (const [col, input] of pairs) {
      const a = col.getBoundingClientRect(),
        b = input.getBoundingClientRect();
      if (!a.width || !b.width || b.top <= a.top || b.top > a.bottom + 24) {
        clear(col);
        continue;
      }
      // Fade only the scrolling message column. Keep the composer outside the mask.
      const viewport = col.parentElement.getBoundingClientRect();
      const top = ((viewport.top - a.top) * col.offsetHeight) / a.height;
      col.style.setProperty("--tide-top", top.toFixed(2) + "px");
      const edge = (((b.top - a.top - 2) * col.offsetHeight) / a.height).toFixed(2) + "px";
      col.style.setProperty("--tide-edge", edge);
      col.setAttribute("data-tide-fade", "");
    }
  }
  function tick() {
    draw();
  }
  const size = new ResizeObserver(tick);
  function sync() {
    let next = [];
    for (const box of document.querySelectorAll(".thread-scroll-container")) {
      const col = box.querySelector(':scope > [class*="scrollColumn-"]'),
        input = box.querySelector(':scope > [class*="footer-"] [class*="ComposerLayoutRoot-"]');
      if (col && input) next.push([col, input]);
    }
    if (
      next.length === pairs.length &&
      next.every(([c, i], n) => pairs[n][0] === c && pairs[n][1] === i)
    )
      return;
    size.disconnect();
    for (const [c] of pairs) clear(c);
    pairs = next;
    for (const [c, i] of pairs) {
      size.observe(c);
      size.observe(i);
      size.observe(c.parentElement);
    }
    tick();
  }
  const obs = new MutationObserver(() => {
    // Cached threads can stay mounted while the new one is added.
    sync();
    if (!document.hidden) tick();
  });
  obs.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("scroll", tick, true);
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("resize", tick);
  sync();
  const old = theme.dispose;
  theme.dispose = () => {
    obs.disconnect();
    size.disconnect();
    document.removeEventListener("scroll", tick, true);
    document.removeEventListener("visibilitychange", tick);
    window.removeEventListener("resize", tick);
    for (const [c] of pairs) clear(c);
    old.call(theme);
  };
  return pairs.length;
})();

(() => {
  const host = document.getElementById("cgl-liquid-controls"),
    root = host?.shadowRoot,
    theme = window.__cglLiquidGlass;
  if (!root || !theme || root.getElementById("tide-corner")) return;
  const t = root.getElementById("toggle"),
    css = document.createElement("style");
  css.id = "tide-corner";
  css.textContent = `
 :host{pointer-events:none!important}
 #panel{pointer-events:auto}
 #toggle{opacity:0;pointer-events:none;transition:opacity .18s ease,background .18s}
 #toggle[data-near],#toggle[aria-expanded=true],#toggle:focus-visible{opacity:1;pointer-events:auto}
 @media(prefers-reduced-motion:reduce){#toggle{transition:none}}`;
  root.append(css);
  function move(e) {
    t.toggleAttribute("data-near", e.clientX >= innerWidth - 145 && e.clientY >= innerHeight - 85);
  }
  function hide() {
    t.removeAttribute("data-near");
  }
  window.addEventListener("pointermove", move, { capture: true, passive: true });
  document.documentElement.addEventListener("pointerleave", hide);
  window.addEventListener("blur", hide);
  const old = theme.dispose;
  theme.dispose = () => {
    window.removeEventListener("pointermove", move, true);
    document.documentElement.removeEventListener("pointerleave", hide);
    window.removeEventListener("blur", hide);
    old.call(theme);
  };
  return true;
})();

(() => {
  const theme = window.__cglLiquidGlass,
    root = document.querySelector("#cgl-liquid-controls")?.shadowRoot,
    bg = document.getElementById("cgl-liquid-background");
  if (!root || !bg || !theme || theme.wall || location.protocol === "file:") return;
  const el = (id) => root.getElementById(id),
    video = bg.querySelector("video"),
    layer = document.createElement("img");
  layer.alt = "";
  layer.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none";
  layer.hidden = true;
  bg.style.overflow = "hidden";
  bg.insertBefore(layer, bg.lastElementChild);
  const box = document.createElement("div");
  box.innerHTML = `<style>
#we{padding:14px 0 12px;border-top:1px solid #b1cdff20;border-bottom:1px solid #b1cdff20;margin:14px 0}
#we nav{display:flex;gap:4px;background:#09162288;border-radius:13px;padding:4px}
#we nav button{flex:1;padding:6px 2px;font-size:12px;border:0;background:transparent;color:#b4cadd}
#we button[aria-pressed=true]{background:rgba(var(--tide-seed,102,155,184),.28);color:#edfbff;box-shadow:inset 0 0 0 1px #8de1ff59}
#weGallery{display:grid;grid-template-columns:1fr 1fr;gap:8px;max-height:222px;overflow:auto;padding:3px}
#weGallery button{padding:3px;min-width:0;text-align:left}
#weGallery img{display:block;width:100%;aspect-ratio:1.88;object-fit:cover;border-radius:8px;background:#162438}
#weGallery span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;padding:4px 4px 1px}
#weNote{font-size:12px;color:#b4d7eb;overflow-wrap:anywhere;line-height:1.6;margin:9px 0}
#wePause{padding:3px 8px;font-size:12px}
#we .top{margin-bottom:8px;font-size:13px}
#panel{scrollbar-width:thin;scrollbar-color:#61778f transparent}
</style><div id="we"><div class="top"><b>Wallpaper Engine</b><button id="wePause">暂停</button></div><nav><button data-mode="follow">跟随桌面</button><button data-mode="pick">手动选择</button><button data-mode="off">原背景</button></nav><label class="row" for="wallRate">帧率上限<select id="wallRate"><option value="60">60 FPS</option><option value="30">30 FPS</option></select></label><label class="row">启动场景时静音所有壁纸<input type="checkbox" id="weMute"></label><small class="hint">同时静音桌面壁纸。关闭此选项不会自动恢复声音。</small><div id="weNote" role="status"></div><div id="weGallery" hidden></div><label class="row" for="weBlur">壁纸柔化<output id="weBlurVal"></output></label><input id="weBlur" type="range" min="0" max="20"></div>`;
  el("wall").prepend(box);
  const key = "tide-we-v1";
  let state = { mode: "off", id: "", paused: false, blur: 2, fps: 60 },
    list = [],
    active = "",
    name = "",
    status = "",
    frames = 0;
  try {
    Object.assign(state, JSON.parse(localStorage.getItem(key) || "{}"));
  } catch {}
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  };
  el("weMute").checked = state.muteAll === true;
  el("weMute").onchange = () => {
    state.muteAll = el("weMute").checked;
    save();
  };
  el("wallRate").onchange = () => {
    state.fps = Number(el("wallRate").value);
    save();
  };
  function draw() {
    el("wallRate").value = String(state.fps === 30 ? 30 : 60);
    const off = state.mode === "off";
    for (const b of box.querySelectorAll("nav button"))
      b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode));
    el("weGallery").hidden = state.mode !== "pick";
    for (const b of el("weGallery").children)
      b.setAttribute("aria-pressed", String(b.dataset.id === state.id));
    el("wePause").hidden = off;
    el("wePause").textContent = state.paused ? "继续" : "暂停";
    el("weNote").textContent = off
      ? "已切回潮汐或本地视频"
      : (state.mode === "follow" ? "主屏 · " : "自选 · ") +
        (name || "读取壁纸库…") +
        "　" +
        (state.paused ? "已暂停" : status);
    el("weBlur").value = state.blur;
    el("weBlurVal").textContent = state.blur + " px";
    layer.style.filter = "blur(" + Number(state.blur) + "px)";
    layer.style.transform = "scale(" + (1 + state.blur * 0.006) + ")";
    layer.hidden = off || !layer.hasAttribute("src");
    if (!off) video.pause();
  }
  function change() {
    active = "";
    name = "";
    status = "";
    frames = 0;
    layer.removeAttribute("src");
    save();
    draw();
    if (
      state.mode === "off" &&
      video.src &&
      !document.hidden &&
      !bg.hidden &&
      !el("pause").textContent.includes("继续")
    )
      video.play().catch(() => {});
  }
  for (const b of box.querySelectorAll("nav button"))
    b.onclick = () => {
      state.mode = b.dataset.mode;
      state.paused = false;
      if (!state.id) state.id = list[0]?.id || "";
      change();
    };
  el("wePause").onclick = () => {
    state.paused = !state.paused;
    save();
    draw();
  };
  el("weBlur").oninput = (e) => {
    state.blur = Number(e.target.value);
    save();
    draw();
  };
  function local() {
    if (el("file").files.length) {
      state.mode = "off";
      change();
    }
  }
  el("file").addEventListener("change", local, true);
  function pauseLocal() {
    if (state.mode !== "off") video.pause();
  }
  video.addEventListener("play", pauseLocal);
  theme.wall = {
    query: () => ({
      ...state,
      visible: !document.hidden && !bg.hidden,
      active,
      frames,
      ready: layer.naturalWidth,
      library: list.length,
      version: 1,
    }),
    library(items) {
      list = items;
      el("weGallery").replaceChildren();
      for (const item of items) {
        const b = document.createElement("button"),
          img = new Image(),
          t = document.createElement("span");
        b.dataset.id = item.id;
        b.title = item.title;
        img.alt = "";
        img.src = item.preview;
        t.textContent = item.title;
        b.append(img, t);
        b.onclick = () => {
          state.id = item.id;
          state.mode = "pick";
          state.paused = false;
          change();
        };
        el("weGallery").append(b);
      }
      if (!state.id) state.id = items[0]?.id || "";
      draw();
    },
    select(id, title, preview, note) {
      if (state.mode === "off" || (state.mode === "pick" && state.id !== id)) return;
      if (note === "正在载入") frames = 0;
      if (active !== id) {
        active = id;
        frames = 0;
        if (preview) layer.src = preview;
        else layer.removeAttribute("src");
      }
      name = title;
      status = note;
      draw();
    },
    frame(id, data) {
      if (state.paused || active !== id || state.mode === "off" || document.hidden || bg.hidden) return;
      layer.src = "data:image/jpeg;base64," + data;
      layer.hidden = false;
      if (!frames++) {
        status = "动态播放中";
        draw();
      }
    },
  };
  const before = theme.dispose;
  theme.dispose = () => {
    video.removeEventListener("play", pauseLocal);
    layer.remove();
    box.remove();
    before.call(theme);
  };
  draw();
})();
