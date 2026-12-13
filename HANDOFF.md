# rui 网页演示 · 开发交接与任务日志

2026 年 12 月 13 日，交付本地静态网页、离线单文件、横竖两版导览短片、五页演示图册和可独立构建的源码包。使用流程和上传步骤见 [README](README.md)。没有向任何服务器、代码托管站或 Claude 云端发布。

## 本轮依据

| 资料 | 本地可核对版本 | 纳入的部分 |
| --- | --- | --- |
| Claude 用户端 | 第 10 版 `510074c`，本地日志 `9a95bbd` | 安全建档、五道待审问题、时段安排、录音提示、训练记录、反馈与复核约束 |
| rui 中文管理端 | `264d4bd` | 56 个管理入口、78 个子标签，保留本地门店应用的表格、筛选和表单 |
| 预约示例 | `93a49fc` | 8 个项目，另设到店评估。演示预约、活动领取和到店说明 |

使用经你确认的本地材料。未访问 Claude 私有云端会话，也没有拿到第 7 版完整 React 源码。当前工程独立构建，不依赖对旧版压缩 HTML 继续打补丁。门店页面保存在 `upstream/admin/`，构建时按每处唯一匹配接入现有页面。旧仓库没有改写。旧工程基线共 58 项测试通过。

## 演示范围

| 双端入口 | 已可操作 | 重点观察 |
| --- | --- | --- |
| `pair.html#booking` | 用户选项目和时间，前台确认、改期、取消、登记到店 | 治疗师按日排班，冲突提示，改期时保留原时段。自助预约在选择和提交时核对北京时间，前台仍可补登记当天到店 |
| `pair.html#billing` | 管理员登记本次到店，核对预填用户和项目，手动填演示单价，结算、查看并审核订单 | 保留独立开单草稿。按已到店预约统计到店次数。模拟订单与预约互查，用户端无收银入口 |
| `pair.html#intake` | 周知晴的四步建档、授权、问答和专业审核 | 有待核实项或缺少授权时不可进入训练，审批针对最新状态 |
| `pair.html#training` | 林小禾的时段选择、本周安排、版本差异、一周回顾、跟练和反馈 | 本地规则只排时段，保留课程、顺序、时长与休息日。没有外部模型调用 |
| `pair.html#review` | 上报不适、暂停、专业复核、明确签署 | 复核时展示未处理的不适。新增报告会令先前打开的签署失效。改结论或备注后须重新勾选确认。专业备注不出现在通用日志或用户视图，技术反馈单独处理 |
| `pair.html#content` | 管理端上下架、用户端搜索、继续观看、重播 | 4 段视频、2 篇图文，待评估时仍能浏览。上下架是当前浏览器的演示开关 |
| `pair.html#campaign` | 许念的达标资格、领取和预约 | 活动打卡与有效训练日分开计算，日期上限按领取时的到期日计算，奖品与规则待机构确认 |

首开有 16 位虚构用户和 20 条样例预约。陈可欣预置为暂停待复核，方便直接查看异常流程。管理员、专业负责人、前台接待可切换。管理端「全部应用」可打开门店页面。测试覆盖菜单和标签可达性，未将每项门店操作接入真实业务系统。

## 给下一位开发者

需要 Node.js 24 和 Python 3.9 或更新版本。网页本身无第三方运行时依赖。源码包已含本轮的 10 个媒体文件，第一次构建无需访问原电脑，也无需运行 `import-local.mjs`。

```sh
node scripts/build.mjs
node --test test/*.test.mjs
node scripts/verify-server.mjs
node scripts/offline.mjs
node scripts/verify-offline.mjs
python3 scripts/package.py
python3 test/release.py
node scripts/serve.mjs 8768
```

最后一行会持续提供本地预览，地址为 [双端演示](http://127.0.0.1:8768/pair.html) 或 [标准版](http://127.0.0.1:8768/)。停止时按 Control+C。若端口已占用，可直接打开已运行的预览或换端口。

- `site/` 是构建产物。只改 `src/` 和构建脚本，重新生成。`delivery/` 保存离线文件、站点包、源码包、可选导览短片与图册，以及 `SHA256SUMS`。校验可在该目录运行 `shasum -a 256 -c SHA256SUMS`。
- `src/model.js` 统一管理北京时间、预约、训练资格和状态变更。`src/store.js` 读取和验证本地数据，记录异常时只读。`src/core.js` 处理存储同步、表单过期和播放中断。
- `src/pair.html`、`src/paired.js` 负责双端场景与提示。`src/offline-pair.js` 处理本地文件中的双端视图。`src/modules.js` 对接门店模块，`src/visit-cashier.js` 和 `scripts/visit-cashier.mjs` 提供预约开单与独立草稿。`src/base.css` 是新版页面主要颜色和尺寸的定义。详见 [视觉说明](DESIGN.md)。
- `rui-pair-demo-v1`、`rui-pair-commerce-v1`、`rui-display-settings-v1` 分别存双端、门店、显示偏好。存储受限时可临时单页体验。浏览器数据可被本机修改，演示日志不可用作正式审计记录。
- 播放期间每隔约 15 秒、暂停或拖动时，尝试保存当前标签页的临时位置。续播时校验身份、日期、课程和批准记录，临时位置不计入完成。主动退出所保留的训练记录仍在本地双端数据里。
- `signoffs` 保留每次模拟签署的对象、日期、关联反馈、结论、当时状态及可选演示备注。专业负责人通过已授权档案查看，用户在「安全建档」查看自己的审核结果。管理员和前台界面不展示专业备注。此处只是本地视图分隔，任何真实数据都需要服务端保护。
- `src/videos.json` 是视频目录。新增一项时，使用唯一的 `id` 和不含扩展名的 `file`，在 `media/` 放同名的 MP4 与 JPG，填入标题、分类和时长秒数。经授权后显式设置 `visible`。隐藏视频仍随演示包分发，敏感素材应从清单和交付文件移除。更新清单后重新构建并检查对应测试。
- `src/imported.js` 保留原问题和两条录音的 372 个时间提示。现有原声为呼吸放松引导版 3 和 5 秒慢肌标准版。另 8 段源文件从本轮可读目录中无法取得，未填入替代音。3 段原科普短片来自本地已有视频，到店评估片按预约原型重制为 19 秒字幕片。
- 每次变更都同步维护测试并提交 Git。`scripts/package.py` 明确列出源码成员，新增文件需要同步更新。压缩包不含 Git 历史。媒体由源码交接包携带，在仓库内按规则忽略。

## 怎么复测

基础验证由上述命令完成。`test/release.py` 校验每个归档成员，在临时目录重新解压源码，重跑测试并比对站点、离线文件和压缩包的 SHA-256。

浏览器回归需要本地 Google Chrome 和 Python Playwright。保持 8768 本地预览运行，在另一个终端执行。无障碍检查额外依赖安装在 `review/qa` 的 `axe-core@4.11.4`。

```sh
python3 test/flows.py
python3 test/flows.py --file
python3 test/flows.py --offline
python3 test/inventory.py
python3 test/playback.py --include-video
python3 test/playback.py --offline --video-only
npm install --prefix review/qa --no-save axe-core@4.11.4
python3 test/accessibility.py --all
```

两段录音的原速播放约需 35 分 24 秒，四段视频合计约 1 分 42 秒。`--include-video` 依次核验完整视频与录音，`--offline --video-only` 仅检查离线版视频。自动检查不能代替真人辅助功能或临床验收。在 macOS 上可选运行隔离的系统 WebKit 检查及导览片工具。

```sh
mkdir -p review
swiftc -parse-as-library test/webkit.swift -o review/test-webkit
./review/test-webkit
python3 test/tour.py
swiftc scripts/preview-film.swift -o review/film
./review/film --export
swiftc -parse-as-library test/film-check.swift -o review/check-film
./review/check-film
python3 scripts/package.py
python3 test/release.py --with-tour
```

### 重制演示图册

在装有黑体简体、Helvetica Neue 的 macOS 上，先用浏览器测试中的 `python3 test/flows.py pair_flow` 和 `python3 test/tour.py` 生成当前页面截图。图册取自桌面版的一张双端页面和九张手机页面。依赖 ReportLab 和 pypdf，只有制作或验证图册时才需要。生成前请核对截图里的内容均为虚构资料。

```sh
python3 scripts/guide.py
python3 test/guide.py
python3 scripts/package.py
python3 test/release.py --with-tour --with-guide
```

图册原件保存在 `output/pdf/rui-overview.pdf`，打包时复制到 `delivery/` 并写入校验清单。若没有重制导览片，省略 `--with-tour`。站点包、源码包均不包含录屏、图册成品、浏览器配置或测试截图。

## 上线前的优先顺序

1. **先确认临床边界及资料授权。** 由合作机构核定问卷、适用条件、暂停与恢复标准、训练模板、录音提示和媒体展示权限。保留版本和审核人。演示可跳到结尾计完成，正式有效日和活动权益需另定口径。
2. **再做真实双端同步。** 从「预约 → 到店」和「不适 → 暂停 → 专业复核」两条路径开始。将身份、机构、分配关系和权限放到服务端，安排预约并发控制、签署版本、操作留痕。录入真实数据前完成隐私、授权、导出和删除流程审查。
3. **在目标设备验收。** 在真实 iPhone、安卓和微信内置浏览器复测安全区、字体放大、来电中断、锁屏、弱网续播和恢复。桌面 WebKit 的窄屏验证无法替代这些检查。
4. **按使用频率深化门店功能。** 与机构明确收银、费用、库存、员工排班、统计和外部通知的口径，再逐个接入正式业务。当前演示不发生真实支付、消息外发或诊疗。
