"""Check the release against the supplied 1.2 ZIP without extracting it."""
import base64
import hashlib
import re
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
with zipfile.ZipFile(sys.argv[1]) as original:
    assert original.testzip() is None
    old_html = original.read("Echoes-Web-1.2.html").decode()
    old_prd = original.read("Echoes-PRD-1.2.md").decode()
new_html = (root / "Echoes-Web-1.3.html").read_text()
new_prd = (root / "Echoes-PRD-1.3.md").read_text()

def images(page):
    urls = re.findall(r"data:image/[^;]+;base64,([A-Za-z0-9+/=]+)", page)
    return [hashlib.sha256(base64.b64decode(url, validate=True)).digest() for url in urls]

def states(prd):
    return re.findall(r"^\| ([A-Z]\d\d) \|", prd, re.MULTILINE)

old_ids, new_ids = states(old_prd), states(new_prd)
assert len(old_ids) == 38
assert len(new_ids) == len(set(new_ids)) == 45
assert [code for code in new_ids if code in old_ids] == old_ids
assert new_ids == re.findall(r'<tr data-id="([A-Z]\d\d)">', new_html)
assert len(images(old_html)) == 8
assert images(old_html) == images(new_html)
print("38 original IDs preserved, 45 IDs agree with PRD, 8 embedded images byte-identical")
