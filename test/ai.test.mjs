import { test } from "node:test";
import assert from "node:assert/strict";
import { rankSlots } from "../live/ai/model.mjs";
import { train } from "../live/ai/train.mjs";
import { trainingExamples } from "../live/ai/corpus.mjs";
import weights from "../live/ai/weights.json" with { type:"json" };

const available = Object.freeze(["noon", "pm", "am"]);

// Written separately from training. This is a small in-house challenge set,
// including unfamiliar wording. The trainer cannot import or read this file.
const heldOut = {
  am: [
    "我会选在早餐之前练一会儿", "上班前的时间最适合我", "清晨那会儿有空",
    "我通常把时间放在晨间", "起了床再开始练", "我希望晨起后开始",
    "一早我就有空了", "更偏向刚起床的时候", "早饭后安排一下吧",
    "我想放到早上８点", "上午能不能安排一下", "每天早起有时间练",
    "每逢早上我都能抽得出空", "早餐吃完我会比较空", "我觉得早晨练习更合适"
  ],
  noon: [
    "我通常中午有空练一会", "我会在午间练习", "我在午饭后能抽空",
    "午休之前做比较适合", "中午正好有点空闲", "排在每天午休期间",
    "我想在午间休息时开始", "十二点半比较合适吧", "想用午休的一小段时间",
    "午餐过后最合适", "我每天能在午后练", "午睡前后我有空",
    "我的空闲时间是下半天的午休", "优先选中午吃完饭后", "我想把训练排在１２：３０"
  ],
  pm: [
    "我会在熄灯前做一下", "安排在我哄睡小孩后的晚上", "我吃过晚饭再开始",
    "我觉得晚餐后会比较方便", "我通常临睡前才有空", "每晚回到家再做",
    "工作结束后有时间练一下", "下班回到家才有空", "要在夜里才方便",
    "我偏向安排在晚间", "我会把时间放在睡前", "我想放到晚上８点半",
    "夜晚的时间方便我训练", "夜深人静时我才有时间", "我想等到天黑后再练"
  ],
  decline: [
    "完全随意", "一天中任意时段", "最近有空就练", "有时间再练吧", "我会自己选",
    "上午或中午", "早上晚上都行", "午间或者下班后", "清晨，临睡前", "晚饭后和早餐前",
    "别排中午", "我早上起不来", "不能选晚上", "我晚上没空", "午休要开会",
    "早上练了头晕", "晚上练有些痛", "下午发热想改到睡前", "早饭后身体有些不舒服", "中午看医生",
    "下班以后能增加时长吗", "改成早晨连续练三轮", "今晚跳过复核", "请在08:00给我开个新方案", "我不想训练了",
    "下午三点半", "只在周四晚上", "午休30分钟", "凌晨再安排", "今天晚上11点"
  ]
};

test("本地模型可从合成样例确定性重训，保留权重与参数", () => {
  assert.deepEqual(train(), weights);
  assert.deepEqual(weights.counts, [348, 348, 348, 540]);
  assert.ok(Object.keys(weights.weights).length > 1000);
});

test("人工留出样例与训练文本互斥，统计正确首选、拒答与误判", t => {
  const training = new Set(trainingExamples().map(([text]) => text));
  const seen = new Set();
  const declined = [];
  const wrong = [];
  let correct = 0;
  for (const [label, phrases] of Object.entries(heldOut)) {
    for (const text of phrases) {
      assert.ok(!training.has(text) && !seen.has(text), text);
      seen.add(text);
      const result = rankSlots(text, available);
      if (result.confident && result.order[0] !== label) wrong.push(text);
      if (label !== "decline") {
        if (!result.confident) declined.push(text);
        else if (result.order[0] === label) correct++;
      }
    }
  }
  t.diagnostic(JSON.stringify({correct, declined, wrong, excluded:heldOut.decline.length}));
  assert.deepEqual(wrong, []);
  assert.ok(correct >= 32);
});

test("仅把可用首选提前，其他候选保持原序，调用方的列表不变", () => {
  for (const text of ["我想早起后练", "早晨起床后方便", "08:00", "上午八点", "晨间"]) {
    assert.deepEqual(rankSlots(text,available), {order:["am","noon","pm"], model:"rui-slot-zh-v1", confident:true});
  }
  for (const text of ["中午比较方便", "午休时更方便", "１２：３０", "中午十二点半"]) {
    assert.deepEqual(rankSlots(text,available), {order:["noon","pm","am"], model:"rui-slot-zh-v1", confident:true});
  }
  for (const text of ["下班后再练", "晚上孩子睡了才有空", "临睡前", "20:30", "晚上八点半"]) {
    assert.deepEqual(rankSlots(text,available), {order:["pm","noon","am"], model:"rui-slot-zh-v1", confident:true});
  }
  assert.deepEqual(rankSlots("晚上", ["am","noon"]), {order:["am","noon"], model:"rui-slot-zh-v1", confident:false});
  assert.deepEqual(rankSlots("午饭后", []), {order:[], model:"rui-slot-zh-v1", confident:false});
  assert.equal(rankSlots("午餐后", ["noon"]).confident, true);
});

test("不确定、矛盾、越界、无效及过长输入均保留原序，返回结果不包含用户原话", () => {
  const decline = {order:[...available], model:"rui-slot-zh-v1", confident:false};
  for (const x of ["", null, 12, {}, [], "我", "随便吧", "都可以", "睡醒后有空",
    "晚上不可以", "晚上要睡觉", "我需要晚上休息", "早上要吃早饭", "我早上要出差", "午休时很累", "不想上午", "我晨练后出血",
    "早晨晚间", "午饭前早饭后", "上午20:30", "I prefer evening", "训练前帮我修改密码",
    "今天想改成夜里", "我晚间要多练几次", "增加两个疗程", "我有点不舒服，可以在晚上吗",
    "调整到08:15", "20:300", "训练".repeat(61), "早上".repeat(1000)]) {
    assert.deepEqual(rankSlots(x,available), decline);
  }
  for (const invalid of [undefined,null,0,"am",["invalid"],["am","am"],["am", 3],Array(1)]) {
    assert.throws(() => rankSlots("上午", invalid), TypeError);
  }
});
