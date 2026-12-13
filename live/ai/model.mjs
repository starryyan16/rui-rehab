import trained from "./weights.json" with { type:"json" };
import { features, softmax } from "./features.mjs";

const slotIds = new Set(["am", "noon", "pm"]);

// A closed vocabulary limits the task to short, affirmative preference phrases.
// No vocabulary entry carries a class or a clock assignment. Only the learned
// weights decide the ranking. Unknown words and conflicting cues cause abstention.
const cues = new Set((
  "晨练 早起 晨起 早晨 早上 上午 早间 起床 清晨 清早 早班前 早饭 早餐 晨间 一早 上班前 上班之前 " +
  "出门前 送完孩子上学 醒来 早八点 " +
  "中午 午间 午睡 午觉 午休 午餐 晌午 正午 午饭 中饭 午后 " +
  "晚上 晚间 睡前 夜间 入睡前 睡觉前 晚饭 晚餐 夜里 夜晚 天黑后 临睡前 熄灯前 " +
  "工作结束后 下班 " +
  "08:00 12:30 20:30"
).split(" "));
const fillers = (
  "我 我的 我们 想 要 选 选择 首选 偏好 偏向 优先 喜欢 习惯 希望 觉得 认为 感觉 希望能 会 适合 合适 更 比较 最 也 就 尽量 先 通常 平时 一般 每天 " +
  "大多 主要 大概 只有 只 还 可以 有空 有时间 空闲 空余 抽空 抽出时间 空出来 空闲时间 有空闲 有 时间 " +
  "段 空 方便 好 安排 排 定 时段 请 帮 帮忙 给 放 到 在 改 调整 换 成 一个 一点 那个 这个 这 会儿 那会 那一段 最好 " +
  "等 等到 等待 一 直 才 能 才能 都 总是 需要 进行 去 做 练 练习 训练 锻炼 开始 一下 一会 一会儿 适宜 " +
  "之前 以后 之后 前 后 当 时 的 时候 时间段 期间 那时 就是 左右 过 刚 刚刚 正好 刚好 把 完 " +
  "吃 吃完 吃过 饭 饭后 睡 睡觉 休息 回家 到家 回到家 陪 宝宝 孩子 娃 小孩 小朋友 哄 等着 哄睡 睡着 睡了 入睡 " +
  "再 然后 在家 家里 这段 起来 点吧 行 得 比较空 更空 帮我 吧 呀 啊 呢 哦 啦 好的 谢谢"
).split(" ");
const vocabulary = [...new Set([...cues, ...fillers])].sort((a,b) => b.length-a.length);

function predict(text) {
  const logits = [...trained.bias];
  for (const term of features(text)) {
    const row = trained.weights[term];
    if (row) row.forEach((w,j) => { logits[j] += w; });
  }
  const probabilities = softmax(logits);
  const best = Math.max(...probabilities);
  return best >= 0.70 ? trained.labels[probabilities.indexOf(best)] : null;
}

function choose(raw) {
  if (typeof raw !== "string" || raw.length > 120) return null;
  const text = raw.normalize("NFKC").replace(/[\s,。.!]+/gu,"")
    .replace(/(早上|上午|晨间)(?:八|8)点(?!半)/gu,(_, cue) => cue + "08:00")
    .replace(/(?:十二|12)点半/gu,"12:30")
    .replace(/(晚间|晚上)(?:八|8)点半/gu,(_, cue) => cue + "20:30")
    .replace(/(?<![0-9])8:00/gu,"08:00");
  if (!text || text.length > 120) return null;
  // A description of a competing activity is not consent to schedule that time.
  if (/(?:要|想|会|得|需要).{0,5}(?:睡觉|睡|休息|吃饭|吃早餐|吃午餐|吃晚餐|吃早饭|吃中饭|吃午饭|吃晚饭)(?:了|吧|啊)?$/u.test(text)) return null;
  let preference = null;
  for (let i=0; i<text.length;) {
    const word = vocabulary.find(w => text.startsWith(w,i));
    if (!word) return null;
    if (cues.has(word)) {
      const label = predict(word);
      if (!slotIds.has(label) || (preference && preference !== label)) return null;
      preference = label;
    }
    i += word.length;
  }
  return preference && predict(text) === preference ? preference : null;
}

// Keep the proposal stable on abstention. Never add slots, duplicate them, infer
// clinical eligibility, change a duration or mutate a caller's list.
export function rankSlots(text, available) {
  if (!Array.isArray(available) || available.length > slotIds.size ||
      new Set(available).size !== available.length || ![...available].every(id => slotIds.has(id))) {
    throw new TypeError("可选时段必须来自已核准的候选列表且不可重复。");
  }
  const first = available.length ? choose(text) : null;
  const confident = available.includes(first);
  const order = confident ? [first, ...available.filter(id => id !== first)] : [...available];
  return { order, model:trained.version, confident };
}
