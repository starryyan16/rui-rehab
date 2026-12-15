"""Check the ZIPs, rebuild from the source archive in isolation and compare every byte."""
from pathlib import Path, PurePosixPath
import hashlib
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from package import OUT, MOVIES, BOOK, checksum, members, SITES, media

if not __debug__:
    raise SystemExit("Run without -O so all package checks are enabled")


def inspect_zip(name, base, expected, extracted=None):
    with zipfile.ZipFile(OUT / name) as archive:
        assert sorted(expected) == archive.namelist(), "Extra, missing or duplicate file"
        assert archive.testzip() is None
        for info in archive.infolist():
            path = info.filename
            assert not PurePosixPath(path).is_absolute() and ".." not in PurePosixPath(path).parts
            assert "\\" not in path and ":" not in path and "\x00" not in path
            assert info.external_attr >> 16 == 0o100644
            data = archive.read(info)
            assert data and hashlib.sha256(data).hexdigest() == checksum(base / path), path
            if not path.startswith("media/"):
                assert b"/Users" + b"/" not in data and b"/var" + b"/folders/" not in data, path
            if extracted is not None:
                file = extracted / path
                file.parent.mkdir(exist_ok=True, parents=True)
                file.write_bytes(data)
        print("PASS", name, "matches", len(expected), "expected files")


def run(root, *args):
    result = subprocess.run(args, cwd=root, capture_output=True, text=True, timeout=120)
    if result.returncode:
        print(result.stdout, result.stderr)
        raise RuntimeError("Isolated check failed " + str(args))
    print("PASS", args[1], result.stdout.strip().splitlines()[-1])


def main():
    packages = members()
    # English source belongs to the review archive only. Keep the public site and account service separate.
    assert "english/build.mjs" in packages["rui-source.zip"][1]
    assert "README.en.md" in packages["rui-source.zip"][1]
    for package in ("rui-cloud.zip", "rui-site.zip"):
        assert not any(p.startswith(("english/", "delivery/")) for p in packages[package][1])
    checks = (OUT / "SHA256SUMS").read_text(encoding="ascii").splitlines()
    names = [*packages, "rui-demo.html", *(n for n in MOVIES if (OUT / n).is_file())]
    if "--with-tour" in sys.argv:
        assert all(n in names for n in MOVIES)
    if "--with-guide" in sys.argv:
        assert BOOK.is_file(), "Generate the review booklet first"
    if BOOK.is_file():
        assert checksum(OUT / BOOK.name) == checksum(BOOK)
        assert BOOK.name not in packages["rui-site.zip"][1]
        assert BOOK.name not in packages["rui-source.zip"][1]
        names.append(BOOK.name)
    else:
        assert not (OUT / BOOK.name).exists()
    assert checks == [checksum(OUT / n) + "  " + n for n in names]
    assert set(packages["rui-site.zip"][1]) == set(SITES) | set(media())
    cloud = set(packages["rui-cloud.zip"][1])
    assert {"live/server.mjs", "live/ai/weights.json", "site/pair.html", "live/public/app.js"} <= cloud
    assert all(not p.startswith(("runtime/", "test/", "review/", ".git", "delivery/")) for p in cloud)
    assert not any(p.endswith((".sqlite", ".db", ".pem", ".key", ".env", ".txt")) for p in cloud)
    if (ROOT / ".git").exists():
        tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\x00")
        included = set(packages["rui-source.zip"][1]) - set(media())
        assert included == set(tracked) - {""}, "Update source allowlist or stage new files"
    (ROOT / "review").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="rebuild-", dir=ROOT / "review") as tmp:
        root = Path(tmp).resolve()
        cloud_root = root / "cloud-preview"
        for name, (base, paths) in packages.items():
            target = {"rui-source.zip": root, "rui-cloud.zip": cloud_root}.get(name)
            inspect_zip(name, base, paths, target)
        run(cloud_root, "node", "--input-type=module", "-e", """
          import {openService} from './live/server.mjs';
          import {randomUUID} from 'node:crypto';
          import {once} from 'node:events';
          import assert from 'node:assert/strict';
          const app=await openService({file:':memory:',password:randomUUID()});
          app.listen(0,'127.0.0.1');await once(app,'listening');
          const base='http://127.0.0.1:'+app.address().port;
          try{
            for(const path of ['rui/','rui/api/state','rui/lake.svg','rui-demo/pair.html','rui-demo/media/breath-guided-3.mp3']){
              const r=await fetch(base+'/'+path);
              assert.equal(r.status,200);await r.arrayBuffer();
            }
          }finally{app.close();app.closeAllConnections()}
          console.log('Verified production archive independently.');
        """)
        run(root, "node", "english/build.mjs")
        compact = (root / "delivery/english/rui-workbench.html").read_text(encoding="utf8")
        assert 'lang="en-GB"' in compact and 'Clinic operations' in compact
        assert 'id="video-' not in compact and 'data:video/' not in compact
        run(root, "node", "scripts/build.mjs")
        run(root, "node", "--test", *sorted(p.relative_to(root).as_posix() for p in (root / "test").glob("*.test.mjs")))
        run(root, "node", "scripts/offline.mjs")
        run(root, "node", "scripts/verify-offline.mjs")
        for path in packages["rui-site.zip"][1]:
            assert checksum(root / "site" / path) == checksum(ROOT / "site" / path)
        assert checksum(root / "delivery/rui-demo.html") == checksum(OUT / "rui-demo.html")
        run(root, sys.executable, "scripts/package.py")
        for name in packages:
            assert checksum(root / "delivery" / name) == checksum(OUT / name)
    print("PASS: all checksums, clean source rebuild, tests, offline file and three reproducible ZIPs")


if __name__ == "__main__":
    main()
