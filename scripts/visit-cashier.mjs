// Keep the historic management snapshot intact. Missing or ambiguous hooks stop the build.
export function connectArrivals(js, helper, replaceOne) {
  const hooks = [
    ['const dayFormat = new Intl.DateTimeFormat("sv-SE");','const dayFormat = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"});'],
    ['const result = matchingRecords(spec, source);', `const result = matchingRecords(spec, source);
  if (active.id==="0:订单管理" && cashierVisit && moduleFilters["预约编号"]===cashierVisit.id &&
      result.length===1 && result[0].id===cashierVisitOrder()?.id) return arrivalHeading(true);`],
    ['if (!spec.effects) return transitionRecords(spec, [row], transition[1]);', `if (active.id==="0:订单管理") return confirmOrderReview(spec,row,transition[1]);
  if (!spec.effects) return transitionRecords(spec, [row], transition[1]);`],
    ['function selectedClient() {', helper + '\nfunction selectedClient() {\n' +
      '  if (cashierVisit) return currentRecords("0:客户列表", "").find(row => row.id === cashierVisit.clientId);'],
    ['const result = { ...row };', 'const result = { ...row };\n    refreshLinkedClient(sourceId, result);'],
    ['date("收银日期"), moneyStatus];', 'date("收银日期"), moneyStatus, "预约编号", note("品项明细")];'],
    ['const orderFilters = ["所属门店", "状态", "收银日期"];', 'const orderFilters = ["所属门店", "状态", "收银日期", "预约编号"];'],
    ['return button("详情", "module-detail:" + row.id) +', 'return button("详情", "module-detail:" + row.id) + orderVisitLink(row) +'],
    ['function moduleAction(code, arg) {', `function moduleAction(code, arg) {
      if(code==="module-order" && cashierVisit?.id===arg)return parent.postMessage({type:"rui-order",id:arg},"*");`],
    ['loadRoute();\nif (storageWarning)', `loadRoute();
if (active.id==="0:订单管理" && cashierVisit) {
  moduleFilters = {"预约编号":cashierVisit.id};
  render();
}
if (storageWarning)`],
    ['const draft = next.records["cashier-draft"] || [];', `const draft = Object.entries(next.records)
    .filter(([key])=>key==="cashier-draft" || /^cashier-draft:AP-\\d+$/.test(key))
    .flatMap(([,items])=>items);`],
    ['if (draft.some(item => !Number.isSafeInteger(item.cents) || item.cents <= 0 ||\n      !Number.isSafeInteger(item.quantity) || item.quantity <= 0 ||\n      !Number.isSafeInteger(item.cents * item.quantity)))', 'if (draft.some(invalidCashierDraft))'],
    ['const draft = rows("cashier-draft");', `if (cashierVisitOrder()) return arrivalHeading();
  const draft = rows(cashierDraft);`],
    ['return chooser + \'<section class="module-data reference-records">', 'return (cashierVisit ? arrivalHeading() : chooser) + \'<section class="module-data reference-records">'],
    ['function cashierAction(code, arg) {', `function cashierAction(code, arg) {
  if (cashierVisitOrder() || (cashierVisit && code === "cashier-customer")) return;
  if (cashierVisit && !selectedClient()) return notify("关联的演示用户不可用，请返回预约。");`],
    ['control("品项名称", "", { required: true })', 'control("品项名称", cashierVisit && !rows(cashierDraft).length ? cashierVisit["项目"] : "", { required: true })'],
    ['state.records["cashier-draft"] = [...rows("cashier-draft"), {', `state.records[cashierDraft] = [...rows(cashierDraft), {`],
    ['state.records["cashier-draft"] = rows("cashier-draft").filter', 'state.records[cashierDraft] = rows(cashierDraft).filter'],
    ['const items = rows("cashier-draft");', 'const items = rows(cashierDraft);'],
    ['if (!Number.isSafeInteger(total) || !Number.isSafeInteger(cumulative)) {', 'if (!validCashierAmount(total, cumulative)) {'],
    ['id, "订单编号": "YD-" + id.slice(0, 8),', 'id, ...cashierOrderInfo(items,client), "订单编号": nextOrderCode(id),'],
    ['"到店次数": numeric(client["到店次数"]) + 1,', '"到店次数": numeric(client["到店次数"]) + (client.id.startsWith("linked-") ? 0 : 1),'],
    ['state.records["cashier-draft"] = [];\n        state.cashierCustomer = ""; state.cashierCustomerId = "";', `delete state.records[cashierDraft];
        if(!cashierVisit){state.cashierCustomer = ""; state.cashierCustomerId = "";}`],
    ['writeAudit("生成演示订单");', 'writeAudit("生成演示订单" + (cashierVisit ? " · " + cashierVisit.id : ""));']
  ];
  for (const [before, after] of hooks) js = replaceOne(js,before,after);
  return js;
}
