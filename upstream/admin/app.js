"use strict";
const menus = window.RUI_MENUS;
const $ = id => document.getElementById(id);
const nodes = menus.flatMap((groups, side) => groups.flatMap(g => (g.children.length ? g.children : [g]).map(p => ({ ...p, side, id: side + ":" + p.name, group: g.name }))));
const routes = new Map(nodes.map(node => [node.id, node]));
const home = routes.get("1:工作台");
let active = home, side = home.side, opened = [home.id, "1:个人中心"];
let selectedTab = "", pageNumber = 1, perPage = 20;
const narrowScreen = globalThis.matchMedia?.("(max-width: 690px)");
const expanded = new Set();
let collapsed = narrowScreen?.matches || false, toastTimer;
const icons = {
 home:"M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6",
 heart:"M20 7c0 4-8 11-8 11S4 11 4 7c0-4 5-5 8-1 3-4 8-3 8 1Z",
 user:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8a8 8 0 0 1 16 0",
 group:"M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 8m1 2a6 6 0 0 1 4 6",
 hex:"M7 3h10l5 9-5 9H7l-5-9Zm3 4 5 10",
 building:"M4 21V7l9-4v18m0-13 7 3v10M2 21h20",
 list:"M4 4h16v16H4Zm4 5h2m3 0h4M8 13h2m3 0h4m-9 4h2m3 0h4",
 grid:"M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z",
 gear:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 4-2 2v4l-3 2-2 2H9l-2-3-3-1v-4l-2-2 2-4 3-1Z",
 calc:"M4 3h16v18H4ZM7 6h10v4H7Zm0 7h2m2 0h2m2 0h2M7 17h2m2 0h2m2 0h2",
 calendar:"M4 6h16v15H4ZM8 3v5m8-5v5M4 10h16m-12 4h2m4 0h2",
 clock:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v6l4 2",
 down:"m6 9 6 6 6-6", right:"m9 6 6 6-6 6", left:"m15 6-6 6 6 6",
 menu:"M9 6h12M9 12h12M3 18h18M6 7l-3 4 3 4",
 refresh:"M19 9a8 8 0 1 0 1 7M19 4v5h-5",
 bell:"M4 18h16l-2-3V9a6 6 0 0 0-12 0v6Zm6 3h4",
 download:"M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5",
 full:"M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",
 help:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-3-12a3 3 0 1 1 4 2.8c-1 .5-1 1.2-1 2.2m0 3h.01",
 qr:"M3 3h6v6H3Zm12 0h6v6h-6ZM3 15h6v6H3Zm12 0v6m3-6h3v3m0 3h-3",
 monitor:"M3 4h18v13H3Zm9 13v4m-5 0h10",
 cast:"M3 6h18v13h-6M3 12a7 7 0 0 1 7 7m-7-3a3 3 0 0 1 3 3m-3 1h.01",
 search:"M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm5-1.5 5 5",
 plus:"M12 4v16M4 12h16", close:"m6 6 12 12m0-12L6 18",
 chart:"M4 3v17h17M8 15l4-5 4 2 4-6",
 bag:"M4 8h16v12H4Zm4 0V5h8v3",
 tag:"M3 4h9l9 9-8 8-10-10Zm4 4h.01",
 cart:"M2 4h3l3 11h10l3-8H6m3 13h.01m8 0h.01",
 flag:"M5 21V4l6 2 6-2v10l-5 2-7-2",
 cross:"M12 3v18M3 12h18",
};
function icon(name, cls = "") {
 return '<svg class="icon '+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(icons[name] || icons.list)+'"/></svg>';
}
const family = {"工作台":"hex","个人中心":"user","企业信息":"building","人员管理":"group","基本设置":"gear","用户日志":"list","支付管理":"calc","应用中心":"grid","数据总览":"chart","收银订单":"calc","预约排控":"clock","客户管理":"user","商品库存":"bag","数据统计":"chart","营销应用":"flag","核心设置":"gear","店务工具":"grid"};
const stores = ["示例南塘店（门店）","示例江北店（门店）"];
const h = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[c]);
const button = (text, action, primary = false, ic = "") => '<button type="button" class="btn'+(primary?" primary":"")+'" data-action="'+h(action)+'">'+(ic?icon(ic)+" ":"")+h(text)+'</button>';
const tool = (label, action, name, extra = "", optional = false) => '<button class="tool'+(optional?" optional":"")+'" data-action="'+h(action)+'" aria-label="'+h(label)+'" title="'+h(label)+'">'+icon(name)+extra+'</button>';
const date = () => new Date().toLocaleDateString("zh-CN", { year:"numeric",month:"long",day:"numeric",weekday:"long" });
const rows = (id = active.id) => state.records[id] || [];
function go(id) { if (location.hash === "#"+encodeURIComponent(id)) loadRoute(); else location.hash = encodeURIComponent(id); }
let openPendingAppointments = false;
function loadRoute() {
 if ($("dialog").open) $("dialog").close();
 try { active = routes.get(decodeURIComponent(location.hash.slice(1))) || home; }
 catch { active = home; }
 side = active.side;
 if (active.group !== active.name) expanded.add(side+":"+active.group);
 if (!opened.includes(active.id)) opened.push(active.id);
 moduleFilters = openPendingAppointments && active.id === "0:项目预约" ? { "状态": "已预约" } : {};
 openPendingAppointments = false;
 selectedRows.clear(); sortKey = "";
 selectedTab = ""; pageNumber = 1;
 drawFrame();
 render();
 $("main").scrollTop = 0;
 $("tabs").querySelector?.(".tab-item.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function drawFrame() {
 document.title = active.name+" - rui";
 const labels = ["一管通", "主页"];
 $("rail").innerHTML = '<div class="rail-logo"><span class="rail-mark" aria-label="rui">rui</span></div>'+[1,0].map(n=>'<button class="'+(side===n?"active":"")+'" data-action="area:'+n+'">'+icon(n===1?"home":"heart")+labels[n]+'</button>').join("");
 $("sidebar").innerHTML = '<div class="brand">rui</div><div class="section-title">'+labels[side]+'</div><div class="menu">'+menus[side].map(g=>{
  const id = side+":"+g.name;
  const show = expanded.has(id);
  return '<button class="'+(active.id===id?"active":"")+'" data-action="'+(g.children.length?"group:":"route:")+h(id)+'" '+(g.children.length?'aria-expanded="'+show+'"':'')+'>'+icon(family[g.name])+h(g.name)+(g.children.length?icon(show?"down":"right","chev"):"")+'</button>'+
    (show?g.children.map(p=>'<button class="child '+(active.id===side+":"+p.name?"active":"")+'" data-action="route:'+side+":"+h(p.name)+'">'+icon(family[g.name])+h(p.name)+'</button>').join(""):"");
 }).join("")+'</div>';
 $("toolbar").innerHTML = '<div class="tools">'+tool("折叠菜单","collapse","menu")+button("远程协助","assistance",false,"cast")+'</div><div class="tools"><span class="desktop-demo">本地演示</span>'+tool("通知","message","bell",state.notices?'<span class="badge">99+</span>':"")+tool("下载","downloads","download","",true)+tool("全屏","full","full","",true)+tool("刷新","refresh","refresh")+tool("帮助","help","help","",true)+tool("二维码","qr","qr","",true)+tool("显示设置","display","monitor","",true)+'<button class="tool store" data-action="store"><span class="shop">'+icon("bag")+'</span>'+h(stores[state.store])+icon("down")+'</button><button class="tool account" data-action="account"><span class="mini-user"></span><span>'+h(state.profile)+'</span>'+icon("down")+'</button></div>';
 $("tabs").innerHTML = opened.map(id=>{
  const item = routes.get(id);
  return '<div class="tab-item '+(id===active.id?"active":"")+'"><button class="tab '+(id===active.id?"active":"")+'" data-action="route:'+h(id)+'">'+icon(family[item.name]||family[item.group])+h(item.name)+'</button>'+(id===home.id?"":'<button class="tab-close" aria-label="关闭'+h(item.name)+'" data-action="close-tab:'+h(id)+'">'+icon("close")+'</button>')+'</div>';
 }).join("");
 document.querySelector(".app").classList.toggle("collapsed", collapsed);
}
function renderHome() {
  const entries = [
    ["0:项目预约", "待到店预约", currentRecords("0:项目预约", "").filter(row => row["状态"] === "已预约").length],
    ["0:订单管理", "待审核订单", currentRecords("0:订单管理", "").filter(row => row["状态"] === "待审核").length],
    ["1:员工审核", "待审核员工", currentRecords("1:员工审核", "").filter(row => row["状态"] === "待审核").length],
  ];
  const shortcuts = state.shortcuts;
  const activity = rows("1:操作日志").slice(0, 5);
  $("main").innerHTML = '<article class="module-page"><header class="module-heading"><h1>工作台</h1><p>' + h(date()) + ' · ' + h(stores[state.store]) + '</p></header>' +
    '<section class="module-data"><div class="module-data-heading"><h2>待处理</h2></div><div class="work-queue">' + entries.map(([id, label, count]) =>
      '<button data-action="' + (id === "0:项目预约" ? "pending-appointments" : "route:" + h(id)) + '"><span>' + h(label) + '</span><strong>' + count + '</strong>' + icon("right") + '</button>').join("") + '</div></section>' +
    '<section class="module-data"><div class="module-data-heading"><h2>快捷入口</h2>' + button("设置快捷入口", "shortcuts") + '</div><div class="work-shortcuts">' +
    (shortcuts.map(id => button(routes.get(id)?.name || id, "route:" + id)).join("") || '还没有快捷入口。') + '</div></section>' +
    '<section class="module-data"><div class="module-data-heading"><h2>最近操作</h2>' + button("查看操作日志", "route:1:操作日志") + '</div>' +
    (activity.length ? '<ul class="work-activity">' + activity.map(row => '<li><span>' + h(row["日志内容"]) + '</span><time>' + h(row["日志日期"]) + '</time></li>').join("") + '</ul>' :
    '<div class="module-empty">本地新增、修改及导出记录会显示在这里。</div>') + '</section></article>';
}
function notify(message) { $("toast").textContent=message; clearTimeout(toastTimer); toastTimer=setTimeout(()=>$("toast").textContent="",2700); }
function modal(title,body,onSave=null) {
 const d=$("dialog");
 d.innerHTML='<form id="modal-form"><div class="dialog-title"><span id="dialog-heading">'+h(title)+'</span><button type="button" aria-label="关闭" class="icon-button" data-action="dismiss">'+icon("close")+'</button></div><div class="dialog-body">'+body+'</div><p class="module-error" id="save-error" role="alert"></p><div class="dialog-footer">'+button("取消","dismiss")+(onSave?'<button class="btn primary" type="submit">确定</button>':button("确定","dismiss",true))+'</div></form>';
 $("modal-form").onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget, submit=form.querySelector('[type="submit"]');
  if (!onSave || !submit || submit.disabled) return;
  submit.disabled=true;
  try {
   if (await onSave(new FormData(form)) !== false && d.open && form.isConnected) d.close();
  } catch {
   notify("操作失败，请重试");
  } finally {
   submit.disabled=false;
  }
 };
 if(!d.open)d.showModal();
}
function selectedClient() {
  if (!state.cashierCustomerId && !state.cashierCustomer) return;
  const clients = currentRecords("0:客户列表", "");
  if (state.cashierCustomerId) return clients.find(row => row.id === state.cashierCustomerId);
  const matches = clients.filter(row => row["客户姓名"] === state.cashierCustomer);
  return matches.length === 1 ? matches[0] : undefined;
}
const draftTotal = items => items.reduce((sum, row) => sum + row.cents * row.quantity, 0);

function renderCashier() {
  const draft = rows("cashier-draft");
  const total = draftTotal(draft);
  const client = selectedClient();
  const customer = client
    ? '<strong class="cashier-customer-name">' + h(client["客户姓名"]) + '</strong>'
    : '<span class="cashier-customer-name">请选择客户</span>';
  const chooser = '<form id="cashier-search" class="module-filters">' +
    control("客户搜索", "", { placeholder: "可搜索客户姓名/手机号/卡号" }) +
    '<div class="module-filter-actions"><button type="submit" class="btn primary">搜索客户</button>' +
    button("选择客户", "cashier-customer") + button("新增客户", "route:0:客户列表") + '</div></form>';
  const table = draft.length ? '<div class="wrap"><table><thead><tr><th scope="col">品项名称</th><th scope="col">单价</th><th scope="col">数量</th><th scope="col">金额</th><th scope="col">操作</th></tr></thead><tbody>' +
    draft.map(line => '<tr><td>' + h(line.name) + '</td><td>' + moneyText(line.cents / 100) + '</td><td>' + line.quantity + '</td><td>' + moneyText(line.cents * line.quantity / 100) + '</td><td>' + button("移除", "cashier-remove:" + line.id) + '</td></tr>').join("") + '</tbody></table></div>' :
    '<div class="module-empty"><strong>本单还没有品项</strong><p>添加项目、商品或卡项后即可结算。</p></div>';
  return chooser + '<section class="module-data reference-records"><div class="module-data-heading"><h2>本次开单</h2><div>' + customer +
    button("添加品项", "cashier-add", false, "plus") + '</div></div>' + table + '<div class="cashier-totals"><div><span>应收金额</span><strong>' + moneyText(total / 100) + '</strong></div>' +
    button("确认结算", "cashier-checkout", true) + '</div></section>';
}

function render() {
  if (active === home) renderHome();
  else renderModule();
}

function exportCsv(list, name, columns) {
  const encode = value => {
    const text = String(value ?? "");
    const safe = typeof value === "string" && /^[\s\uFEFF]*[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = [columns, ...list.map(row => columns.map(col => row[col]))].map(row => row.map(encode).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  putRecord("1:导出日志", {
    id: newId(), "文件名称": link.download, "文件类型": "CSV", "状态": "已完成", "创建人": state.profile, "创建日期": isoDay(),
  });
  writeAudit("导出" + name);
  if (!save()) return;
  notify("已导出 " + list.length + " 条记录");
}

function cashierAction(code, arg) {
  switch (code) {
    case "cashier-customer": {
      const clients = currentRecords("0:客户列表", "");
      const term = lower(arg.trim());
      const matches = clients.filter(row => ["客户姓名", "手机号", "卡号"].some(field => lower(row[field]).includes(term)));
      if (!matches.length) return modal("选择客户", '<p>未找到匹配的客户，请检查姓名、手机号或卡号。</p>');
      const choices = matches.map(row => '<label class="cashier-choice"><input type="radio" name="customer" value="' + h(row.id) + '" required><strong>' +
        h(row["客户姓名"]) + '</strong><span>' + h(row["卡号"] || row["所属门店"]) + '</span></label>').join("");
      return modal("选择客户", choices, data => {
        const client = matches.find(row => row.id === data.get("customer"));
        if (!client) return false;
        state.cashierCustomer = client["客户姓名"];
        state.cashierCustomerId = client.id;
        if (!save()) return false;
        render();
      });
    }
    case "cashier-add":
      return modal("添加品项", '<div class="module-form-grid">' +
        control("品项名称", "", { required: true }) +
        '<label class="module-field"><span>单价</span><input class="control" type="number" name="price" min="0.01" max="999999" step="0.01" required></label>' +
        '<label class="module-field"><span>数量</span><input class="control" type="number" name="quantity" min="1" max="999" step="1" value="1" required></label></div>', data => {
          const name = data.get("品项名称").trim();
          if (!name) return false;
          state.records["cashier-draft"] = [...rows("cashier-draft"), {
            id: newId(), name, cents: Math.round(Number(data.get("price")) * 100), quantity: Number(data.get("quantity")),
          }];
          if (!save()) return false;
          render();
        });
    case "cashier-remove":
      state.records["cashier-draft"] = rows("cashier-draft").filter(row => row.id !== arg);
      if (save()) render();
      return;
    case "cashier-checkout": {
      const items = rows("cashier-draft");
      const client = selectedClient();
      if (!items.length || !client) return notify("请选择客户和品项");
      const customer = client["客户姓名"];
      const total = draftTotal(items);
      const cumulative = Math.round(numeric(client["总消费"]) * 100) + total;
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(cumulative)) {
        return notify("金额超出可结算范围。");
      }
      return modal("确认结算", '<p>' + h(customer) + ' · ' + moneyText(total / 100) + '</p><p>结算将生成本地演示订单。</p>', () => {
        const id = newId();
        putRecord("0:订单管理", {
          id, "订单编号": "YD-" + id.slice(0, 8), "客户姓名": customer, "手机号": client["手机号"], "卡号": client["卡号"],
          "所属门店": client["所属门店"] || stores[state.store], "消费门店": stores[state.store], "消费类型": "演示结算", "消费内容": items.map(row => row.name).join("、"),
          "实收金额": total / 100, "欠款金额": 0, "耗卡金额": 0, "收银日期": isoDay(), "状态": "待审核",
        });
        putRecord("0:客户列表", {
          ...client, "总消费": cumulative / 100,
          "到店次数": numeric(client["到店次数"]) + 1, "上次消费": isoDay(),
        });
        state.records["cashier-draft"] = [];
        state.cashierCustomer = ""; state.cashierCustomerId = "";
        writeAudit("生成演示订单");
        if (!save()) return false;
        render(); notify("演示订单已生成");
      });
    }
  }
}

function action(command) {
  const colon = command.indexOf(":");
  const code = colon < 0 ? command : command.slice(0, colon);
  const arg = colon < 0 ? "" : command.slice(colon + 1);
  if (code.startsWith("module-")) return moduleAction(code, arg);
  if (code.startsWith("cashier-")) return cashierAction(code, arg);
  switch (code) {
    case "area": return go(nodes.find(node => node.side === Number(arg)).id);
    case "group": expanded.has(arg) ? expanded.delete(arg) : expanded.add(arg); return drawFrame();
    case "pending-appointments": openPendingAppointments = true; return action("route:0:项目预约");
    case "route":
      if (narrowScreen?.matches) collapsed = true;
      return go(arg);
    case "collapse": collapsed = !collapsed; return drawFrame();
    case "close-tab":
      opened = opened.filter(id => id !== arg); return active.id === arg ? go(opened.at(-1)) : drawFrame();
    case "refresh": return location.reload();
    case "prev": pageNumber = Math.max(1, pageNumber - 1); return render();
    case "next": pageNumber++; return render();
    case "dismiss": return $("dialog").close();
    case "store":
      return modal("切换门店", stores.map((name, index) => '<label><input type="radio" name="store" value="' + index + '" ' + (state.store === index ? 'checked' : '') + '>' + h(name) + '</label>').join(""), data => {
        state.store = Number(data.get("store"));
        if (!save()) return false;
        drawFrame(); render(); notify("门店已切换");
      });
    case "account": return modal("账号", button("个人中心", "account-page") + button("企业信息", "company-page"));
    case "account-page": $("dialog").close(); return go("1:个人中心");
    case "company-page": $("dialog").close(); return go("1:企业信息");
    case "shortcuts":
      return modal("设置快捷入口", nodes.filter(node => node !== home).map(node =>
        '<label><input type="checkbox" name="shortcut" value="' + h(node.id) + '" ' + (state.shortcuts.includes(node.id) ? 'checked' : '') + '>' + h(node.name) + '</label>').join(""), data => {
        state.shortcuts = data.getAll("shortcut");
        if (!save()) return false;
        render(); notify("快捷入口已更新");
      });
    case "message": return modal("通知", '<div class="empty">暂无公告</div>' + button("全部已读", "read"));
    case "read":
      state.notices = 0;
      if (!save()) return;
      drawFrame(); return $("dialog").close();
    case "full":
      if (document.fullscreenElement) return document.exitFullscreen?.();
      return document.documentElement.requestFullscreen?.().catch(() => notify("当前环境不支持全屏"));
    case "downloads": return go("1:导出日志");
    case "assistance": return modal("远程协助", '<p>此功能需要配置远程协助服务。</p>');
    case "help": return modal("帮助", '<p>在左侧切换主页或一管通。演示记录保存在当前浏览器。</p>');
    case "qr": return go("0:线上预约二维码");
    case "display": return action("collapse");
  }
}

document.addEventListener("click", event => {
  const element = event.target.closest("[data-action]");
  if (element) action(element.dataset.action);
});
document.addEventListener("keydown", event => {
  const tab = event.target.closest('[role="tab"]');
  if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const tabs = [...tab.parentElement.querySelectorAll('[role="tab"]')];
  const index = tabs.indexOf(tab);
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 :
    (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  event.preventDefault();
  action(tabs[next].dataset.action);
});
document.addEventListener("submit", event => {
  const form = event.target;
  if (form.id === "module-search") {
    event.preventDefault();
    moduleFilters = Object.fromEntries(new FormData(form)); pageNumber = 1; selectedRows.clear(); render();
  }
  if (form.id === "module-settings") {
    event.preventDefault();
    const values = readFields(new FormData(form), moduleView().fields);
    state.moduleSettings ??= {};
    state.moduleSettings[recordKey(active.id, selectedTab)] = values;
    if (active.id === "1:个人中心" && values["姓名"]) state.profile = values["姓名"];
    writeAudit("保存" + active.name + "设置");
    if (!save()) return;
    drawFrame(); render(); notify("设置已保存");
  }
  if (form.id === "cashier-search") {
    event.preventDefault();
    action("cashier-customer:" + new FormData(form).get("客户搜索"));
  }
});
document.addEventListener("change", event => {
  const element = event.target;
  if (element.id === "per-page") { perPage = Number(element.value); pageNumber = 1; render(); }
  if (element.dataset.selectRow !== undefined) {
    if (element.checked) selectedRows.add(element.dataset.selectRow);
    else selectedRows.delete(element.dataset.selectRow);
    const boxes = [...$("main").querySelectorAll("[data-select-row]")];
    $("select-visible").checked = boxes.length > 0 && boxes.every(box => box.checked);
  }
  if (element.id === "select-visible") {
    for (const box of $("main").querySelectorAll("[data-select-row]")) {
      box.checked = element.checked;
      if (box.checked) selectedRows.add(box.dataset.selectRow);
      else selectedRows.delete(box.dataset.selectRow);
    }
  }
});
narrowScreen?.addEventListener("change", event => {
  collapsed = event.matches;
  drawFrame();
});
window.addEventListener("hashchange", loadRoute);
loadRoute();
if (storageWarning) notify(storageWarning);
