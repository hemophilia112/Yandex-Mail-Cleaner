"use strict";
const get = (id) => document.getElementById(id);
const defaults = {
  enabled: true,
  banner: true,
  sidebar: true,
  promo: true,
  notices: false,
};
async function refresh() {
  const on = get("enabled").checked;
  document.querySelector("fieldset").disabled = !on;
  get("notices").disabled = !on;
  get("status").textContent = on ? "Фильтр включён" : "Фильтр выключен";
  const label = get("count");
  if (!on) {
    label.textContent = "Почта отображается без изменений";
    return;
  }
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const result = await chrome.tabs.sendMessage(tab.id, {
      type: "ymc-status",
    });
    label.textContent = result.paused
      ? "Пауза до обновления страницы"
      : "Скрыто блоков на вкладке: " + result.count;
  } catch {
    label.textContent = "Открой или обнови Яндекс Почту";
  }
}
async function init() {
  const prefs = await chrome.storage.local.get(defaults);
  for (const id of Object.keys(defaults)) {
    const input = get(id);
    input.checked = prefs[id];
    input.onchange = async () => {
      await chrome.storage.local.set({ [id]: input.checked });
      await refresh();
    };
  }
  await refresh();
  setInterval(refresh, 900);
}
init();
