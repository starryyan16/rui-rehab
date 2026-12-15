# rui · 居家训练与专业复核

**[English management workbench and guide](README.en.md)**

Run `node english/build.mjs` with Node.js 24 and open `delivery/english/rui-workbench.html` locally. The English demo adds clinic operations to the original 56 entries. It uses fictional data and works offline.

[机构试用版下载](https://github.com/starryyan16/rui-rehab/releases/tag/v1.0.0-pilot.1) · [部署说明](ops/README.md) · [任务日志](HANDOFF.md) · [中文时段模型](live/ai/README.md)

![rui 登录页面](docs/login.png)

## 机构试用版

工作台使用真实服务端账号和 SQLite 保存机构内的共同记录。仅用虚构资料进行试用。请勿录入真实病历及身份信息，问卷与训练参数待专业机构审核。

| 身份 | 可操作范围 |
| --- | --- |
| 系统管理员 | 账号管理、分配专业人员、预约和操作记录。无权批准方案 |
| 专业负责人 | 核对问卷，重新验证身份后签署批准、暂缓或不适复核结论 |
| 专业人员 | 查看分配给自己的档案，提供意见，处理技术反馈 |
| 前台 | 查看预约、确认、取消及登记到店，无问卷权限 |
| 用户 | 建档与撤回授权、预约、AI 时段建议、跟练和反馈 |

<p>
<img src="docs/patient.png" alt="用户今日训练" width="30%">
<img src="docs/proposal.png" alt="模型建议" width="30%">
<img src="docs/paused.png" alt="暂停待复核" width="30%">
</p>

### 启动账号版

下载 Release 的 `rui-cloud.zip`，在空目录解压。使用 Node.js 24.x，首次执行 `node live/init.mjs`，随后执行 `node live/server.mjs`。打开 [本机登录页](http://127.0.0.1:8790/rui/)。首次凭据在启动设备的 `runtime/first-login.txt` 中生成，初次登录须改密。请勿发布运行目录。

### 从源码构建

Git 历史不含视频、录音、数据库或密钥。`rui-source.zip` 已包含构建需要的媒体。若从 Git 克隆，使用有权限的 GitHub 账号取回 `media/` 后再构建。

```sh
gh release download v1.0.0-pilot.1 -R starryyan16/rui-rehab -p rui-site.zip -p SHA256SUMS -D delivery
(cd delivery && grep '  rui-site.zip$' SHA256SUMS | shasum -a 256 -c -)
unzip -n delivery/rui-site.zip 'media/*'
node scripts/build.mjs
node --test test/*.test.mjs
```

机构版和旧版演示数据独立。旧版的自由切换身份、快进完成及模拟结算不影响机构版。部署前需要核对域名、证书、素材授权、数据保护和机构资质。

## 原版双端演示

这个演示让同一台电脑上的管理端和用户端共同查看预约、建档、跟练与复核的变化。所有身份、订单和训练记录都是虚构的。请勿填写真实个人资料或用于实际训练。

### 从哪里打开

| 场合 | 使用文件 | 操作 |
| --- | --- | --- |
| 电脑现场展示 | `rui-demo.html` | 先下载到本机，再用浏览器打开。宽屏自动并排，窄屏在顶栏切换身份。音频和视频已内嵌。 |
| 离线评审 | `rui-overview.pdf` | 五页图册，有实际页面、七条演示流程和试用准备清单。可直接转发给合作方。 |
| 提前发给参会者 | `rui-preview.mp4` 或 `rui-preview-mobile.mp4` | 56 秒静音导览，分 11 段。横版适合投屏，竖版适合手机。 |
| 网站部署 | `rui-site.zip` | 解压后上传站点内容。双端展示从 `pair.html` 进入，单端浏览从 `index.html` 进入。 |
| 修改和交接 | `rui-source.zip` | 解压后阅读 `HANDOFF.md`，内含源码、媒体、测试、构建脚本及技术说明。 |

单文件较大，聊天工具的文件预览可能限制脚本。优先用桌面 Chrome 或 Safari 打开已下载的文件。若两端无法共享存储，请在标准版同一窗口切换身份，或改用网页地址。分享链接时，`127.0.0.1` 只指向打开链接的设备。

### 现场演示顺序

1. 先选「预约到店」。右侧提交项目和意向时间，在左侧确认，再看右侧进程。小屏用顶栏在两端来回切换。自助预约和改期按北京时间选择未来时段，前台仍可补登记当天到店。
2. 选「到店开单」。用预置的当日预约登记到店，在管理端开单、添加品项并输入虚构单价。确认后可查看模拟订单与审核状态。重复演示时会显示已开订单。
3. 选「建档审核」。使用周知晴的虚构资料提交建档，在专业负责人界面查看待办。问答内容和判断规则仍待专业机构审定。
4. 选「居家跟练」。林小禾已有演示方案，选择可用时段，预览并采用本周安排，再打开录音。可以暂停、拖动或快进 15 秒，结束时可填写感受。
5. 选「不适复核」。提交后展示暂停状态。由专业负责人查看并模拟签署复核结论。若先演示暂停，须完成复核才能继续跟练。
6. 「科普上下架」可对照查看内容列表变化。「打卡领取」可以用许念的虚构资格体验领取和预约。

数据保存在同一浏览器、同一站点。要从头演示，可在管理端打开「演示说明」中的「重置演示数据」。确认后会清除该站点双端和门店的演示改动。清除浏览器数据、换设备、换域名或换端口，原进度不会同步过去。

### 上传旧版演示到静态网站

1. 先确认机构允许对外展示所含录音、视频、品牌等素材。希望只给合作方看时，可在服务器端限制访问。演示角色切换不提供身份认证。
2. 在网站下建一个独立目录，例如 `/rui-demo/`。解压 `rui-site.zip`，把 `index.html`、`pair.html`、`rui.css`、`rui.js` 和完整的 `media/` 同级放进新目录。保留已有站点和旧演示，无需上传源码包、离线文件、图册或导览片。
3. 使用 HTTPS。让 MP3 和 MP4 分别以 `audio/mpeg` 和 `video/mp4` 返回，支持字节范围请求。允许页面加载本站脚本、样式和同源子页面。站点无需安装 Node.js 或数据库。
4. 将下面示例的 `example.com` 换成自己的域名。双端用 `https://example.com/rui-demo/pair.html#booking`，用户端用 `https://example.com/rui-demo/index.html#user/today`，管理端用 `https://example.com/rui-demo/index.html#admin/home`。
5. 在新打开的浏览器中提交一条虚构预约并在另一端查看，再试播音频、拖动进度、切换视频。若拖动总是回到开头，可检查下面的请求是否返回 `206 Partial Content` 和正确的 `Content-Range`。

```sh
curl -sS -D - -o /dev/null -H 'Range: bytes=0-99' https://example.com/rui-demo/media/breath-guided-3.mp3
```

当前交付止于本地演示和文件打包。上传后每位访客仍在各自浏览器中操作独立的虚构数据。若要让不同设备的员工和用户共享实时记录，需另接后端、权限和数据库。
