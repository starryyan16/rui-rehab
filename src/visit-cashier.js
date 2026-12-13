// Executed inside the local store frame. Charges always require a manually entered
// price and explicit confirmation. Each attended appointment has its own draft.
const cashierVisit = window.__RUI_FRAME__.visits.find(row =>
  row.id === window.__RUI_FRAME__.fromVisit && row["状态"] === "已到店");
const cashierDraft = cashierVisit ? "cashier-draft:" + cashierVisit.id : "cashier-draft";
function cashierVisitOrder() {
  if (!cashierVisit) return null;
  return rows("0:订单管理").find(item => item["预约编号"] === cashierVisit.id);
}
function arrivalHeading() {
  const b = cashierVisit, order = cashierVisitOrder();
  if (!b) return "";
  const title = order ? "已开单 · " + order["状态"] : "到店开单";
  const detail = order ? order["订单编号"] + " · " + moneyText(order["实收金额"]) :
    "添加品项时请核对项目并输入演示单价。";
  return '<section class="arrival-checkout"><div><span>' + h(title) + ' · ' + h(b.id) + '</span>' +
    '<h2>' + h(b["客户姓名"]) + ' · ' + h(b["项目"]) + '</h2>' +
    '<p>' + h(b["日期"]) + ' ' + h(b["时间"]) + ' · ' + h(b["产康师"]) + '</p>' +
    '<p>' + h(detail) + ' 仅作演示，不会扣款。</p></div><div class="arrival-actions">' +
    button("返回预约", "module-visit:" + b.id) +
    (order ? button("查看订单", "module-order:" + b.id, true) : "") + '</div></section>' + (order ? arrivalReceipt(order) : "");
}
function arrivalReceipt(order) {
  const lines = Array.isArray(order.lines) && order.lines.length
    ? order.lines.map(row => '<li><div><strong>' + h(row.name) + '</strong><small>' +
      h(moneyText(row.cents / 100)) + ' × ' + h(row.quantity) + '</small></div><b>' +
      h(moneyText(row.cents * row.quantity / 100)) + '</b></li>').join("")
    : '<li>' + h(order["品项明细"] || order["消费内容"]) + '</li>';
  return '<section class="arrival-receipt"><header><h2>本次明细</h2><time>' + h(order["收银日期"]) +
    '</time></header><ul>' + lines + '</ul><div><span>演示实收</span><strong>' +
    h(moneyText(order["实收金额"])) + '</strong></div></section>';
}
function refreshLinkedClient(sourceId, result) {
  if (sourceId !== "0:客户列表" || !result.id?.startsWith("linked-")) return;
  const client = window.__RUI_FRAME__.clients.find(person => person.id === result.id);
  if (client) result["到店次数"] = client["到店次数"];
}
function orderVisitLink(row) {
  if (active.id !== "0:订单管理" || !/^AP-\d+$/.test(row["预约编号"])) return "";
  return button("查看预约", "module-visit:" + row["预约编号"]);
}
function cashierOrderInfo(items, client) {
  const info = {
    clientId: client.id,
    lines: items.map(({name,cents,quantity}) => ({name,cents,quantity})),
    "品项明细": items.map(row => row.name + " × " + row.quantity + " · " + moneyText(row.cents * row.quantity / 100)).join("，")
  };
  if (cashierVisit) info["预约编号"] = cashierVisit.id;
  return info;
}
function validCashierAmount(total, cumulative) {
  return total > 0 && Number.isSafeInteger(total) && Number.isSafeInteger(cumulative);
}
function invalidCashierDraft(item) {
  return !Number.isSafeInteger(item.cents) || item.cents <= 0 || !Number.isSafeInteger(item.quantity) ||
    item.quantity <= 0 || !Number.isSafeInteger(item.cents * item.quantity);
}
