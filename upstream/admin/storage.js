"use strict";

// The original key preserves existing installations. The English build uses its own key.
const key = "jinluo-preview-v1";
const defaults = () => ({
  store: 0, shortcuts: ["0:项目预约", "0:客户列表", "0:收银开单", "0:库存管理"],
  records: {}, notices: 99, profile: "演示管理员",
});
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function decodeState(raw) {
  const data = JSON.parse(raw ?? "{}");
  if (!isObject(data)) throw new Error("Invalid demo data");
  const next = { ...defaults(), ...data };
  if (!isObject(next.records) || !Array.isArray(next.shortcuts) ||
      !next.shortcuts.every(id => typeof id === "string") ||
      !Object.values(next.records).every(list => Array.isArray(list) && list.every(isObject)) ||
      (next.moduleSettings !== undefined && !isObject(next.moduleSettings))) {
    throw new Error("Invalid demo records");
  }
  const draft = next.records["cashier-draft"] || [];
  if (draft.some(item => !Number.isSafeInteger(item.cents) || item.cents <= 0 ||
      !Number.isSafeInteger(item.quantity) || item.quantity <= 0 ||
      !Number.isSafeInteger(item.cents * item.quantity))) throw new Error("Invalid cashier draft");
  return next;
}

let snapshot, state, storageWarning = "";
try {
  snapshot = localStorage.getItem(key);
  state = decodeState(snapshot);
} catch {
  state = defaults();
  storageWarning = "本地数据无法读取，当前仅供预览。请检查浏览器存储后刷新。";
}

function save() {
  let error = storageWarning;
  if (!error) {
    try {
      if (localStorage.getItem(key) !== snapshot) {
        error = "其他页面已更新数据，本次未保存。请刷新后重试。";
      } else {
        const raw = JSON.stringify(state);
        localStorage.setItem(key, raw);
        snapshot = raw;
        return true;
      }
    } catch {
      error = "保存失败，请检查浏览器存储权限和可用空间。";
    }
  }
  // A failed write must also undo all related changes (stock, orders, audit).
  state = storageWarning ? defaults() : decodeState(snapshot);
  if ($("dialog").open && $("save-error")) $("save-error").textContent = error;
  else notify(error);
  return false;
}
