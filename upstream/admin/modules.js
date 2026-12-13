"use strict";

window.RUI_MODULES = (() => {
  const north = "示例江北店（门店）";
  const south = "示例南塘店（门店）";
  const day = "2026-11-21";
  const nov = "2026-11";
  const store = label => [label, [south, north]];
  const select = (label, ...values) => [label, values];
  const num = label => [label, "number"];
  const money = label => [label, "money"];
  const time = label => [label, "time"];
  const date = label => [label, "date"];
  const note = label => [label, "textarea"];
  const check = label => [label, "checkbox"];
  const status = (...values) => select("状态", ...values);
  const list = (fields, samples, options = {}) => ({ kind: "list", fields, samples, ...options });
  const read = (fields, samples, options = {}) => list(fields, samples, { readOnly: true, ...options });
  const form = (fields, values, options = {}) => ({ kind: "form", fields, values, ...options });
  const tabs = views => ({ views });
  const moneyStatus = status("待审核", "已审核", "已退款");
  const enabled = status("启用", "停用");
  const staff = ["员工姓名", ["手机", "tel"], store("所属门店"), select("角色", "店长", "产康师", "前台"), "职位", select("微信通知", "未绑定", "演示绑定"), status("在职", "待审核", "已拒绝", "离职"), date("申请时间"), date("离职时间")];
  const staffData = [
    ["演示员工甲", "00000000001", south, "店长", "门店负责人", "未绑定", "在职", day],
    ["演示员工乙", "00000000002", north, "产康师", "产康师", "未绑定", "在职", day],
    ["演示员工丙", "00000000003", south, "前台", "前台接待", "未绑定", "待审核", day],
    ["演示员工丁", "00000000004", north, "产康师", "产康师", "未绑定", "离职", day, day],
  ];
  const staffActions = { "在职": ["办理离职", "离职"], "待审核": ["审核通过", "在职"], "离职": ["恢复在职", "在职"] };
  const customer = ["客户姓名", ["手机号", "tel"], "卡号", store("所属门店"), select("客户类型", "新客", "会员"), "来源渠道", date("生日"), "专属顾问", "产康师", money("总消费"), num("到店次数"), date("上次消费"), note("备注")];
  const goods = ["商品编号", "商品名称", store("仓库/门店"), select("商品分类", "护理用品", "日常用品"), "品牌", "单位", num("库存数量"), num("预警值"), money("商品价格"), date("临期时间")];
  const item = ["商品编号", "商品名称", store("仓库/门店"), num("数量"), date("制单日期"), status("草稿", "已确认"), note("备注")];
  const order = ["订单编号", "客户姓名", "手机号", "卡号", store("所属门店"), store("消费门店"), "消费内容", "消费类型", money("实收金额"), money("欠款金额"), money("耗卡金额"), date("收银日期"), moneyStatus];
  const booking = [
    "客户姓名", date("日期"), time("时间"),
    select("项目", "到店康复评估", ...window.RUI_APPOINTMENT_PROJECTS),
    ["手机号", "tel"], "产康师", store("所属门店"), status("已预约", "已到店", "已取消"), note("备注"),
  ];
  const option = (label, filters = []) => ({ create: label, filters });
  const stockFilters = ["仓库/门店", "商品分类"];
  const orderFilters = ["所属门店", "状态", "收银日期"];
  const pending = { "草稿": ["确认单据", "已确认"] };
  const sampleGoods = [
    ["G-101", "演示护理巾", south, "护理用品", "rui 示例", "包", 37, 10, 28, "2027-06-30"],
    ["G-102", "演示清洁棉", north, "日常用品", "rui 示例", "盒", 8, 10, 19.9, "2027-08-31"],
    ["G-101", "演示护理巾", north, "护理用品", "rui 示例", "包", 12, 10, 28, "2027-06-30"],
  ];
  const inventory = list(goods, sampleGoods, option("添加库存商品", stockFilters));
  const outgoing = list(item, [["G-101", "演示护理巾", south, 2, day, "草稿", "日常领用"]], {
    ...option("新建出库单", ["仓库/门店", "状态", "制单日期"]), effects: "out", transitions: pending,
  });
  const stocktake = list([...item.slice(0, 3), num("实盘数量"), ...item.slice(4)], [
    ["G-101", "演示护理巾", south, 36, day, "草稿", "月末盘点"],
  ], { ...option("新建库存盘点单", ["仓库/门店", "状态", "制单日期"]), effects: "count", transitions: pending });
  const report = (fields, samples, options = {}) => read(fields, samples, {
    report: true, filters: fields.some(field => field[0] === "门店") ? ["门店"] : [], ...options,
  });
  const metric = (label, value, subject = south, dimension = "门店") => report([dimension, ["月份", "month"], num(label)], [
    [subject, nov, value], [dimension === "门店" ? north : "示例分组乙", nov, Math.round(value * 0.64)],
  ], { filters: ["月份"] });
  const target = (label, dimension) => list([dimension, ["月份", "month"], num("目标值"), num("当前完成"), note("备注")], [
    [dimension === "门店" ? south : "演示员工甲", nov, label.includes("业绩") ? 12000 : 50, label.includes("业绩") ? 8600 : 32, "月度目标"],
  ], option("设置目标", ["月份"]));
  const catalogItem = (label, price) => list([label + "名称", "分类", store("适用门店"), money("销售价"), enabled, note("说明")], [
    ["演示" + label, "标准", south, price, "启用", "用于本地业务流程"],
  ], option("添加" + label, ["适用门店", "状态"]));
  const bonus = (label, rate) => list([label + "名称", store("适用门店"), num("提成比例（%）"), money("固定奖金"), enabled], [
    ["演示" + label, south, rate, 10, "启用"],
  ], option("添加规则", ["适用门店", "状态"]));
  const personal = form(["姓名", ["手机", "tel"], select("性别", "未填写", "女", "男"), note("个人简介")], [
    "演示管理员", "00000000000", "未填写", "负责门店运营和系统配置。",
  ]);
  const audit = read(["日志类型", "日志内容", "操作IP", "门店", "应用", "员工", "账号", date("日志日期")], [
    ["操作", "更新示例商品库存", "192.0.2.10", south, "一管通", "演示员工甲", "demo-admin", day],
  ], { filters: ["应用", "员工", "日志类型", "日志日期"], audit: true });
  const transfer = list(["商品编号", "商品名称", store("调出门店"), store("调入门店"), num("数量"), date("申请日期"), status("草稿", "已确认"), note("备注")], [
    ["G-101", "演示护理巾", south, north, 3, day, "草稿", "门店补货"],
  ], { ...option("新建调拨单", ["状态", "调出门店", "调入门店"]), effects: "transfer", transitions: pending });
  const reserve = { ...list(booking, [
    ["演示客户甲", day, "10:30", "到店康复评估", "00000000011", "演示员工乙", north, "已预约", "首次到店"],
    ["演示客户乙", day, "14:00", "综合产后康复", "00000000012", "演示员工甲", south, "已到店", ""],
  ], {
    ...option("新增预约", ["日期", "所属门店", "项目", "状态"]),
    placeholder: "搜索客户姓名、手机号或项目",
    requiredFields: ["日期", "时间", "项目"],
    transitions: { "已预约": ["确认到店", "已到店"] },
  }), schedule: true, appointment: true };

  return {
    "0:数据总览": {
      ...report(["门店", ["月份", "month"], money("实收业绩"), num("服务客户"), num("预约人次"), num("订单数")], [
        [south, nov, 3200, 18, 20, 24], [north, nov, 2460, 15, 17, 19],
      ], { filters: ["门店", "月份"] }), overview: true,
    },
    "0:收银开单": { kind: "cashier" },
    "0:订单管理": list(order, [
      ["YD-1021", "演示客户甲", "00000000011", "K-101", south, south, "产后评估", "项目", 199, 0, 0, day, "待审核"],
      ["YD-1022", "演示客户乙", "00000000012", "K-102", north, north, "舒缓护理", "项目", 268, 0, 0, day, "已审核"],
    ], { filters: orderFilters, transitions: { "待审核": ["审核订单", "已审核"] }, readOnly: true }),
    "0:历史订单": read(order, [["YD-0908", "演示客户乙", "00000000012", "K-102", north, north, "护理体验", "项目", 128, 0, 0, "2026-10-08", "已审核"]], { filters: orderFilters }),
    "0:项目预约": reserve,
    "0:员工排班": { ...list(["员工姓名", date("日期"), time("上班时间"), time("下班时间"), store("所属门店"), select("班次", "早班", "中班", "晚班", "休息"), note("备注")], [
      ["演示员工甲", day, "09:00", "17:30", south, "早班"],
      ["演示员工乙", day, "11:30", "20:00", north, "晚班"],
    ], option("新增排班", ["日期", "所属门店", "班次"])), schedule: true },
    "0:线上预约二维码": form([store("所属门店"), check("开放线上预约"), num("可预约天数"), note("预约提示")], [south, true, 14, "请选择项目和到店时间。"], { service: "可预览并提交本地预约。对外预约链接和二维码需要接入线上预约服务。", bookingPreview: true }),
    "0:客户列表": list(customer, [
      ["演示客户甲", "00000000011", "K-101", south, "会员", "门店咨询", "1994-02-18", "演示员工甲", "演示员工乙", 199, 1, day],
      ["演示客户乙", "00000000012", "K-102", north, "新客", "员工介绍", "1997-07-08", "演示员工乙", "演示员工甲", 268, 1, day],
    ], { ...option("添加客户", ["所属门店", "客户类型", "来源渠道"]), placeholder: "输入客户姓名/手机号/卡号", importable: true }),
    "0:精准筛选": read(customer, [], { source: "0:客户列表", filters: ["所属门店", "客户类型", "来源渠道", "专属顾问", "产康师"], threshold: "总消费" }),
    "0:业务跟踪": tabs({
      "预约客户": { ...reserve, source: "0:项目预约", readOnly: true, transitions: undefined },
      "生日提醒": read(["客户姓名", "手机号", "生日", "所属门店", "客户类型", "专属顾问"], [], { source: "0:客户列表", filters: ["所属门店", "客户类型"] }),
      "待办提醒": list(["提醒标题", "客户姓名", "提醒人员", date("提醒日期"), status("待处理", "已完成"), note("提醒内容")], [
        ["首次到店回访", "演示客户甲", "演示员工甲", day, "待处理", "确认下次到店时间"],
      ], { ...option("新增提醒", ["状态", "提醒日期"]), transitions: { "待处理": ["标记完成", "已完成"] } }),
      "服务跟进": list(["服务项目", "客户姓名", num("已服务次数"), date("上次服务日期"), date("下次服务日期"), "产康师"], [
        ["舒缓护理", "演示客户乙", 1, day, "2026-11-28", "演示员工乙"],
      ], option("添加跟进", ["产康师", "下次服务日期"])),
    }),
    "0:转店记录": list(["客户姓名", "手机号", "卡号", store("转出门店"), store("转入门店"), money("转店时余额"), date("转店日期"), "卡项", note("转店原因")], [
      ["演示客户甲", "00000000011", "K-101", north, south, 300, day, "护理套餐", "更换常用门店"],
    ], option("登记转店", ["转出门店", "转入门店", "转店日期"])),
    "0:商品总览": { ...read(goods, [], { source: "0:库存管理", filters: stockFilters, report: true }), threshold: "库存数量", lowStock: true },
    "0:库存管理": tabs({
      "总库存查询": { ...inventory, lowStock: true },
      "期末期初库存查询": report(["商品编号", "商品名称", store("仓库/门店"), ["月份", "month"], num("期初数量"), num("入库数量"), num("出库数量"), num("期末数量")], [
        ["G-101", "演示护理巾", south, nov, 33, 12, 8, 37],
        ["G-102", "演示清洁棉", north, nov, 10, 0, 2, 8],
      ], { filters: ["仓库/门店", "月份"] }),
    }),
    "0:商品入库": list(item, [["G-101", "演示护理巾", south, 8, day, "草稿", "门店补货"]], {
      ...option("新建入库单", ["仓库/门店", "状态", "制单日期"]), effects: "in", transitions: pending, importable: true,
    }),
    "0:商品出库": tabs({
      "出库单": outgoing,
      "出库明细": read(item, [], { source: "0:商品出库", filters: ["仓库/门店", "状态", "制单日期"] }),
    }),
    "0:调拨管理": transfer,
    "0:库存盘点": tabs({
      "盘点明细": stocktake,
      "盘点单": read(stocktake.fields, [], { source: "0:库存盘点", filters: ["仓库/门店", "状态", "制单日期"] }),
    }),
    "0:商品寄存": list(["会员姓名", "寄存商品", store("寄存门店"), num("当前寄存数量"), "商品单位", num("累计寄存数量"), date("首次寄存日期"), "操作人", status("寄存中", "已领取")], [
      ["演示客户甲", "演示护理巾", south, 2, "包", 2, day, "演示员工甲", "寄存中"],
    ], { ...option("登记寄存", ["寄存门店", "状态"]), transitions: { "寄存中": ["登记领取", "已领取"] } }),
    "0:成本核算": list(["商品名称", store("仓库/门店"), ["月份", "month"], num("期初数量"), num("入库数量"), num("出库数量"), num("期末数量"), money("单位成本"), money("期末成本"), note("调整原因")], [
      ["演示护理巾", south, nov, 33, 12, 8, 37, 16, 592, "月度成本结转"],
    ], { ...option("调整成本", ["仓库/门店", "月份"]), report: true, derived: "cost" }),
    "0:基础设置": form([check("启用库存预警"), num("默认预警数量"), num("临期预警天数"), check("出库前确认"), select("库存成本方式", "移动加权平均", "月末加权平均")], [true, 10, 30, true, "移动加权平均"]),
    "0:经营数据": tabs({
      "数据总览": report([store("门店"), ["月份", "month"], money("实收业绩"), money("耗卡金额"), num("订单数"), num("到店人次")], [
        [south, nov, 3200, 1500, 24, 21], [north, nov, 2460, 1240, 19, 17],
      ], { filters: ["门店", "月份"] }),
      "经营分析": metric("到店人次", 21),
      "对比分析": report([store("门店"), ["月份", "month"], money("本期实收"), money("上期实收"), num("变化率（%）")], [
        [south, nov, 3200, 2800, 14.3], [north, nov, 2460, 2380, 3.4],
      ], { filters: ["门店", "月份"] }),
      "财务分析": report([store("门店"), ["月份", "month"], money("营业收入"), money("营业支出"), money("净额")], [[south, nov, 3200, 1200, 2000]], { filters: ["门店", "月份"] }),
      "聚合分析": metric("累计订单数", 43, "全部门店", "经营分组"),
    }),
    "0:会员数据": tabs({
      "来源分析": metric("新客数量", 18, "门店咨询", "来源渠道"),
      "客户进店分析": metric("到店人次", 38),
      "客户数据分析": metric("有效会员数", 32),
      "客户储值卡分析": metric("储值卡金额", 1300, "演示储值卡", "卡种"),
      "客户余额分析": metric("剩余余额", 390, "会员", "客户类型"),
    }),
    "0:员工数据": tabs({
      "员工数据分析": metric("服务人次", 24, "演示员工甲", "员工姓名"),
      "员工业绩与提成": report(["员工姓名", ["月份", "month"], money("实收业绩"), money("耗卡业绩"), money("提成")], [["演示员工甲", nov, 3200, 1500, 320]], { filters: ["月份"] }),
      "在职分析": metric("在职人数", 8),
      "满意度统计": report(["员工姓名", ["月份", "month"], num("评价数"), num("平均评分")], [["演示员工乙", nov, 16, 4.8]], { filters: ["月份"] }),
    }),
    "0:品项数据": tabs({
      "项目分析": metric("项目服务人次", 38, "演示评估项目", "项目名称"),
      "商品分析": metric("商品销量", 19, "演示护理巾", "商品名称"),
      "卡分析": metric("发卡数", 12, "演示储值卡", "卡种"),
      "爆单销售分析": metric("活动成交数", 21, "演示新客活动", "活动"),
      "项目服务": metric("已服务次数", 43, "演示舒缓护理", "服务项目"),
      "品项总分析": metric("实收业绩", 5660, "项目", "品项类型"),
      "品项盘点": metric("可售品项数", 16, "护理", "品项类别"),
      "耗卡分析": metric("耗卡金额", 840, "演示套餐次卡", "卡项名称"),
      "跨店套餐次卡记录": report(["客户姓名", "卡项", store("售卡门店"), store("核销门店"), num("核销次数"), date("核销日期")], [
        ["演示客户甲", "演示套餐次卡", south, north, 1, day],
      ], { filters: ["售卡门店", "核销门店", "核销日期"] }),
    }),
    "0:目标管理": tabs({
      "门店业绩目标": target("门店业绩", "门店"), "门店耗卡目标": target("门店耗卡", "门店"),
      "门店客流目标": target("门店客流", "门店"), "门店客次目标": target("门店客次", "门店"),
      "门店客数目标": target("门店客数", "门店"), "门店项目数目标": target("门店项目数", "门店"),
      "员工业绩目标": target("员工业绩", "员工姓名"), "员工耗卡目标": target("员工耗卡", "员工姓名"),
      "员工客流目标": target("员工客流", "员工姓名"), "员工客次目标": target("员工客次", "员工姓名"),
      "员工客数目标": target("员工客数", "员工姓名"),
    }),
    "0:短信营销": {
      ...list(["任务名称", store("所属门店"), select("收件范围", "全部客户", "新客", "会员"), select("短信模板", "到店提醒", "回访邀约"), note("短信内容"), status("草稿", "已预览")], [
        ["示例到店提醒", south, "会员", "到店提醒", "您好，您的门店预约即将开始。", "草稿"],
      ], option("新建短信草稿", ["所属门店", "状态"])), sms: true,
    },
    "0:品项设置": tabs({
      "项目": catalogItem("项目", 199), "商品": catalogItem("商品", 28), "套餐次卡": catalogItem("套餐次卡", 980),
      "储值卡": catalogItem("储值卡", 1000), "优惠券": catalogItem("优惠券", 50),
      "类别设置": list(["类别名称", select("类别类型", "项目", "商品", "卡项"), num("排序"), enabled], [
        ["护理项目", "项目", 1, "启用"],
      ], option("添加类别", ["类别类型", "状态"])),
      "品牌/供应商/商品单位设置": list(["名称", select("资料类型", "品牌", "供应商", "商品单位"), note("说明"), enabled], [
        ["rui 示例", "品牌", "演示商品品牌", "启用"],
      ], option("添加资料", ["资料类型", "状态"])),
      "总部仓库": list(["仓库名称", "仓库编号", "负责人", enabled, note("地址")], [
        ["示例总部仓库", "WH-01", "演示员工甲", "启用", "示例园区 1 号"],
      ], option("添加仓库", ["状态"])),
    }),
    "0:系统设置": tabs({
      "支付设置": list(["支付方式名称", "来源", enabled, num("排序")], [["现金", "门店收银", "启用", 1], ["演示扫码", "模拟支付", "启用", 2]], option("添加支付方式", ["状态"])),
      "预约设置": form([check("开启预约"), num("提前预约天数"), num("单次预约分钟"), check("预约冲突提醒")], [true, 14, 30, true]),
      "收银设置": form([check("结算前确认金额"), check("允许备注"), num("小票份数"), note("小票结尾")], [true, true, 1, "感谢到店"]),
      "客户设置": form([check("新客录入校验手机号"), check("启用生日提醒"), num("回访间隔天数")], [true, true, 7]),
      "标签管理": list(["标签名称", "标签分组", enabled], [["首次到店", "客户", "启用"]], option("添加标签", ["标签分组", "状态"])),
      "自定义名称": form(["客户称呼", "员工称呼", "门店称呼", "服务品项称呼"], ["客户", "员工", "门店", "项目"]),
      "护理档案模板": list(["模板名称", "适用项目", note("档案字段"), enabled], [["基础护理档案", "护理", "评估记录、服务计划、回访", "启用"]], option("添加模板", ["状态"])),
      "自定义数据": list(["数据名称", "用途", num("排序"), enabled], [["重点回访", "业务跟踪", 1, "启用"]], option("添加数据项", ["状态"])),
      "自定义字段": list(["字段名称", select("字段类型", "文本", "数字", "日期"), check("必填"), enabled], [["客户偏好", "文本", false, "启用"]], option("添加字段", ["字段类型", "状态"])),
      "企业微信消息模板": list(["模板名称", "触发事件", note("模板内容"), enabled], [["到店提醒", "预约前", "请按预约时间到店。", "启用"]], { ...option("添加模板", ["状态"]), service: "模板保存在本地，实际通知由企业微信服务发送。" }),
    }),
    "0:提成设置": tabs({
      "项目奖金/手工费": bonus("项目", 10), "商品奖金": bonus("商品", 5), "套餐次卡奖金": bonus("套餐次卡", 8),
      "储值卡奖金": bonus("储值卡", 3), "优惠券奖金": bonus("优惠券", 2),
      "阶梯提成": list(["规则名称", money("起算业绩"), num("提成比例（%）"), store("适用门店"), enabled], [["月度业绩阶梯", 5000, 12, south, "启用"]], option("添加阶梯", ["适用门店", "状态"])),
    }),
    "0:核销绑定": list(["活动名称", store("绑定门店"), "绑定品项", select("品项类型", "项目", "商品", "套餐次卡"), date("核销开始日期"), date("核销结束日期"), enabled, note("备注信息")], [
      ["演示新客活动", south, "演示评估项目", "项目", day, "2026-12-21", "启用"],
    ], { ...option("添加绑定", ["绑定门店", "状态"]), service: "在本地配置活动和核销规则。" }),
    "0:收支管理": list(["收支名称", select("收支类型", "收入", "支出"), "收支类别", money("金额"), date("交易日期"), "报账人", status("待审核", "已通过", "已驳回"), note("描述")], [
      ["演示耗材采购", "支出", "采购", 280, day, "演示员工甲", "待审核", "门店配货"],
      ["演示服务收入", "收入", "项目", 199, day, "演示员工乙", "已通过", "护理服务"],
    ], { ...option("增加收支", ["收支类型", "交易日期", "报账人", "状态"]), report: true, transitions: { "待审核": ["通过审核", "已通过"] } }),

    "1:个人中心": tabs({
      "基本信息": personal,
      "加入企业": form(["企业名称", "邀请码", note("申请说明")], ["", "", ""], { service: "本地记录加入申请。正式企业成员资格由管理员审批。" }),
      "创建企业": form(["企业名称", "企业行业", "所在地区"], ["", "健康服务", ""], { service: "企业草稿保存在本地。" }),
      "我的企业": read(["企业名称", "角色", "所属门店", "状态"], [["rui 演示企业", "管理员", south, "正常"]], { filters: ["状态"] }),
      "登录日志": read([date("登录日期"), "设备", "浏览器", "操作IP", "状态"], [[day, "桌面", "Chrome", "192.0.2.10", "成功"]], { filters: ["登录日期", "状态"] }),
    }),
    "1:企业信息": form(["企业名称", "企业行业", "所在地区", ["企业邮箱", "email"], "负责人姓名", ["负责人手机", "tel"]], [
      "rui 演示企业", "健康服务", "示例市", "ops@example.test", "演示管理员", "00000000000",
    ]),
    "1:员工管理": list(staff, staffData, { ...option("新增员工", ["所属门店", "角色", "职位"]), matchStatus: "在职", transitions: staffActions, manageStaff: true, importable: true }),
    "1:员工审核": list(staff, [], { source: "1:员工管理", filters: ["所属门店", "状态", "申请时间"], matchStatus: ["待审核", "已拒绝"], readOnly: true, transitions: staffActions, auditStaff: true }),
    "1:离职员工": list(staff, [], { source: "1:员工管理", filters: ["所属门店", "离职时间"], matchStatus: "离职", readOnly: true, transitions: staffActions }),
    "1:权限角色": list(["角色名称", "关联应用", date("创建日期"), note("角色描述"), check("查看客户"), check("维护订单"), check("管理库存"), check("管理人员")], [
      ["店长", "一管通", day, "门店运营管理", true, true, true, true],
      ["产康师", "一管通", day, "预约和服务记录", true, false, false, false],
    ], { ...option("添加角色"), service: "权限组合用于本地演示。", importable: true }),
    "1:店铺管理": list(["店铺名称", "店铺负责人", ["店铺电话", "tel"], "所在地区", "店铺地址", select("店铺状态", "营业", "停业"), "行业类型", num("排序权重")], [
      [south, "演示员工甲", "00000000001", "示例市南区", "示例路 1 号", "营业", "健康服务", 1],
      [north, "演示员工乙", "00000000002", "示例市北区", "示例路 2 号", "营业", "健康服务", 2],
    ], option("创建店铺", ["所在地区", "店铺状态", "行业类型"])),
    "1:职位管理": list(["职位名称", select("职位类型", "管理", "业务", "支持"), date("创建日期"), note("描述")], [
      ["店长", "管理", day, "门店运营"], ["产康师", "业务", day, "门店服务"],
    ], { ...option("添加职位", ["职位类型"]), importable: true }),
    "1:内容标签": list(["标签名称", "标签类型", enabled, note("说明")], [["重点回访", "客户", "启用", "到店后及时联系"]], option("添加标签类型", ["标签类型", "状态"])),
    "1:邀约话术": list(["标题", "类目", note("内容"), date("创建日期")], [["首次预约", "预约确认", "您好，请确认到店时间和服务项目。", day]], option("创建话术", ["类目"])),
    "1:安全设置": form([check("显示水印"), num("水印透明度（%）"), num("水印大小"), check("员工设备白名单"), check("白名单审核"), check("全局设备白名单"), check("禁止复制数据"), check("记录登录位置"), check("员工手机脱敏")], [
      true, 20, 16, false, true, false, false, false, true,
    ], { service: "本地演示保存这些设置，实际登录和设备规则由服务器执行。" }),
    "1:渠道设置": tabs(Object.fromEntries([
      ["网络渠道", "线上咨询"], ["客资深挖", "历史客户回访"], ["内部介绍", "员工推荐"], ["外部介绍", "合作机构推荐"], ["门店渠道", "到店咨询"],
    ].map(([tab, name]) => [tab, list(["来源名称", select("可见范围", "全部员工", "管理员"), store("适用门店"), "适用应用", date("创建日期"), enabled],
      [[name, "全部员工", south, "一管通", day, "启用"]], option("添加来源", ["适用门店", "状态"]))]))),
    "1:员工资料设置": list(["字段名称", select("字段类型", "文本", "数字", "日期"), check("必填"), check("员工可编辑"), num("排序"), enabled], [
      ["紧急联系人", "文本", false, true, 1, "启用"], ["入职日期", "日期", true, false, 2, "启用"],
    ], option("添加字段", ["字段类型", "状态"])),
    "1:推送提醒设置": list(["消息类型", check("短信"), check("站内信"), check("rui 公众号"), check("企微群机器人"), check("飞书群机器人"), check("钉钉群机器人"), "消息接收人", enabled], [
      ["预约提醒", false, true, false, false, false, false, "门店管理员", "启用"],
      ["库存预警", false, true, false, false, false, false, "库管人员", "启用"],
    ], { ...option("新增推送规则", ["状态"]), service: "演示仅保存推送配置，通知通道由外部服务处理。" }),
    "1:布局模板": list(["模板名称", "所属应用", store("所属门店"), "字段名称", "字段值", date("更新日期")], [
      ["客户列表简洁版", "一管通", south, "展示字段", "客户姓名、卡号、所属门店", day],
    ], option("添加模板", ["所属应用", "所属门店", "更新日期"])),
    "1:操作日志": audit,
    "1:导出日志": read(["文件名称", "文件类型", "状态", "创建人", date("创建日期"), "失败原因"], [
      ["库存样例.csv", "CSV", "已完成", "演示管理员", day, ""],
    ], { filters: ["文件类型", "状态", "创建日期"], exports: true }),
    "1:订单管理": read(["商户单号", "商品名称", money("订单金额"), "支付渠道", "支付状态", date("创建日期"), date("支付日期")], [
      ["P-20261101", "应用订阅", 129, "演示支付", "已支付", day, day],
    ], { filters: ["支付状态", "创建日期"] }),
    "1:支付申请": form(["商户名称", "联系人", ["联系电话", "tel"], select("申请渠道", "微信支付", "支付宝"), note("经营场景")], [
      "rui 演示企业", "演示管理员", "00000000000", "微信支付", "门店收银",
    ], { service: "可保存商户申请草稿。正式支付申请需要通过支付服务商审核。" }),
    "1:平台绑定": list(["平台名称", "企业名称", store("门店名称"), "商户编号", "门店编号", date("绑定日期"), status("待授权", "已配置")], [
      ["抖音", "rui 演示企业", south, "DEMO-01", "SHOP-01", day, "待授权"],
    ], { ...option("添加绑定草稿", ["门店名称", "状态"]), service: "平台授权和账号校验由平台服务完成。" }),
    "1:我的应用": read(["产品", "版本", store("门店"), num("授权使用人数"), num("已使用人数"), date("开始日期"), date("到期日期"), "状态"], [
      ["一管通", "演示版", south, 18, 6, day, "2027-11-21", "使用中"],
    ], { filters: ["产品", "门店", "状态"] }),
    "1:费用账单": read(["订单号", "产品", store("门店"), "版本/资源包", "订单状态", money("订单金额"), money("实付金额"), "支付渠道", date("下单日期"), date("支付日期")], [
      ["B-20261101", "一管通", south, "演示版", "已支付", 129, 129, "演示支付", day, day],
    ], { filters: ["门店", "订单状态", "下单日期"] }),
    "1:资源消耗": list(["产品", "资源包", "资源类别", num("总量"), num("用量"), num("剩余量"), date("生效日期"), date("失效日期"), num("预警阈值"), enabled], [
      ["一管通", "演示消息资源", "短信", 1000, 36, 964, day, "2027-11-21", 100, "启用"],
    ], { filters: ["资源类别", "状态", "失效日期"], derived: "resource" }),
    "1:第三方应用": read(["应用名称", "开发公司", "应用类别", "发布状态", "授权状态", note("应用描述")], [
      ["演示客户回访", "示例软件工作室", "服务工具", "已发布", "待授权", "预约后的回访任务示例"],
    ], { filters: ["应用类别", "发布状态", "授权状态"], service: "授权状态为演示数据。" }),
  };
})();
