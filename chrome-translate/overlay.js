(() => {
  if (globalThis.kltCaptionOverlay) return;
  globalThis.kltCaptionOverlay = true;

  const host = document.createElement("div");
  host.dataset.kltCaptionOverlay = "";
  const root = host.attachShadow({ mode: "closed" });
  const style = new CSSStyleSheet();
  style.replaceSync(`
    :host { all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; pointer-events: none !important; }
    .caption { position: fixed; transform: translate(-50%, -100%); width: max-content; max-width: min(520px, calc(100vw - 24px)); box-sizing: border-box;
      border-radius: 8px; background: rgb(9 12 11 / .86); color: #fff; padding: 7px 14px; text-align: center;
      font: 600 18px/1.45 system-ui, -apple-system, "PingFang TC", sans-serif; box-shadow: 0 2px 8px rgb(0 0 0 / .3); }
    .caption[hidden] { display: none; }
    .text { max-height: 2.9em; overflow: hidden; overflow-wrap: anywhere; }
    .handle { display: grid; place-items: center; position: absolute; left: 50%; top: -6px; transform: translateX(-50%);
      width: 68px; height: 13px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: #fff;
      opacity: .48; pointer-events: auto; cursor: grab; touch-action: none; }
    .handle::before { content: ''; width: 24px; height: 3px; border-radius: 2px; background: #dbebe5; }
    .handle:hover, .handle:focus-visible, .handle:active { opacity: 1; background: #202c27; }
    .handle:active { cursor: grabbing; }
    @media (max-width: 480px) { .caption { padding: 6px 10px; font-size: 16px; } }
  `);
  root.adoptedStyleSheets = [style];

  const box = document.createElement("div");
  box.className = "caption";
  box.hidden = true;
  box.lang = "zh-Hant";
  const text = document.createElement("div");
  text.className = "text";
  text.setAttribute("aria-live", "off");
  const handle = document.createElement("button");
  handle.type = "button";
  handle.className = "handle";
  handle.title = "拖曳字幕";
  handle.setAttribute("aria-label", "移動字幕位置");
  box.append(text, handle);
  root.append(box);

  let dragged;
  let pointer;
  let hideTimer;
  let frame;

  function mount() {
    const fullscreen = document.fullscreenElement;
    const parent = fullscreen && !(fullscreen instanceof HTMLMediaElement) ? fullscreen : document.documentElement;
    if (host.parentNode !== parent) parent.append(host);
  }

  function anchor(width, height) {
    let largest;
    const videos = (document.fullscreenElement ?? document).querySelectorAll("video");
    for (const video of videos) {
      const rect = video.getBoundingClientRect();
      const left = Math.max(0, rect.left);
      const right = Math.min(width, rect.right);
      const top = Math.max(0, rect.top);
      const bottom = Math.min(height, rect.bottom);
      if (right - left < 160 || bottom - top < 100) continue;
      const area = (right - left) * (bottom - top);
      if (!largest || area > largest.area) {
        largest = { area, x: (left + right) / 2, y: bottom - Math.min(100, Math.max(32, (bottom - top) * 0.18)) };
      }
    }
    return largest ?? { x: width / 2, y: height - 52 };
  }

  function position() {
    if (box.hidden) return;
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    box.style.maxWidth = `${Math.min(520, Math.max(0, width - 24))}px`;
    const { x, y } = dragged ? { x: dragged.x * width, y: dragged.y * height } : anchor(width, height);
    const inset = box.offsetWidth / 2 + 8;
    box.style.left = `${Math.max(inset, Math.min(width - inset, x))}px`;
    box.style.top = `${Math.max(box.offsetHeight + 10, Math.min(height - 8, y))}px`;
    text.scrollTop = text.scrollHeight;
  }

  function schedulePosition() {
    if (box.hidden || frame != null) return;
    frame = requestAnimationFrame(() => { frame = undefined; position(); });
  }

  function move(x, y) {
    const { clientWidth, clientHeight } = document.documentElement;
    dragged = { x: x / clientWidth, y: y / clientHeight };
    position();
  }

  function hide() {
    box.hidden = true;
    text.textContent = "";
  }

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = box.getBoundingClientRect();
    pointer = { id: event.pointerId, dx: (rect.left + rect.right) / 2 - event.clientX, dy: rect.bottom - event.clientY };
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", (event) => {
    if (pointer?.id === event.pointerId) move(event.clientX + pointer.dx, event.clientY + pointer.dy);
  });
  handle.addEventListener("lostpointercapture", () => { pointer = undefined; });
  handle.addEventListener("dblclick", () => { dragged = undefined; position(); });
  handle.addEventListener("keydown", (event) => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const rect = box.getBoundingClientRect();
    move((rect.left + rect.right) / 2 + 12 * direction[0], rect.bottom + 12 * direction[1]);
  });
  window.addEventListener("resize", schedulePosition);
  window.addEventListener("scroll", schedulePosition, { passive: true, capture: true });
  document.addEventListener("fullscreenchange", () => {
    if (!box.hidden) { mount(); schedulePosition(); }
  });

  chrome.runtime.onMessage.addListener((message, sender) => {
    if (sender.id !== chrome.runtime.id || message.target !== "captions") return;
    clearTimeout(hideTimer);
    const value = message.text || (message.phase === "connecting" ? "字幕連線中…" : message.phase === "error" ? "字幕連線中斷" : "");
    if (!value) { hide(); return; }
    text.textContent = value;
    box.hidden = false;
    mount();
    position();
    hideTimer = setTimeout(hide, 4500);
  });
})();
