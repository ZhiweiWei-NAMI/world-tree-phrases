"""Build a self-contained, text-first Xiaoya Journal. Python 3.10+, Node 20+."""
from pathlib import Path
import base64
import hashlib
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parent


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def rows(filename, columns):
    fields = columns.split()
    return [dict(zip(fields, line.split("\t"), strict=True))
            for line in read("data/" + filename).splitlines() if line.strip()]


def contents():
    words = rows("words.tsv", "level word ipa meaning collocation example translation")
    for w in words:
        w["level"] = int(w["level"])
    scenes = rows("scenes.tsv", "id anchorBudget title anchors empathy action")
    for scene in scenes:
        scene["anchorBudget"] = int(scene["anchorBudget"])
        scene["anchors"] = [x for x in scene["anchors"].split("|") if x]
    practice = json.loads(read("data/practice.json"))
    reference = json.loads(read("data/vocab/cet-reference.json"))["rows"]
    keys = {x[1].casefold() for x in reference} | {w["word"].casefold() for w in words}
    counts = len(words), len(scenes), len(practice["items"]), len(reference), len(keys), sum(1 + len(x[4]) for x in reference)
    if counts != (72, 72, 12, 5757, 5764, 11892):
        raise ValueError(f"Unexpected content counts {counts}")
    return dict(words=words, scenes=scenes, practice=practice, referenceWords=reference,
                attribution=[dict(source="本地参考词汇 / WordTyper、ECDICT（MIT）",
                                  text=read("data/vocab/source-NOTICE.md"))])


def build():
    app = "\n;\n".join(read("src/" + p + ".js") for p in ("early", "fsrs", "core", "audio-fx", "ui"))
    tree = subprocess.check_output(["node", "tools/tree.cjs"], cwd=ROOT).decode("utf-8")
    stage = read("src/stage.js") + "\n;\n" + tree + "\n"
    js = {"offline": read("src/offline-runtime.js"), "visual": stage, "app": app}
    css = read("src/stage.css") + "\n" + read("src/ui.css")
    run = subprocess.run(["node", "tools/minify.cjs"], cwd=ROOT, check=True,
                         input=encode(dict(js=js, css=css)).encode(), stdout=subprocess.PIPE)
    packed = json.loads(run.stdout)
    scripts = {k: re.sub("</script", lambda _: "<\\/script", packed[k], flags=re.I) for k in js}
    hashes = [base64.b64encode(hashlib.sha256(code.encode()).digest()).decode() for code in scripts.values()]
    policy = "default-src 'none'; script-src " + " ".join(f"'sha256-{s}'" for s in hashes)
    policy += "; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none';"
    data = encode(contents()).replace("<", "\\u003c")
    blocks = {
        "STYLE": f'<meta http-equiv="Content-Security-Policy" content="{policy}">\n<style>{packed["css"]}</style>',
        "DATA": f'<script type="application/json" id="xy-content">{data}</script>\n<script>{scripts["offline"]}</script>',
        "VISUAL": f'<script>{scripts["visual"]}</script>',
        "CODE": f'<script>{scripts["app"]}</script>',
    }
    page = read("src/index.template.html")
    for key, body in blocks.items():
        marker = f"<!-- INLINE_{key} -->"
        if page.count(marker) != 1:
            raise ValueError(f"Missing or duplicate template slot {key}")
        page = page.replace(marker, body)
    output = ROOT / "dist" / "xiaoya.html"
    output.parent.mkdir(exist_ok=True)
    raw = page.encode()
    if len(raw) >= 5_000_000 or page.count("<script>") != 3:
        raise ValueError("Unexpected size or script count")
    output.write_bytes(raw)
    print("dist/xiaoya.html", len(raw), "bytes", hashlib.sha256(raw).hexdigest())


if __name__ == "__main__":
    build()

