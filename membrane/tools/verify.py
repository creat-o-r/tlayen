#!/usr/bin/env python3
"""Check an exported log without trusting the host's own verdict, or any experience.

    python3 membrane/tools/verify.py export.json [--claim claim.json --answer 12]

Trust assumptions, stated because they bound what a pass means:
  - SHA-256 and ECDSA P-256 behave as specified.
  - A signature shows a key signed those bytes. It does not show the goods moved.
  - On-hand is re-derived from receive and ship events only. Other domains are checked
    for chain and signature, and their derived figures are left unchecked.
"""
import base64, hashlib, json, sys

HEADER = ["id", "cellId", "intentId", "appId", "schemaVersion", "effectiveDate", "createdAt",
          "actorId", "actorAlias", "actorPubKey", "actorSig", "signedPayload", "idempotencyKey",
          "causality", "encryption", "payloadDigest"]

def canonical(value):
    if value is None or isinstance(value, (str, int, float, bool)):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    if isinstance(value, list):
        return "[" + ",".join(canonical(v) for v in value) + "]"
    return "{" + ",".join(f"{json.dumps(k, ensure_ascii=False)}:{canonical(value[k])}" for k in sorted(value) if value[k] is not None) + "}"

def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()

def b64u(text):
    pad = "=" * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode(text + pad)

def verify_sig(event):
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
    from cryptography.hazmat.primitives import hashes
    from cryptography.exceptions import InvalidSignature
    raw = b64u(event["actorPubKey"][5:])
    key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), raw)
    payload = event.get("signedPayload", event["payload"])
    material = "sovereign-cell-intent/v1\n" + canonical({
        "cellId": event["cellId"], "intentId": event["intentId"], "effectiveDate": event["effectiveDate"],
        "actorId": event["actorId"], "actorAlias": event["actorAlias"], "payload": payload,
    })
    sig = b64u(event["actorSig"])
    der = encode_dss_signature(int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big"))
    try:
        key.verify(der, material.encode(), ec.ECDSA(hashes.SHA256()))
        return True
    except InvalidSignature:
        return False

def check(bundle):
    problems = []
    prev = "GENESIS"
    signed = 0
    for event in bundle["events"]:
        if sha(canonical(event["payload"])) != event["payloadDigest"]:
            problems.append(f"seq {event['seq']}: payload does not match its digest")
        header = {k: event[k] for k in HEADER if k in event}
        digest = sha(canonical(event["parents"]) + "\n" + canonical(header))
        if digest != event["hash"] or event.get("prevHash") != prev or event["parents"][0] != prev:
            problems.append(f"seq {event['seq']}: chain break")
        if event.get("actorSig"):
            signed += 1
            if not verify_sig(event):
                problems.append(f"seq {event['seq']}: signature does not verify")
        prev = event["hash"]
    if bundle.get("headHash") and bundle["headHash"] != prev:
        problems.append("head hash does not match the last event")
    return {"events": len(bundle["events"]), "signed": signed, "head": prev, "problems": problems}

def on_hand(bundle):
    stock = {}
    for event in sorted(bundle["events"], key=lambda e: (e["effectiveDate"], e["seq"])):
        if event["intentId"] not in ("inventory.receiveGoods", "inventory.shipGoods"):
            continue
        p = event["payload"]
        key = f"{p['productId']}::{p.get('warehouse', 'Main')}"
        delta = p["quantity"] if event["intentId"] == "inventory.receiveGoods" else -p["quantity"]
        stock[key] = stock.get(key, 0) + delta
    return stock

def main():
    bundle = json.load(open(sys.argv[1]))
    report = check(bundle)
    report["onHand"] = on_hand(bundle)
    if "--expect-on-hand" in sys.argv:
        claimed = json.load(open(sys.argv[sys.argv.index("--expect-on-hand") + 1]))
        report["claimMatches"] = claimed == report["onHand"]
        if not report["claimMatches"]:
            report["problems"].append("claimed on-hand does not match the movements")
    if "--other" in sys.argv:
        other = json.load(open(sys.argv[sys.argv.index("--other") + 1]))
        report["fork"] = check(other)["head"] != report["head"] or other.get("cellId") != bundle.get("cellId")
    print(json.dumps(report, indent=2))
    sys.exit(1 if report["problems"] else 0)

if __name__ == "__main__":
    main()
