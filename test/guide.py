"""Check the five-page, forwardable rui booklet after scripts/guide.py."""
from pathlib import Path
import re

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / "output/pdf/rui-overview.pdf"
EXPECT = (
    ("从门店预约到居家跟练", 1, "管理端", "用户端", "七条流程"),
    ("先核对时间，再登记到店", 3, "预约到店", "到店开单", "不会扣款"),
    ("建档获批后，按计划跟练", 3, "建档审核", "居家跟练", "待机构审定"),
    ("上报不适，等待专业复核", 3, "不适复核", "科普上下架", "打卡领取", "技术反馈不会暂停训练"),
    ("从内部演示到机构试用", 0, "56", "78", "2 + 4", "换设备不会同步", "没有接入真实账号"),
)


def verify():
    if not __debug__:
        raise SystemExit("Run without -O so all document assertions are active")
    assert 0 < BOOK.stat().st_size < 5 * 1024 * 1024
    reader = PdfReader(BOOK, strict=True)
    assert not reader.is_encrypted and not reader.attachments
    assert len(reader.pages) == len(reader.outline) == len(EXPECT)
    assert reader.metadata.author == "rui" and "双端演示指南" in reader.metadata.title
    root = reader.trailer["/Root"]
    assert not any(k in root for k in ("/OpenAction", "/AA", "/AcroForm", "/Names"))
    texts = [str(reader.metadata)]
    images = 0
    for n, (title, pictures, *keywords) in enumerate(EXPECT):
        page = reader.pages[n]
        ref = reader.outline[n]
        assert ref.title == title and reader.get_destination_page_number(ref) == n
        assert page.mediabox.width == 600 and page.mediabox.height == 800
        assert not any(k in page for k in ("/Annots", "/AA"))
        text = page.extract_text()
        assert all(word in text for word in (*keywords, title, "请勿录入真实资料", "双端演示指南"))
        assert f"{n+1:02d}  /  05" in text
        assert "\ufffd" not in text and "\x00" not in text
        texts.append(text)
        resources = page["/Resources"]
        screenshot_refs = resources.get("/XObject", {})
        assert len(screenshot_refs) == pictures
        for item in screenshot_refs.values():
            shot = item.get_object()
            assert shot["/Subtype"] == "/Image" and shot["/Width"] >= 375 and shot["/Height"] >= 800
            images += 1
        fonts = [r.get_object() for r in resources["/Font"].values()]
        embedded = [font for font in fonts if font["/Subtype"] == "/TrueType"]
        assert len(embedded) >= 3
        for font in embedded:
            assert "/ToUnicode" in font and "/FontFile2" in font["/FontDescriptor"]
    corpus = "\n".join(texts)
    assert not re.search(r"\b(?:\d{1,3}\.){3}\d{1,3}\b|https?://|file://|localhost|/(?:Users|var/folders)/", corpus)
    assert not re.search(r"(?<!\d)1[3-9]\d{9}(?!\d)", corpus)
    print(f"PASS: {len(EXPECT)} pages, {images} screenshots, bookmarks, embedded fonts and disclosure checks")


if __name__ == "__main__":
    verify()
