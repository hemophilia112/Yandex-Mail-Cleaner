// Yandex Mail Cleaner · Frenzy!
(() => {
  "use strict";
  if (window !== top || location.origin !== "https://mail.yandex.ru") return;
  const extension =
    typeof chrome !== "undefined" &&
    !!chrome.runtime?.id &&
    !!chrome.storage?.local;
  const defaults = {
    enabled: true,
    banner: true,
    sidebar: true,
    promo: true,
    notices: !extension,
  };
  let settings = { ...defaults },
    timer,
    notice,
    dismiss,
    lastURL = location.href,
    count = 0,
    paused = false;
  const changed = new Map();
  const protectedUI =
    "input,textarea,[contenteditable=true],[role=search],[role=toolbar],#js-mail-content-header";
  const safe = (el) => !el.querySelector(protectedUI + ",[role=dialog]");

  function set(el, key, value) {
    if (!changed.has(el)) changed.set(el, new Map());
    const old = changed.get(el);
    if (!old.has(key))
      old.set(key, [
        el.style.getPropertyValue(key),
        el.style.getPropertyPriority(key),
      ]);
    if (
      el.style.getPropertyValue(key) !== value ||
      el.style.getPropertyPriority(key) !== "important"
    )
      el.style.setProperty(key, value, "important");
  }
  function restore() {
    for (const [el, props] of changed)
      for (const [key, [value, priority]] of props)
        el.style.setProperty(key, value, priority);
    changed.clear();
    count = 0;
    clearTimeout(dismiss);
    notice?.remove();
  }
  function notify() {
    if (!settings.notices || !count || !document.body) return;
    notice ||= document.createElement("button");
    notice.type = "button";
    notice.style.cssText =
      "position:fixed;bottom:18px;left:18px;z-index:2147483647;background:#102a30;color:#a2ffe0;padding:14px;border:1px solid #59bba2;border-radius:12px;font:14px system-ui;cursor:pointer";
    notice.textContent =
      "Yandex Mail Cleaner · Скрыто: " + count + " · Отменить";
    notice.onclick = () => {
      paused = true;
      restore();
    };
    document.body.append(notice);
    clearTimeout(dismiss);
    dismiss = setTimeout(() => notice.remove(), 6000);
  }
  // Only dismiss a clearly labelled storage promotion using its own close button.
  const closed = new WeakSet();
  function closePromo() {
    for (const el of document.querySelectorAll(
      "[role=dialog],[aria-modal=true],dialog[open]",
    )) {
      if (
        closed.has(el) ||
        !el.getClientRects().length ||
        el.querySelector(protectedUI + ",article,[role=document]")
      )
        continue;
      const text = el.textContent;
      if (
        text.length > 800 ||
        !/скидк/i.test(text) ||
        !/место на диске|яндекс\s*диск/i.test(text) ||
        !/подключить/i.test(text)
      )
        continue;
      const close = el.querySelector(
        'button[aria-label="Закрыть"],button[title="Закрыть"]',
      );
      if (close && close.type === "button" && close.getClientRects().length) {
        closed.add(el);
        close.click();
      }
    }
  }
  function scan() {
    timer = 0;
    if (extension && !chrome.runtime?.id) {
      observer.disconnect();
      restore();
      return;
    }
    if (!settings.enabled || paused || !document.body) return;
    if (lastURL !== location.href) {
      restore();
      lastURL = location.href;
    }
    if (
      /^#\/?(compose|settings|setup|preferences|contacts)([/?&]|$)/i.test(
        location.hash,
      )
    )
      return;
    if (settings.promo) closePromo();
    const layout = document.getElementById("js-mail-layout");
    const header = document.getElementById("js-mail-content-header");
    const side = layout?.querySelector(
      ":scope > div:nth-of-type(1) > div:nth-of-type(3)",
    );
    const ad = header?.querySelector(":scope > div:nth-of-type(2)");
    for (const [el, props] of changed) {
      if (
        !el.isConnected ||
        (props.has("display") && (!safe(el) || (el !== side && el !== ad)))
      ) {
        restore();
        break;
      }
    }
    const hidden = (el) =>
      changed.get(el)?.has("display") &&
      getComputedStyle(el).display === "none";
    if (
      settings.sidebar &&
      side &&
      header &&
      innerWidth >= 850 &&
      !hidden(side) &&
      safe(side)
    ) {
      const r = side.getBoundingClientRect();
      if (
        r.width >= 190 &&
        r.width <= 430 &&
        r.left > innerWidth * 0.52 &&
        r.right >= innerWidth - 85 &&
        r.height > innerHeight * 0.45
      ) {
        const row = side.parentElement;
        const main = [...row.children].find((el) => el.contains(header));
        const m = main?.getBoundingClientRect();
        set(side, "display", "none");
        if (
          m &&
          m.width > 400 &&
          Math.abs(m.right - r.left) < 55 &&
          main.getBoundingClientRect().width < m.width + 50 &&
          ["flex", "inline-flex"].includes(getComputedStyle(row).display)
        ) {
          set(main, "max-width", "none");
          set(main, "flex", "1 1 auto");
        }
      }
    }
    if (settings.banner && ad && !hidden(ad) && safe(ad)) {
      const r = ad.getBoundingClientRect();
      if (
        r.width > 380 &&
        r.height >= 60 &&
        r.height <= 165 &&
        r.top >= 0 &&
        r.top < 245 &&
        (ad.querySelector("img,iframe,canvas,video") ||
          /реклама/i.test(ad.textContent) ||
          (r.height >= 80 && r.height <= 105))
      )
        set(ad, "display", "none");
    }
    const total = [side, ad].filter(hidden).length;
    if (count !== total) {
      count = total;
      notify();
    }
  }
  function schedule() {
    if (!timer && settings.enabled && !paused) timer = setTimeout(scan, 140);
  }
  const observer = new MutationObserver(schedule);
  function start() {
    observer.observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "open"],
    });
    addEventListener("hashchange", schedule);
    addEventListener("resize", () => {
      restore();
      schedule();
    });
    schedule();
  }
  if (extension) {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (msg?.type === "ymc-status") reply({ count, paused });
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      for (const k of Object.keys(defaults))
        if (changes[k]) settings[k] = changes[k].newValue ?? defaults[k];
      paused = false;
      restore();
      schedule();
    });
    chrome.storage.local.get(defaults).then((value) => {
      settings = value;
      start();
    });
  } else start();
})();
