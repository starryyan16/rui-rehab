"use strict";

const modules = window.RUI_MODULES;
const labelOf = field => Array.isArray(field) ? field[0] : field;
const typeOf = field => Array.isArray(field) ? field[1] : "text";
const dayFormat = new Intl.DateTimeFormat("sv-SE");
const currencyFormat = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const textOrder = new Intl.Collator("zh-CN", { numeric: true });
const isoDay = () => dayFormat.format(new Date());
const newId = () => globalThis.crypto?.randomUUID?.() || String(Date.now()) + "-" + Math.random().toString(36).slice(2);
const moneyText = value => "¥ " + currencyFormat.format(value);
function numeric(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const number = Number(String(value ?? "").replace(/[¥￥,\s]/g, ""));
  return Number.isFinite(number) ? number : 0;
}
const lower = value => String(value ?? "").toLocaleLowerCase("zh-CN");
let moduleFilters = {};
let sortKey = "", sortOrder = 1, selectedRows = new Set();

function moduleView(id = active.id, tab = selectedTab) {
  const spec = modules[id];
  return spec.views?.[tab] ?? (spec.views ? Object.values(spec.views)[0] : spec);
}

function recordKey(id, tab) {
  const tabs = Object.keys(modules[id].views || {});
  return tabs.includes(tab) && tab !== tabs[0] ? id + "/" + tab : id;
}

const sampleCache = new WeakMap();
function sampleRecords(source) {
  if (!sampleCache.has(source)) {
    const labels = (source.fields || []).map(labelOf);
    sampleCache.set(source, (source.samples || []).map((values, index) => ({
      id: "sample-" + index,
      ...Object.fromEntries(values.map((value, col) => [labels[col], value])),
    })));
  }
  return sampleCache.get(source);
}

function currentRecords(id = active.id, tab = selectedTab) {
  const spec = moduleView(id, tab);
  const sourceId = spec.source || id;
  const sourceTab = spec.source ? "" : tab;
  const source = moduleView(sourceId, sourceTab);
  const first = source.fields?.length ? labelOf(source.fields[0]) : "";
  const stored = rows(recordKey(sourceId, sourceTab));
  const samples = sampleRecords(source);
  const remaining = new Map(samples.map(row => [row.id, row]));
  for (const row of stored) remaining.delete(row.id);
  const list = [...stored, ...remaining.values()].map(row => {
    const result = { ...row };
    if (!result[first] && row.name && sourceId !== "0:订单管理") result[first] = row.name;
    if (sourceId === "0:订单管理") {
      result["订单编号"] ??= row.id;
      result["客户姓名"] ??= row.name;
      result["消费内容"] ??= row["消费类容"];
      if (row["状态"] === "已完成") result["状态"] = "待审核";
    }
    if (sourceId === "0:项目预约" && (!row["状态"] || row["状态"] === "启用")) result["状态"] = "已预约";
    if (sourceId === "1:员工管理") {
      if (!row["状态"] || row["状态"] === "启用") result["状态"] = "在职";
      result["所属门店"] ??= row["部门"];
    }
    if (source.derived === "cost") result["期末成本"] = Math.round(numeric(row["期末数量"]) * numeric(row["单位成本"]) * 100) / 100;
    if (source.derived === "resource") result["剩余量"] = Math.max(0, numeric(row["总量"]) - numeric(row["用量"]));
    return result;
  });
  if (!spec.matchStatus) return list;
  const statuses = [].concat(spec.matchStatus);
  return list.filter(row => statuses.includes(row["状态"]));
}

function putRecord(id, row, tab = "") {
  putRecords(id, [row], tab);
}

function putRecords(id, changes, tab = "") {
  const key = recordKey(id, tab);
  const previous = rows(key);
  const updates = new Map(changes.map(row => [row.id, row]));
  const updated = previous.map(row => {
    const replacement = updates.get(row.id);
    updates.delete(row.id);
    return replacement ?? row;
  });
  state.records[key] = [...Array.from(updates.values()).reverse(), ...updated];
}

function writeAudit(message) {
  putRecord("1:操作日志", {
    id: newId(), "日志类型": "演示操作", "日志内容": message, "门店": stores[state.store],
    "应用": active.side === 0 ? "一管通" : "主页", "员工": state.profile, "日志日期": isoDay(),
  });
}

function changeStock(spec, row) {
  const inventory = currentRecords("0:库存管理", "");
  const find = store => inventory.find(item => item["商品编号"] === row["商品编号"] && item["仓库/门店"] === store);
  const origin = find(row["调出门店"] || row["仓库/门店"]);
  const destination = spec.effects === "transfer" ? find(row["调入门店"]) : null;
  const count = spec.effects === "count";
  const quantity = Number(row[count ? "实盘数量" : "数量"]);
  if (!Number.isSafeInteger(quantity) || quantity < (count ? 0 : 1)) return "请填写有效的库存数量。";
  if (!origin) return "请先在库存管理中登记所选仓库和商品编号。";
  if (spec.effects === "transfer" && (!destination || destination.id === origin.id)) return "请选择另一个已登记该商品的调入仓库。";
  const balance = numeric(origin["库存数量"]);
  const deduction = ["out", "transfer"].includes(spec.effects);
  if (deduction && quantity > balance) return "库存不足，请减少数量后重试。";
  const next = count ? quantity : balance + (deduction ? -quantity : quantity);
  const incoming = destination ? numeric(destination["库存数量"]) + quantity : 0;
  if (!Number.isSafeInteger(next) || !Number.isSafeInteger(incoming)) return "请填写有效的库存数量。";
  const changes = [{ ...origin, "库存数量": next }];
  if (destination) changes.push({ ...destination, "库存数量": incoming });
  putRecords("0:库存管理", changes);
  return "";
}

function displayValue(value, field) {
  if (value === "" || value == null) return "—";
  if (typeOf(field) === "money") return moneyText(numeric(value));
  if (typeOf(field) === "checkbox") return value ? "开启" : "关闭";
  return value;
}

function control(field, value, { required = false, options, placeholder, filter = false } = {}) {
  const label = labelOf(field);
  const type = options || typeOf(field);
  const attrs = ' class="control" name="' + h(label) + '"' + (required ? ' required' : '');
  const hint = placeholder ? ' placeholder="' + h(placeholder) + '"' : "";
  let element;
  if (Array.isArray(type)) {
    const choices = type.map(option => '<option' + (value === option ? ' selected' : '') + '>' + h(option) + '</option>').join("");
    const extra = value && !type.includes(value) ? '<option selected>' + h(value) + '</option>' : "";
    element = '<select' + attrs + ' aria-label="' + h(label) + '"><option value="">' + (filter ? "全部" : "请选择") + '</option>' + extra + choices + '</select>';
  } else if (type === "checkbox") {
    element = '<input type="checkbox" name="' + h(label) + '"' + (value ? ' checked' : '') + '>';
  } else if (type === "textarea") {
    element = '<textarea' + attrs + ' rows="3">' + h(value) + '</textarea>';
  } else {
    const numericType = type === "money" || type === "number";
    const percentage = label.includes("（%）");
    const whole = ["数量", "实盘数量", "库存数量", "到店次数", "可预约天数"].includes(label);
    const min = label === "数量" ? ' min="1"' :
      whole || percentage || /排序|权重|金额|数量|比例|成本|价格|人数|总量|天数/.test(label) ? ' min="0"' : "";
    const limit = percentage ? ' max="100"' : "";
    const step = numericType ? ' step="' + (type === "money" ? "0.01" : whole ? "1" : "any") + '"' + min + limit : "";
    const inputValue = type === "money" && value !== "" && value != null ? numeric(value) : value;
    element = '<input' + attrs + ' type="' + (numericType ? "number" : type) + '"' + step + hint + ' value="' + h(inputValue) + '">';
  }
  return '<label class="module-field' + (type === "checkbox" ? ' module-check' : '') + '"><span>' + h(label) + '</span>' + element + '</label>';
}

function readFields(data, fields) {
  return Object.fromEntries(fields.map(field => {
    const type = typeOf(field), name = labelOf(field);
    const raw = String(data.get(name) ?? "").trim();
    return [name, type === "checkbox" ? data.has(name) : raw !== "" && ["number", "money"].includes(type) ? Number(raw) : raw];
  }));
}

function matchingRecords(spec, source = currentRecords()) {
  const query = lower(moduleFilters["关键字"]?.trim());
  const activeFilters = (spec.filters || []).filter(label => moduleFilters[label]);
  const minimum = moduleFilters["最小值"];
  const result = source.filter(row =>
    (!query || spec.fields.some(field => lower(row[labelOf(field)]).includes(query))) &&
    activeFilters.every(label => String(row[label] ?? "") === moduleFilters[label]) &&
    (!minimum || numeric(row[spec.threshold]) >= Number(minimum)) &&
    (!moduleFilters["库存预警"] || numeric(row["库存数量"]) <= numeric(row["预警值"]))
  );
  if (sortKey) {
    const field = spec.fields.find(field => labelOf(field) === sortKey);
    const asNumber = ["money", "number"].includes(typeOf(field));
    result.sort((a, b) => {
      const left = a[sortKey], right = b[sortKey];
      return sortOrder * (asNumber ? numeric(left) - numeric(right) : textOrder.compare(left ?? "", right ?? ""));
    });
  }
  return result;
}

function modulePagination(total, max) {
  return '<div class="module-pager"><span>共 ' + total + ' 条</span><label>每页 <select id="per-page" aria-label="每页条数">' +
    [10, 20, 50, 100].map(n => '<option' + (n === perPage ? ' selected' : '') + '>' + n + '</option>').join("") +
    '</select> 条</label><button class="btn" data-action="prev"' + (pageNumber <= 1 ? " disabled" : "") + '>上一页</button>' +
    '<span>' + pageNumber + ' / ' + max + '</span><button class="btn" data-action="next"' + (pageNumber >= max ? " disabled" : "") + '>下一页</button></div>';
}

function rowCommands(spec, row) {
  const transition = spec.transitions?.[row["状态"]];
  return button("详情", "module-detail:" + row.id) +
    (spec.readOnly || (spec.effects && row["状态"] === "已确认") ? "" : button(spec.derived === "resource" ? "设置额度预警" : "编辑", "module-edit:" + row.id)) +
    (transition ? button(transition[0], "module-transition:" + row.id) : "") +
    (spec.appointment && !spec.readOnly && row["状态"] === "已预约" ? button("取消预约", "module-cancel-booking:" + row.id) : "") +
    (spec.auditStaff && row["状态"] === "待审核" ? button("拒绝", "module-reject:" + row.id) : "") +
    (spec.sms ? button("预览短信", "module-sms:" + row.id) : "");
}

function renderModuleTable(spec, result) {
  const max = Math.max(1, Math.ceil(result.length / perPage));
  pageNumber = Math.max(1, Math.min(max, pageNumber));
  const page = result.slice((pageNumber - 1) * perPage, pageNumber * perPage);
  const columns = spec.fields.filter(field => !spec.hide?.includes(labelOf(field)));
  const bulk = spec.auditStaff;
  const selectable = rows => rows.filter(row => row["状态"] === "待审核");
  const head = columns.map(field => {
    const label = labelOf(field);
    const direction = sortKey === label ? ' aria-sort="' + (sortOrder === 1 ? 'ascending' : 'descending') + '"' : "";
    return '<th scope="col"' + direction + '><button class="module-sort" data-action="module-sort:' + h(label) + '">' + h(label) + (direction ? icon(sortOrder === 1 ? "down" : "right") : "") + '</button></th>';
  }).join("");
  const body = page.map(row => '<tr>' +
    (bulk ? '<td>' + (row["状态"] === "待审核" ? '<input type="checkbox" data-select-row="' + h(row.id) + '" aria-label="选择 ' + h(row["员工姓名"]) + '"' + (selectedRows.has(row.id) ? ' checked' : '') + '>' : '') + '</td>' : '') +
    columns.map(field => {
      const label = labelOf(field), value = row[label];
      return '<td' + (typeOf(field) === "textarea" ? ' class="module-note-cell"' : '') + '>' +
        (/状态$/.test(label) && value ? '<span class="module-status">' + h(value) + '</span>' : h(displayValue(value, field))) + '</td>';
    }).join("") + '<td class="module-row-actions">' + rowCommands(spec, row) + '</td></tr>').join("");
  const noResults = '<div class="module-empty"><strong>没有符合条件的记录</strong><p>调整关键词或筛选条件后再查询。</p></div>';
  const bulkHeader = bulk ? '<th scope="col"><input type="checkbox" id="select-visible" aria-label="选择本页待审核记录"' + (!selectable(page).length ? ' disabled' : selectable(page).every(row => selectedRows.has(row.id)) ? ' checked' : '') + '></th>' : '';
  return '<div class="wrap" tabindex="0" aria-label="结果表格"><table><thead><tr>' + bulkHeader + head + '<th scope="col">操作</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
    (page.length ? "" : noResults) + modulePagination(result.length, max);
}

function filterControls(spec, source) {
  const keywords = control("关键字", moduleFilters["关键字"], { placeholder: spec.placeholder || "搜索本页记录", filter: true });
  const filters = (spec.filters || []).map(label => {
    const field = spec.fields.find(field => labelOf(field) === label) || label;
    const type = typeOf(field);
    if (["date", "month"].includes(type)) return control(field, moduleFilters[label], { filter: true });
    const options = [...new Set([...(Array.isArray(type) ? type : []), ...source.map(row => row[label]).filter(Boolean).map(String)])].sort();
    return control(field, moduleFilters[label], { options, filter: true });
  }).join("");
  const threshold = spec.threshold ? control(["最小值", "number"], moduleFilters["最小值"], { placeholder: "最小" + spec.threshold }) : "";
  const stock = spec.lowStock ? control(["库存预警", "checkbox"], moduleFilters["库存预警"]) : "";
  return '<form id="module-search" class="module-filters">' + keywords + filters + threshold + stock +
    '<div class="module-filter-actions"><button class="btn primary" type="submit">查询</button>' + button("重置", "module-reset") + '</div></form>';
}

function reportSummary(spec, data) {
  if (!spec.report || !data.length) return "";
  const field = spec.fields.find(field => ["money", "number"].includes(typeOf(field)));
  if (!field) return "";
  const label = labelOf(field);
  const first = labelOf(spec.fields[0]);
  const top = data.reduce((max, row) => Math.max(max, Math.abs(numeric(row[label]))), 1);
  const items = data.slice(0, 6).map(row => '<li><span>' + h(row[first]) + '</span><progress max="' + top + '" value="' + Math.abs(numeric(row[label])) + '"></progress><strong>' + h(displayValue(row[label], field)) + '</strong></li>').join("");
  return '<section class="module-report"><h2>' + h(label) + '分布</h2><ul>' + items + '</ul></section>';
}

function scheduleDates(source) {
  const today = isoDay();
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  const dates = source.map(row => row["日期"]).filter(day => day && day !== today && day !== tomorrow);
  return '<div class="module-schedule">' +
    button("全部日期", "module-date:", !moduleFilters["日期"]) +
    button("今天", "module-date:" + today, moduleFilters["日期"] === today) +
    button("明天", "module-date:" + tomorrow, moduleFilters["日期"] === tomorrow) +
    [...new Set(dates)].sort().slice(0, 7).map(day => button(day, "module-date:" + day, moduleFilters["日期"] === day)).join("") + '</div>';
}

function moduleList(spec) {
  const source = currentRecords();
  const result = matchingRecords(spec, source);
  const dateStrip = spec.schedule ? scheduleDates(source) : "";
  const appointmentFilters = spec.appointment && !spec.readOnly ? '<div class="module-schedule" role="group" aria-label="预约状态快捷筛选">' +
    [["全部状态", ""], ["待到店", "已预约"], ["已到店", "已到店"], ["已取消", "已取消"]].map(([label, value]) =>
      '<button type="button" class="btn" data-action="module-appointment-status:' + value + '" aria-pressed="' +
      ((moduleFilters["状态"] || "") === value) + '">' + label + '</button>').join("") + '</div>' : "";
  const links = spec.overview ? '<div class="module-overview-links">' + button("客户列表", "route:0:客户列表") + button("项目预约", "route:0:项目预约") + button("订单管理", "route:0:订单管理") + '</div>' : "";
  const bulk = spec.auditStaff ? button("批量审核通过", "module-bulk:在职") + button("批量拒绝", "module-bulk:已拒绝") : "";
  const imports = spec.importable ? button("下载模板", "module-template") + button("导入 CSV", "module-import") : "";
  return dateStrip + appointmentFilters + links + filterControls(spec, source) + reportSummary(spec, result) +
    '<section class="module-data"><div class="module-data-heading"><h2>' + (spec.report ? '统计明细' : '记录明细') + '</h2><div>' + bulk +
    imports + button("导出 CSV", "module-export") + (spec.create && !spec.readOnly ? button(spec.create, "module-create", true, "plus") : "") +
    '</div></div>' + renderModuleTable(spec, result) + '</section>';
}

// Only these old controls have a verified equivalent in the new forms.
const legacyFields = {
  "1:个人中心": { "姓名": 13, "性别": 16, "个人简介": 20 },
  "1:个人中心/创建企业": { "企业名称": 9, "企业行业": 12 },
  "1:企业信息": { "企业名称": 4, "企业行业": 7, "所在地区": 10, "企业邮箱": 13, "负责人姓名": 15, "负责人手机": 18 },
  "1:安全设置": { "水印透明度（%）": 4, "水印大小": 6 },
};

function moduleForm(spec) {
  const key = recordKey(active.id, selectedTab);
  const values = state.moduleSettings?.[key] || {};
  const old = state.referenceSettings?.[active.id];
  const tab = selectedTab || Object.keys(modules[active.id].views || {})[0] || "";
  const legacy = old?.[tab] ?? (key === active.id ? old?.[""] : null);
  return '<form id="module-settings" class="module-settings"><div class="module-form-grid">' + spec.fields.map((field, index) => {
    const label = labelOf(field);
    const formerIndex = legacyFields[key]?.[label];
    const previous = formerIndex === undefined ? undefined : legacy?.[formerIndex];
    const value = values[label] ?? previous ?? (active.id === "1:个人中心" && label === "姓名" ? state.profile : spec.values[index]);
    return control(field, value, { required: index === 0 && typeOf(field) !== "checkbox" });
  }).join("") + '</div><div class="module-submit"><button class="btn primary" type="submit">保存设置</button>' +
    (spec.bookingPreview ? button("预览预约表单", "module-booking-preview") : "") + '</div></form>';
}

function renderModule() {
  const module = modules[active.id];
  const tabs = Object.keys(module.views || {});
  const tab = tabs.includes(selectedTab) ? selectedTab : tabs[0] || "";
  const spec = moduleView(active.id, tab);
  const nav = tabs.length ? '<div class="module-tabs" role="tablist" aria-label="模块视图">' + tabs.map((name, index) => {
    const selected = name === tab;
    return '<button role="tab" id="view-tab-' + index + '" aria-controls="module-view" aria-selected="' + selected + '" tabindex="' + (selected ? 0 : -1) + '" data-action="module-tab:' + h(name) + '">' + h(name) + '</button>';
  }).join("") + '</div>' : "";
  const description = spec.service ? '<p class="module-service">' + h(spec.service) + '</p>' : "";
  const content = spec.kind === "cashier" ? renderCashier() : spec.kind === "form" ? moduleForm(spec) : moduleList(spec);
  const view = tabs.length ? '<div class="module-view" role="tabpanel" id="module-view" aria-labelledby="view-tab-' + tabs.indexOf(tab) + '">' + description + content + '</div>' : description + content;
  $("main").innerHTML = '<article class="module-page" data-reference-page="' + h(active.id) + '"><header class="module-heading"><h1>' + h(active.name) + '</h1></header>' + nav + view + '</article>';
}

function defaultRecordValue(field, spec) {
  const label = labelOf(field), type = typeOf(field);
  if (label === "状态" && spec.manageStaff) return "在职";
  if (label === "状态" && spec.effects) return "草稿";
  if (type === "date" && label === "日期" && spec.schedule) return moduleFilters["日期"] || isoDay();
  if (label === "项目" && spec.requiredFields?.includes(label)) return "";
  if (type === "date" && /^(日期|创建日期|制单日期|申请日期|首次寄存日期|更新日期)$/.test(label)) return isoDay();
  if (type === "month") return isoDay().slice(0, 7);
  if (type === "checkbox") return false;
  if (!Array.isArray(type) || label === "调入门店") return "";
  return type.includes(stores[state.store]) ? stores[state.store] : type[0];
}

function editableFields(spec) {
  return spec.fields.filter(field => {
    const label = labelOf(field);
    return !(label === "状态" && (spec.effects || spec.manageStaff || spec.transitions)) &&
      !(spec.derived === "resource" && label === "剩余量") && !(spec.derived === "cost" && label === "期末成本");
  });
}

function recordEditor(spec, old) {
  const first = labelOf(spec.fields[0]);
  const editFields = editableFields(spec);
  modal(old ? "编辑记录" : spec.create, '<div class="module-form-grid">' + editFields.map((field, index) => {
    const label = labelOf(field);
    const needsStockField = spec.effects && ["商品编号", "仓库/门店", "调出门店", "调入门店", "数量", "实盘数量"].includes(label);
    return control(field, old?.[label] ?? defaultRecordValue(field, spec), {
      required: index === 0 || needsStockField || spec.requiredFields?.includes(label),
    });
  }).join("") +
    '<p class="module-error" id="record-error" role="alert"></p></div>', form => {
    const change = readFields(form, editFields);
    if (!change[first]) {
      $("record-error").textContent = "请填写" + first + "。";
      return false;
    }
    if (spec.schedule && change["上班时间"] && change["下班时间"] <= change["上班时间"]) {
      $("record-error").textContent = "下班时间应晚于上班时间。";
      return false;
    }
    if (spec.effects && change["调出门店"] === change["调入门店"] && change["调入门店"]) {
      $("record-error").textContent = "请选择不同的调出门店和调入门店。";
      return false;
    }
    const missingStatus = spec.fields.find(field => labelOf(field) === "状态");
    const row = { id: old?.id || newId(), ...old, ...change };
    if (missingStatus && !row["状态"]) row["状态"] = defaultRecordValue(missingStatus, spec);
    putRecord(active.id, row, selectedTab);
    writeAudit((old ? "更新" : "新增") + active.name + "记录");
    if (!save()) return false;
    render(); notify("记录已保存");
  });
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false, closed = false;
  const pushCell = () => { row.push(cell); cell = ""; closed = false; };
  const pushRow = () => { pushCell(); if (row.some(value => value.trim())) rows.push(row); row = []; };
  text = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') { cell += '"'; index++; }
      else { quoted = false; closed = true; }
    } else if (char === ",") pushCell();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      pushRow();
    } else if (char === '"' && !cell && !closed) quoted = true;
    else if (char === '"' || closed) throw new Error("CSV 引号格式有误，请使用模板重新保存。");
    else cell += char;
  }
  if (quoted) throw new Error("CSV 中有未闭合的引号。");
  pushRow();
  return rows;
}

function csvRecords(spec, text) {
  const [rawHeader, ...rows] = parseCsv(text);
  if (!rawHeader || !rows.length) throw new Error("请选择包含表头和数据行的 CSV。");
  if (rows.length > 1000) throw new Error("每次最多可导入 1000 条记录。");
  const header = rawHeader.map(value => value.trim());
  const column = new Map(header.map((label, i) => [label, i]));
  const fields = editableFields(spec);
  const required = [labelOf(fields[0]), ...(spec.effects ? ["仓库/门店", "数量"] : [])];
  if (column.size !== header.length || required.some(label => !column.has(label)) || header.some(label => !fields.some(field => labelOf(field) === label))) {
    throw new Error("CSV 表头与模板不符，请核对列名及必填字段。");
  }
  return rows.map((values, index) => {
    const error = label => { throw new Error("第 " + (index + 2) + " 行的" + label + "无效。"); };
    if (values.length !== header.length) error("列数");
    const row = { id: newId() };
    for (const field of spec.fields) {
      const label = labelOf(field), type = typeOf(field);
      const value = values[column.get(label)]?.trim();
      if (!value) {
        if (required.includes(label)) error(label);
        row[label] = defaultRecordValue(field, spec);
      } else if (["money", "number"].includes(type)) {
        const number = Number(value);
        if (!Number.isFinite(number) || (label === "数量" && (!Number.isSafeInteger(number) || number <= 0)) ||
            (label === "到店次数" && (!Number.isSafeInteger(number) || number < 0)) ||
            (type === "money" && (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(value) || !Number.isSafeInteger(Math.round(number * 100))))) error(label);
        row[label] = number;
      } else if (type === "checkbox") {
        if (!["true", "false", "1", "0", "开启", "关闭", "是", "否"].includes(value)) error(label);
        row[label] = ["true", "1", "开启", "是"].includes(value);
      } else {
        if (Array.isArray(type) && !type.includes(value)) error(label);
        if (type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) error(label);
        row[label] = value;
      }
    }
    return row;
  });
}

function importCsv(spec) {
  const id = active.id, tab = selectedTab;
  modal("导入 CSV", '<p>使用本页模板填写记录并保存为 UTF-8 CSV。导入前会验证整个文件。</p><label class="module-field"><span>CSV 文件</span><input type="file" name="csv" accept=".csv,text/csv" required></label><p id="record-error" class="module-error" role="alert"></p>',
    async data => {
      const file = data.get("csv");
      const error = $("record-error");
      let records;
      try {
        if (!file?.size || file.size > 1024 * 1024) throw new Error("请选择不超过 1 MB 的非空 CSV 文件。");
        records = csvRecords(spec, await file.text());
      } catch (failure) {
        error.textContent = failure.message;
        return false;
      }
      if (!error.isConnected || !$("dialog").open) return false;
      const key = recordKey(id, tab);
      state.records[key] = [...records, ...rows(key)];
      writeAudit("导入" + active.name + " " + records.length + " 条记录");
      if (!save()) return false;
      moduleFilters = {}; pageNumber = 1;
      render(); notify("已导入 " + records.length + " 条记录");
    });
}

function previewBooking() {
  const spec = moduleView();
  const settings = readFields(new FormData($("module-settings")), spec.fields);
  if (!settings["开放线上预约"]) return notify("请先开启线上预约");
  const fields = moduleView("0:项目预约", "").fields.slice(0, 4);
  const today = isoDay();
  modal("预览预约表单", '<p>' + h(settings["预约提示"]) + '</p><div class="module-form-grid">' + fields.map(field =>
    control(field, typeOf(field) === "date" ? today : "", { required: true })).join("") +
    '<p id="record-error" class="module-error" role="alert"></p></div>', data => {
    const value = readFields(data, fields);
    const offset = (Date.parse(value["日期"]) - Date.parse(today)) / 86400000;
    if (!value["客户姓名"] || !value["项目"] || offset < 0 || offset > Math.max(0, numeric(settings["可预约天数"]))) {
      $("record-error").textContent = "请填写姓名、项目和可预约范围内的日期。";
      return false;
    }
    putRecord("0:项目预约", { id: newId(), ...value, "所属门店": settings["所属门店"] || stores[state.store], "状态": "已预约" });
    writeAudit("通过预约表单新增预约");
    if (!save()) return false;
    notify("预约已生成，可在项目预约中查看");
  });
}

function showRecord(spec, row) {
  modal("记录详情", '<dl class="module-detail">' + spec.fields.map(field => '<div><dt>' + h(labelOf(field)) + '</dt><dd>' + h(displayValue(row[labelOf(field)], field)) + '</dd></div>').join("") + '</dl>');
}

function transitionRecords(spec, selected, nextStatus) {
  const changes = selected.map(row => {
    const changed = { ...row, "状态": nextStatus };
    if (nextStatus === "离职") changed["离职时间"] = isoDay();
    if (nextStatus === "在职") changed["离职时间"] = "";
    if (nextStatus === "已领取") changed["当前寄存数量"] = 0;
    return changed;
  });
  putRecords(spec.source || active.id, changes, spec.source ? "" : selectedTab);
  writeAudit(active.name + "更新 " + selected.length + " 条记录");
  if (!save()) return false;
  selectedRows.clear();
  render(); notify("已更新 " + selected.length + " 条记录");
}

function moduleAction(code, arg) {
  const spec = moduleView();
  const activeRows = () => currentRecords();
  switch (code) {
    case "module-tab":
      if (!Object.hasOwn(modules[active.id].views || {}, arg)) return;
      selectedTab = arg;
      moduleFilters = {}; selectedRows.clear(); sortKey = ""; pageNumber = 1;
      render();
      return $("main").querySelector('[role="tab"][aria-selected="true"]')?.focus();
    case "module-reset":
      moduleFilters = {}; selectedRows.clear(); sortKey = ""; pageNumber = 1;
      return render();
    case "module-date":
      moduleFilters["日期"] = arg; pageNumber = 1;
      return render();
    case "module-appointment-status":
      if (!spec.appointment || spec.readOnly) return;
      moduleFilters["状态"] = arg; pageNumber = 1;
      return render();
    case "module-sort":
      if (sortKey === arg) sortOrder *= -1;
      else { sortKey = arg; sortOrder = 1; }
      pageNumber = 1;
      return render();
    case "module-export":
      return exportCsv(matchingRecords(spec), active.name + (selectedTab ? "-" + selectedTab : ""), spec.fields.map(labelOf));
    case "module-template":
      if (spec.importable) return exportCsv([], active.name + "-导入模板", editableFields(spec).map(labelOf));
      return;
    case "module-import":
      if (spec.importable) return importCsv(spec);
      return;
    case "module-booking-preview":
      if (spec.bookingPreview) return previewBooking();
      return;
    case "module-create":
      if (spec.create && !spec.readOnly) return recordEditor(spec);
      return;
    case "module-bulk": {
      if (!spec.auditStaff || !["在职", "已拒绝"].includes(arg)) return;
      const pending = activeRows().filter(row => selectedRows.has(row.id) && row["状态"] === "待审核");
      if (!pending.length) return notify("请先选择待审核记录");
      return transitionRecords(spec, pending, arg);
    }
  }
  const row = activeRows().find(record => record.id === arg);
  if (!row) return;
  if (code === "module-detail") return showRecord(spec, row);
  if (code === "module-edit" && !spec.readOnly && !(spec.effects && row["状态"] === "已确认")) return recordEditor(spec, row);
  if (code === "module-cancel-booking" && spec.appointment && !spec.readOnly && row["状态"] === "已预约") {
    return modal("取消预约", '<p>确认取消 ' + h(row["客户姓名"]) + ' 的预约？取消后仍可在「已取消」中查看记录。</p>', () => {
      const latest = activeRows().find(record => record.id === row.id);
      if (latest?.["状态"] === "已预约") return transitionRecords(spec, [latest], "已取消");
    });
  }
  if (code === "module-reject" && spec.auditStaff && row["状态"] === "待审核") return transitionRecords(spec, [row], "已拒绝");
  if (code === "module-sms" && spec.sms) {
    const receivers = currentRecords("0:客户列表", "").filter(client => client["所属门店"] === row["所属门店"] && (row["收件范围"] === "全部客户" || client["客户类型"] === row["收件范围"]));
    return modal("预览短信", '<p>预计收件人 ' + receivers.length + ' 位。此操作只生成本地预览。</p><blockquote>' + h(row["短信内容"]) + '</blockquote>', () => transitionRecords(spec, [row], "已预览"));
  }
  const transition = spec.transitions?.[row["状态"]];
  if (code !== "module-transition" || !transition) return;
  if (!spec.effects) return transitionRecords(spec, [row], transition[1]);
  return modal(transition[0], '<p>确认后会更新本地库存及单据状态。</p><p id="record-error" class="module-error" role="alert"></p>', () => {
    const error = changeStock(spec, row);
    if (error) { $("record-error").textContent = error; return false; }
    return transitionRecords(spec, [row], transition[1]);
  });
}
