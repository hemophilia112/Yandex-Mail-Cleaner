// ==UserScript==
// @name         MailClean
// @name:ru      MailClean для Яндекс Почты
// @name:en      MailClean for Yandex Mail
// @namespace    http://tampermonkey.net/
// @version      3.3.1
// @description  Скрывает верхний баннер и правую рекламную колонку Яндекс Почты.
// @author       Frenzy!
// @match        https://mail.yandex.ru/*
// @run-at       document-idle
// @noframes
// @grant        none
// @updateURL    https://raw.githubusercontent.com/hemophilia112/MailClean-for-Yandex-Mail/main/MailClean.user.js
// @downloadURL  https://raw.githubusercontent.com/hemophilia112/MailClean-for-Yandex-Mail/main/MailClean.user.js
// ==/UserScript==

(() => {
  if (
    window !== top ||
    location.hostname !== "mail.yandex.ru" ||
    location.protocol !== "https:"
  )
    return;
  if (typeof window.__mailCleanV3 === "function") window.__mailCleanV3();
  if (typeof window.__mailCleanV31 === "function") window.__mailCleanV31();
  if (typeof window.__mailCleanV32 === "function") window.__mailCleanV32();
  const key = "__mailCleanV33";
  let previousURL = location.href;
  let state = "";
  if (typeof window[key] === "function") {
    window[key]();
    return;
  }
  const changed = new Map();
  let busy = false,
    timer,
    badge,
    timeout;
  const rect = (e) => e.getBoundingClientRect();
  function set(el, prop, value) {
    if (!changed.has(el)) changed.set(el, new Map());
    const props = changed.get(el);
    if (!props.has(prop))
      props.set(prop, [
        el.style.getPropertyValue(prop),
        el.style.getPropertyPriority(prop),
      ]);
    if (
      el.style.getPropertyValue(prop) !== value ||
      el.style.getPropertyPriority(prop) !== "important"
    )
      el.style.setProperty(prop, value, "important");
  }
  function restore() {
    for (const [el, props] of changed)
      for (const [p, [v, i]] of props) el.style.setProperty(p, v, i);
    changed.clear();
  }
  function status(s) {
    if (!document.body) return;
    if (!badge) {
      badge = document.createElement("button");
      badge.type = "button";
      badge.style.cssText =
        "position:fixed;bottom:20px;left:20px;z-index:2147483647;background:#102a30;color:#a2ffe0;padding:14px;border:1px solid #59bba2;border-radius:12px;font:14px system-ui;cursor:pointer";
      badge.onclick = () => window[key]();
      document.body.append(badge);
    }
    if (!badge.isConnected) document.body.append(badge);
    badge.textContent = "MailClean для Яндекс Почты · " + s + " · Отменить";
    clearTimeout(timeout);
    timeout = setTimeout(() => badge.remove(), 12000);
  }
  const safe = (e) =>
    !e.querySelector(
      "textarea,input,[contenteditable=true],[role=search],[role=toolbar],[role=dialog],#js-mail-content-header",
    );
  function scan() {
    busy = false;
    if (!document.body) return;
    const layout = document.getElementById("js-mail-layout");
    const header = document.getElementById("js-mail-content-header");
    const page = location.hash.replace(/^#\/?/, "").split(/[/?&]/)[0];
    if (previousURL !== location.href) {
      previousURL = location.href;
      restore();
    }
    if (/^(compose|settings|setup|preferences|contacts)$/i.test(page)) {
      if (changed.size) restore();
      if (state !== "outside") {
        badge?.remove();
        state = "outside";
      }
      return;
    }
    for (const el of changed.keys())
      if (!el.isConnected || (changed.get(el).has("display") && !safe(el))) {
        for (const [prop, [value, priority]] of changed.get(el))
          el.style.setProperty(prop, value, priority);
        changed.delete(el);
      }
    const hidden = (e) =>
      changed.get(e)?.has("display") && getComputedStyle(e).display === "none";
    if (layout && header && innerWidth >= 850) {
      const side = layout.querySelector(
        ":scope > div:nth-of-type(1) > div:nth-of-type(3)",
      );
      const row = side?.parentElement;
      if (side && !hidden(side) && safe(side)) {
        const r = rect(side);
        if (
          r.width >= 190 &&
          r.width <= 430 &&
          r.left > innerWidth * 0.52 &&
          r.right >= innerWidth - 85 &&
          r.height > innerHeight * 0.45
        ) {
          const main = [...row.children].find((e) => e.contains(header));
          const m = main && rect(main);
          set(side, "display", "none");
          if (
            main &&
            m.width > 400 &&
            Math.abs(m.right - r.left) < 55 &&
            rect(main).width < m.width + 50
          ) {
            const room = Math.min(innerWidth, rect(row).right) - m.left - 12;
            if (
              room > m.width + 100 &&
              ["flex", "inline-flex"].includes(getComputedStyle(row).display)
            ) {
              set(main, "max-width", "none");
              set(main, "flex", "1 1 auto");
            }
          }
        }
      }
    }
    if (header) {
      const boxes = [...header.children].filter((e) => e.localName === "div");
      const ad = boxes[1];
      if (ad && !hidden(ad) && safe(ad)) {
        const r = rect(ad);
        if (
          r.width > 380 &&
          r.height >= 60 &&
          r.height <= 165 &&
          r.top >= 0 &&
          r.top < 245 &&
          (ad.querySelector("img,iframe,canvas,video") ||
            /реклама|рекламодатель/i.test(ad.textContent) ||
            (r.height >= 80 && r.height <= 105))
        )
          set(ad, "display", "none");
      }
    }
    const h = header && [...header.children].some(hidden);
    const s = [...changed.keys()].some(
      (e) => hidden(e) && !header?.contains(e),
    );
    const result = "Верх " + (h ? "✓" : "—") + "   Справа " + (s ? "✓" : "—");
    if (state !== result) {
      state = result;
      status(result);
    }
  }
  function schedule() {
    if (!busy) {
      busy = true;
      timer = setTimeout(() => {
        try {
          scan();
        } catch (err) {
          observer.disconnect();
          status("Ошибка " + err.name);
        }
      }, 160);
    }
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "class"],
  });
  addEventListener("hashchange", schedule);
  addEventListener("resize", schedule);
  window[key] = () => {
    observer.disconnect();
    clearTimeout(timer);
    clearTimeout(timeout);
    removeEventListener("hashchange", schedule);
    removeEventListener("resize", schedule);
    restore();
    badge?.remove();
    delete window[key];
  };
  status("Запущено");
  schedule();
})();
