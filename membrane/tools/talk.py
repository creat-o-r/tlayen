#!/usr/bin/env python3
"""A second membrane, in another language, sharing no code with the browser one.

    python3 membrane/tools/talk.py --invitation invitations.json --as coordinator

It reads the same claim language. If the two disagree about an answer, one of them is wrong.
"""
import json, sys, urllib.request

def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default

def get(url, token, path):
    req = urllib.request.Request(url.rstrip("/") + path, headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(req, timeout=8) as res:
        return json.load(res)

def rows_of(state, kind):
    proj = state["projection"]
    if kind in proj.get("registers", {}):
        return [dict(r["values"], id=r["groupKey"]) for r in proj["registers"][kind]]
    if kind.endswith("/history"):
        reg = kind[: -len("/history")]
        return [dict(h["data"], id=h["eventId"], when=h["effectiveDate"], key=h["groupKey"]) for h in proj.get("registerHistory", {}).get(reg, [])]
    return [dict(r["data"], id=r["id"]) for r in proj.get("entities", {}).get(kind, {}).values() if r.get("data", {}).get("archived") is not True]

def _flip(v):
    return -v if isinstance(v, (int, float)) else v

def holds(row, cond):
    path, op, want = cond
    got = row.get(path)
    if op == "is": return got == want
    if op == "not": return got != want
    if op == "has": return want.lower() in str(got).lower()
    if got is None: return False
    return {"under": got < want, "atMost": got <= want, "over": got > want, "atLeast": got >= want}[op]

def answer(claim, places):
    found = []
    missing = []
    for place in places:
        if claim["of"] not in place["kinds"] and not any(True for _ in [0] if claim["of"] in (place["state"]["projection"].get("registers") or {}) or claim["of"].replace("/history", "") in (place["state"]["projection"].get("registerHistory") or {})):
            # kind presence decided from rows below
            pass
        rows = rows_of(place["state"], claim["of"])
        if not rows and claim["of"] not in place["kinds"]:
            missing.append(place["name"])
            continue
        for row in rows:
            row = dict(row, source=place["name"])
            if all(holds(row, c) for c in claim.get("where", [])):
                found.append((place, row))
    if claim.get("work") and not claim.get("per"):
        if claim["work"].get("add"):
            total = 0
            for _, row in found:
                v = row.get(claim["work"]["add"])
                if isinstance(v, (int, float)):
                    away = claim["work"].get("takeAwayWhen") and all(holds(row, c) for c in claim["work"]["takeAwayWhen"])
                    total += -v if away else v
            return {"value": total, "missing": missing}
        return {"value": len(found), "missing": missing}
    if claim.get("per"):
        groups = {}
        for place, row in found:
            key = " · ".join(str(row.get(p, "")) for p in claim["per"])
            groups.setdefault(key, []).append(row)
        out = []
        for key, rows in groups.items():
            item = {"key": key, "rows": len(rows)}
            if claim.get("work", {}).get("add"):
                item["total"] = sum(r.get(claim["work"]["add"], 0) for r in rows if isinstance(r.get(claim["work"]["add"]), (int, float)))
            out.append(item)
        return {"rows": out, "missing": missing}
    shown = []
    for place, row in found:
        item = {p: (place["name"] if p == "source" else row.get(p)) for p in claim.get("show", [])}
        item["_key"] = f"{place['id']}/{row.get('id')}"
        item["_sort"] = row.get(claim["sort"][0]) if claim.get("sort") else None
        shown.append(item)
    if claim.get("sort"):
        way = claim["sort"][1]
        shown.sort(key=lambda r: (r["_sort"] is None, r["_sort"] if way == "up" or not isinstance(r["_sort"], (int, float)) else -r["_sort"], r["_key"]))
    for item in shown:
        item.pop("_key", None); item.pop("_sort", None)
    if claim.get("take"):
        shown = shown[: int(claim["take"])]
    return {"rows": shown, "missing": missing}

def main():
    invitation = json.load(open(arg("--invitation")))
    person = invitation["people"][arg("--as", "coordinator")]
    places = []
    for src in person["sources"]:
        state = get(src["url"], src["token"], f"/api/cells/{src['cell']}/state")
        kinds = set(state["schema"]["entities"]) | set(state["schema"]["registers"]) | {r + "/history" for r in state["schema"]["registers"]}
        places.append({"id": src["id"], "name": src["name"], "state": state, "kinds": kinds})
    print(f"{person['alias']}, {'an AI' if person['being'] == 'ai' else 'a living participant'}")
    claim = json.load(open(arg("--claim"))) if arg("--claim") else {
        "of": "inventory.stockLedger", "where": [["status", "not", "In Stock"]],
        "show": ["itemAlias", "onHand", "status", "source"], "sort": ["onHand", "up"], "take": 1,
    }
    print(json.dumps(answer(claim, places), indent=2))

if __name__ == "__main__":
    main()
