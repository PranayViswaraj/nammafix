"""Every table/select string the web app uses must parse and run through the gateway (catches unresolved relations)."""
import re
from pathlib import Path

from .conftest import make_user

SRC = Path(__file__).resolve().parents[2] / "src"


def test_every_frontend_select_resolves(client):
    admin = make_user(client, "fe", admin=True)
    pat = re.compile(r"""\.from\((['"])([a-z_]+)\1\)\s*\.select\((['"`])(.*?)\3""", re.S)
    seen = set()
    for f in SRC.rglob("*.ts*"):
        for m in pat.finditer(f.read_text(encoding="utf8")):
            seen.add((m.group(2), " ".join(m.group(4).split()), f.name))
    assert len(seen) > 30
    for table, sel, fname in sorted(seen):
        r = client.post("/api/v1/data/query", headers=admin["h"], json={"table": table, "select": sel, "limit": 1})
        assert r.status_code == 200, f"{fname}: {table} select({sel!r}) -> {r.status_code} {r.text[:200]}"
