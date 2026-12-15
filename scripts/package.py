"""Bundle the rui static site and its complete, reviewable source. Python 3.9+."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "delivery"
SITES = ("index.html", "pair.html", "rui.css", "rui.js")
MOVIES = ("rui-preview.mp4", "rui-preview-mobile.mp4")
BOOK = ROOT / "output/pdf/rui-overview.pdf"
# No wildcards, auto-discovery or Git requirement in a source archive.
# Add a new module deliberately, then check that the isolated rebuild still works.
SOURCE = {
    "": ".gitignore AGENTS.md README.md README.en.md DESIGN.md HANDOFF.md",
    "docs": "login.png patient.png proposal.png paused.png",
    "english": """build.mjs bundle.mjs clinic.css clinic.js connect.mjs directory.css directory.js
        directory.mjs education.js metrics-view.js metrics.css metrics.mjs terms.tsv visits.css visits.js""",
    "live": "accounts.mjs care.mjs init.mjs server.mjs",
    "live/ai": "README.md corpus.mjs features.mjs model.mjs train.mjs weights.json",
    "live/public": "app.js index.html style.css",
    "ops": "README.md nginx.locations.conf prepare.mjs rui.service",
    "scripts": """arrival-film.swift build.mjs guide.py import-local.mjs offline.mjs
        package.py preview-film.swift serve.mjs verify-offline.mjs verify-server.mjs videos.mjs visit-cashier.mjs""",
    "src": """app.js art.js base.css booking.js core.js dashboard.js display.js followup.js
        imported.js index.html lake.js legacy.css library.js management.js mobile.css model.js
        modules.js navigation.js offline-pair.js pair.html paired.js patient.js planning.js
        player.js safety.js schedule.css schedule.js sheet.css store.js videos.json views.css visit-cashier.js""",
    "test": """english.test.mjs english-browser.py english-directory.test.mjs english-metrics.test.mjs
        english-visits.test.mjs accounts.test.mjs ai.test.mjs live-browser.py live-service.test.mjs live-ui.test.mjs
        accessibility.py contrast_probe.py contrast.test.mjs film-check.swift flows.py guide.py integration.test.mjs
        inventory.py model.test.mjs playback.py release.py screens.py server.test.mjs
        store.test.mjs tour.py videos.test.mjs webkit.swift""",
    "upstream/admin": """admin.html app.js appointment-projects.js catalog.js modules.js
        reference.js storage.js style.css""",
}


def media():
    rows = json.loads((ROOT / "src/videos.json").read_text(encoding="utf-8"))
    names = ["media/breath-guided-3.mp3", "media/slow5-standard.mp3"]
    for row in rows:
        stem = row["file"]
        if not re.fullmatch(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*", stem):
            raise ValueError("Invalid video path")
        names.extend("media/" + stem + ext for ext in (".mp4", ".jpg"))
    if len(set(names)) != len(names):
        raise ValueError("Duplicate media asset")
    return tuple(names)


def members():
    assets = media()
    sources = tuple((Path(directory) / name).as_posix() for directory, files in SOURCE.items()
                    for name in files.split())
    # Public files and private service code stay separate. Never copy the runtime directory.
    service = tuple(path for path in sources if path.startswith(("live/", "ops/")) and
                    path not in ("live/ai/train.mjs", "live/ai/corpus.mjs"))
    service += ("src/imported.js", "src/videos.json", "src/lake.js")
    service += tuple("site/" + path for path in SITES)
    return {"rui-site.zip": (ROOT / "site", SITES + assets),
            "rui-cloud.zip": (ROOT, service + assets),
            "rui-source.zip": (ROOT, sources + assets)}


def checksum(file):
    digest = hashlib.sha256()
    with open(file, "rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def bundle(target, base, paths):
    if len(set(paths)) != len(paths):
        raise ValueError("Duplicate member")
    with zipfile.ZipFile(target, "w") as archive:
        for path in sorted(paths):
            file = base / path
            if not file.is_file() or file.resolve() != file or not file.stat().st_size:
                raise ValueError("Check source file " + path)
            if path.startswith("media/") and checksum(file) != checksum(ROOT / path):
                raise ValueError("Rebuild site before packaging " + path)
            info = zipfile.ZipInfo(path, date_time=(2026, 12, 13, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_STORED if path.startswith("media/") else zipfile.ZIP_DEFLATED
            archive.writestr(info, file.read_bytes())
    with zipfile.ZipFile(target) as archive:
        error = archive.testzip()
        if error:
            raise ValueError("Bad ZIP member " + error)


def main():
    OUT.mkdir(exist_ok=True)
    archives = members()
    with tempfile.TemporaryDirectory(prefix=".rui-", dir=OUT) as tmp:
        stage = Path(tmp)
        for name, (base, files) in archives.items():
            bundle(stage / name, base, files)
            print(name, len(files), "files,", (stage / name).stat().st_size, "bytes")
        # Optional tour clips are distributed separately and never served by the app.
        clips = [name for name in MOVIES if (OUT / name).is_file()]
        targets = [stage / name for name in archives] + [OUT / "rui-demo.html"] + [OUT / n for n in clips]
        publish = list(archives)
        if BOOK.is_file():
            if BOOK.resolve() != BOOK or not BOOK.stat().st_size:
                raise ValueError("Invalid booklet")
            targets.append(stage / BOOK.name)
            shutil.copyfile(BOOK, targets[-1])
            publish.append(BOOK.name)
        elif (OUT / BOOK.name).exists():
            raise ValueError("Regenerate the missing booklet before packaging")
        manifest = "".join(checksum(f) + "  " + f.name + "\n" for f in targets)
        (stage / "SHA256SUMS").write_text(manifest, encoding="ascii")
        for name in [*publish, "SHA256SUMS"]:
            os.replace(stage / name, OUT / name)
        print("SHA256SUMS", len(targets), "deliverables")


if __name__ == "__main__":
    main()
