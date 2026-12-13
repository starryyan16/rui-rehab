"""Make the review booklet from real, local QA screen captures (macOS, ReportLab)."""
from pathlib import Path
from os import replace
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

BASE = Path(__file__).resolve().parents[1]
PICTURES = BASE / "review"
OUT = BASE / "output/pdf"
TEMP = BASE / "tmp/pdfs"
W, H, M = 600, 800, 37
INK = "#141C2C"
SLATE = "#44546D"
MUTED = "#52627C"
BLUE = "#1458D8"
LINE = "#D7E2F2"
SKY = "#F0F6FF"
REG, BOLD, LATIN = "HeitiSC", "HeitiBold", "HelveticaNeueB"
PAGES = 5


def fonts():
    directory = Path("/System/Library/Fonts")
    for key, name in [(REG, "STHeiti Light"), (BOLD, "STHeiti Medium"), (LATIN, "HelveticaNeue")]:
        pdfmetrics.registerFont(TTFont(key, str(directory / (name + ".ttc")), subfontIndex=1))


class Booklet:
    def __init__(self, target):
        self.c = canvas.Canvas(str(target), pagesize=(W, H), pageCompression=1, invariant=1)
        self.c.setAuthor("rui")
        self.c.setTitle("rui 门店管理与居家训练 · 双端演示指南")
        self.c.setSubject("七条演示流程和试用前准备")
        self.c.setCreator("rui")

    def text(self, x, y, value, size, font=REG, color=INK, width=None, align="left"):
        face = pdfmetrics.getFont(font).face
        assert all(ord(glyph) in face.charToGlyph for glyph in value), value
        box = pdfmetrics.stringWidth(value, font, size)
        if width is not None:
            assert box <= width + .1, (value, round(box, 1), width)
        if align == "right":
            x -= box
        if align == "center":
            x -= box / 2
        assert x >= M - 5 and x + box <= W - M + 5 and 0 < y < H - 10, (value, x, box)
        self.c.setFillColor(HexColor(color))
        self.c.setFont(font, size)
        self.c.drawString(x, H - y - size * .88, value)

    def rule(self, y, start=M, end=W-M):
        self.c.setLineWidth(.68)
        self.c.setStrokeColor(HexColor(LINE))
        self.c.line(start, H-y, end, H-y)

    def fill(self, x, y, w, h, color, r=0):
        self.c.setFillColor(HexColor(color))
        self.c.roundRect(x, H-y-h, w, h, r, stroke=0, fill=1)

    def shot(self, name, x, y, w, r=13):
        image = ImageReader(str(PICTURES / (name + ".png")))
        pw, ph = image.getSize()
        h = w * ph / pw
        assert x + w <= W - M + .1 and y + h < H - 50
        self.fill(x-2, y, w+4, h+4, "#E3EBF7", r+2)
        self.fill(x-1, y-1, w+2, h+2, "#CCD9EC", r+1)
        self.c.saveState()
        clip = self.c.beginPath()
        clip.roundRect(x, H-y-h, w, h, r)
        self.c.clipPath(clip, stroke=0)
        self.c.drawImage(image, x, H-y-h, w, h, mask="auto")
        self.c.restoreState()
        return h

    def page(self, n, topic, title, lead):
        self.c.bookmarkPage("p"+str(n))
        self.c.addOutlineEntry(title, "p"+str(n))
        self.fill(0, 0, W, H, "#FBFCFF")
        self.text(M, 20, "rui", 27, LATIN)
        self.text(M+55, 30, "双端演示指南", 12, BOLD, SLATE)
        self.text(W-M, 29, topic, 12, BOLD, BLUE, align="right")
        self.rule(62)
        self.text(M-1, 84, title, 33, BOLD, INK, W-2*M+1)
        self.text(M, 135, lead, 14.6, REG, SLATE, W-2*M)
        self.rule(744)
        self.text(M, 761, "虚构档案  /  仅供流程演示，请勿录入真实资料", 11.2, REG, MUTED)
        self.text(W-M, 760, "%02d  /  %02d" % (n, PAGES), 12, LATIN, MUTED, align="right")

    def cover(self):
        self.page(1, "产品概览", "从门店预约到居家跟练", "电脑上并排看两端，手机上切换视图。用预置的虚构档案体验七条流程。")
        self.shot("flow-pair-1440", M, 177, W-2*M, 14)
        for j, (title, lines) in enumerate([
            ("管理端", ["确认预约、安排治疗师日程。", "登记到店，核对演示订单，", "跟进方案审核与不适复核。"]),
            ("用户端", ["选时间、提交建档、查看计划。", "按已批准的演示方案播放录音，", "回顾记录、反馈感受与预约进程。"])
        ]):
            x = M + j*274
            self.text(x, 554, title, 21, BOLD, BLUE)
            for i, line in enumerate(lines):
                self.text(x, 595+i*23, line, 14, REG, SLATE, 250)
        self.fill(M, 691, W-2*M, 35, SKY, 10)
        self.text(M+13, 701, "现场建议先看预约，再看跟练，最后演示不适上报和专业复核。", 12.9, BOLD, BLUE, 495)
        self.c.showPage()

    def triptych(self, page, label, heading, lead, steps, summary):
        self.page(page, label, heading, lead)
        for i, (image, title, lines) in enumerate(steps):
            x = M + i*182
            self.shot("tour/" + image, x, 181, 162, 13)
            self.text(x, 553, title, 16.6, BOLD, INK, 164)
            for j, line in enumerate(lines):
                self.text(x, 588+j*21, line, 13.1, REG, SLATE, 164)
        self.fill(M, 666, W-2*M, 60, SKY, 12)
        self.text(M+14, 677, summary[0], 13.3, BOLD, BLUE, 494)
        self.text(M+14, 700, summary[1], 12.7, REG, SLATE, 494)
        self.c.showPage()

    def closing(self):
        self.page(5, "试用前准备", "从内部演示到机构试用", "现有页面适合内部评审和流程演练。正式接入患者前，建议按以下顺序准备。")
        for i, (number, caption) in enumerate([("7", "双端场景"), ("56", "管理入口"), ("78", "管理页签"), ("2 + 4", "录音与科普视频")]):
            x = M + i*132
            self.text(x, 179, number, 33, LATIN, BLUE)
            self.text(x, 222, caption, 13.5, BOLD, SLATE)
        self.rule(263)
        for n, (title, lines) in enumerate([
          ("合作机构先审定专业材料", [
            "确认问卷、训练模板、暂停和恢复的条件，明确谁能签署。",
            "核对音视频展示授权，以及实际训练时长和有效日的判定口径。"]),
          ("让两端安全地共享数据", [
            "优先接通预约到店与不适复核。用服务端账号校验权限，",
            "把分配关系、操作留痕、授权撤回和删除申请纳入验收。"]),
          ("再用真实设备做试用验收", [
            "在 iPhone、安卓手机和微信内置浏览器上检查小屏与大字，",
            "逐一复测弱网播放、锁屏、来电中断、继续跟练和暂停同步。"])
        ]):
            y = 288 + n*114
            self.text(M, y+1, "%02d" % (n+1), 16.7, LATIN, BLUE)
            self.text(M+47, y, title, 18.5, BOLD)
            for i, line in enumerate(lines):
                self.text(M+47, y+33+i*23, line, 14, REG, SLATE, 478)
            if n<2:
                self.rule(y+94, M+47)
        self.fill(M, 639, W-2*M, 86, SKY, 14)
        self.text(M+16, 652, "当前演示的边界", 14.6, BOLD, BLUE)
        self.text(M+16, 678, "演示数据仅保存在当前浏览器，换设备不会同步。角色可以自由切换。",13.1, REG, SLATE, 493)
        self.text(M+16, 699, "没有接入真实账号、支付、外部模型或诊疗服务。",13.1, REG, SLATE, 493)
        self.c.showPage()

    def build(self):
        self.cover()
        self.triptych(2, "场景 01 至 02   /   门店服务", "先核对时间，再登记到店",
          "选择「预约到店」提交意向。切到「到店开单」，用预置的当日预约演示结算。", [
            ("intent", "提交预约", ["用户选项目、日期和时间。", "前台确认后，两端都能", "查看预约进程。"]),
            ("schedule-phone", "查看日程", ["按治疗师查空位。申请", "改期时，先保留原时段，", "确认后再切换。"]),
            ("billing-order", "核对订单", ["登记到店后，管理员", "核对项目，输入演示单价，", "查看明细并模拟审核。"])
          ], ["到店次数按预约统计，开单不会重复计次。", "金额均为虚构示例。确认演示订单后不会扣款，也不会发送外部通知。"])
        self.triptych(3, "场景 03 至 04   /   居家训练", "建档获批后，按计划跟练",
          "用周知晴的档案演示「建档审核」，切到林小禾体验「居家跟练」。", [
            ("approval", "核对档案", ["演示用户完成授权、问答。", "专业负责人核对后，", "模拟签署处理结论。"]),
            ("plan", "预览本周安排", ["选择方便的时段。", "本地规则保留原有课程、", "时长和休息日。"]),
            ("breath-039", "跟随录音", ["查看与录音同步的提示。", "可暂停或前后跳转，", "结束后记录本次感受。"])
          ], ["没有批准方案或正在暂停时，不能生成新安排或开始跟练。", "演示中快进到结尾也算完成。问卷、训练参数和正式计时规则待机构审定。"])
        self.triptych(4, "场景 05 至 07   /   反馈与内容", "上报不适，等待专业复核",
          "选择「不适复核」，查看两端的状态变化。暂停期间仍可浏览通用科普。", [
            ("paused", "不适复核", ["用户上报后暂停训练。", "专业负责人可签署结论。", "技术反馈不会暂停训练。"]),
            ("orientation", "科普上下架", ["管理员调整科普上下架。", "用户能搜索、继续观看，", "也能从科普进入预约。"]),
            ("reward", "打卡领取", ["用许念的虚构档案，", "查看活动条件、领取资格，", "再选择预约时间。"])
          ], ["活动打卡和有效训练日分开记录。", "观看视频不会增加训练天数。活动规则和权益尚待机构确认。"])
        self.closing()
        self.c.save()


if __name__ == "__main__":
    fonts()
    OUT.mkdir(exist_ok=True, parents=True)
    TEMP.mkdir(exist_ok=True, parents=True)
    draft = TEMP / "rui-overview.stage.pdf"
    Booklet(draft).build()
    replace(draft, OUT / "rui-overview.pdf")
    print(OUT / "rui-overview.pdf")
