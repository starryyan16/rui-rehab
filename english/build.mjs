import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from './bundle.mjs';

const terms = await readFile(new URL('terms.tsv', import.meta.url), 'utf8');
const translations = new Map(terms.trimEnd().split('\n').map(line => {
  const [key, value] = line.split('\t');
  return [key, value];
}));
const phrase = /[\p{Script=Han}][\p{Script=Han}，。！？：；、（）「」《》“”‘’／]*/gu;

function replace(text, from, to) {
  if (!text.includes(from)) throw new Error('English build could not find: ' + from);
  return text.replaceAll(from, () => to);
}

function localise(text, substitutions = []) {
  for (const [from, to] of substitutions) text = replace(text, from, to);
  return text.replace(phrase, term => {
    if (!translations.has(term)) throw new Error('Missing English text for: ' + term);
    return translations.get(term);
  }).replaceAll('、', ', ').replaceAll('（', '(').replaceAll('）', ')').replaceAll('。', '.');
}

const substitutions = {
  'index.html': [['lang="zh-CN"', 'lang="en-GB"']],
  'appointment-projects.js': [['腹直肌1', 'Rectus Abdominis 1'], ['腹直肌2', 'Rectus Abdominis 2']],
  'modules.js': [
    ['label + "名称"', 'label + " Name"'],
    ['"演示" + label', '"Demo " + label'],
    ['"添加" + label', '"Add " + label'],
    ['示例路 1 号', '1 Sample Road'],
    ['示例路 2 号', '2 Sample Road'],
  ],
  'reference.js': [
    ['"¥ " +', '"CNY " +'],
    ['replace(/[¥￥,', 'replace(/CNY *|[¥￥,'],
    ['"最小" + spec.threshold', '"Minimum " + spec.threshold'],
    ["h(label) + '分布", "h(label) + ' Distribution"],
    ['"请填写" + first + "。"', 'first + " is required."'],
    ['writeAudit((old ? "更新" : "新增") + active.name + "记录")', 'writeAudit((old ? "Updated a record in " : "Added a record in ") + active.name)'],
    ['CSV 引号格式有误，请使用模板重新保存。', 'CSV quotes are invalid. Save the file again using the template.'],
    ['CSV 中有未闭合的引号。', 'The CSV contains an unclosed quotation mark.'],
    ['请选择包含表头和数据行的 CSV。', 'Choose a CSV with a header and at least one data row.'],
    ['每次最多可导入 1000 条记录。', 'You can import up to 1,000 records at a time.'],
    ['"第 " + (index + 2) + " 行的" + label + "无效。"', '"Row " + (index + 2) + ": " + label + " is invalid."'],
    ['使用本页模板填写记录并保存为 UTF-8 CSV。导入前会验证整个文件。', 'Complete the template for this page and save it as a UTF-8 CSV. The file is validated before import.'],
    ['请选择不超过 1 MB 的非空 CSV 文件。', 'Choose a non-empty CSV file no larger than 1 MB.'],
    ['writeAudit("导入" + active.name + " " + records.length + " 条记录")', 'writeAudit("Imported " + records.length + " records into " + active.name)'],
    ['writeAudit(active.name + "更新 " + selected.length + " 条记录")', 'writeAudit("Updated " + selected.length + " records in " + active.name)'],
    ["' 的预约？取消后仍可在「已取消」中查看记录。", "'? You can find the record under Cancelled."],
    ["' 位。此操作只生成本地预览。", "'. This is a local preview."],
    ["'</select> 条</label>", "'</select></label>"],
    ['"zh-CN"', '"en-GB"'],
  ],
  'storage.js': [['jinluo-preview-v1', 'rui-english-demo-v1']],
  'app.js': [
    ['可搜索客户姓名/手机号/卡号', 'Search by name, mobile number or card number'],
    ['aria-label="关闭\'+h(item.name)', 'aria-label="Close \'+h(item.name)'],
    ['writeAudit("导出" + name)', 'writeAudit("Exported " + name)'],
    ['writeAudit("保存" + active.name + "设置")', 'writeAudit("Saved settings in " + active.name)'],
    ['"zh-CN"', '"en-GB"'],
  ],
};

// Give translated navigation labels space to wrap at existing breakpoints.
const extraStyle = `
.menu button { overflow-wrap: anywhere; }
@media (min-width: 971px) {
  .app:not(.collapsed) { grid-template-columns: 64px 216px minmax(0, 1fr); }
}
@media (max-width: 690px) {
  .sidebar { width: min(216px, calc(100vw - 52px)); }
}
`;
export async function originalWorkbench() {
  return bundle({
    translate: (name, text) => localise(text, substitutions[name]),
    extraStyle,
  });
}

export async function workbench(withMedia=false) {
  const {connect}=await import('./connect.mjs');
  return connect(await originalWorkbench(), withMedia);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = new URL('../delivery/english/', import.meta.url);
  await mkdir(dir, {recursive:true});
  const withMedia=process.argv.includes('--with-media');
  const name=withMedia?'rui-workbench-media.html':'rui-workbench.html';
  const output=await workbench(withMedia);
  await writeFile(new URL(name,dir),output);
  console.log('Built delivery/english/'+name);
}
