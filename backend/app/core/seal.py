"""The seal on the outside-agents choice in settings.json: an HMAC whose key lives in the system keychain, so a change
made to the file outside the app cannot turn outside agents on. FormDeck 0.46.3's core/seal.py with this app's names.
With no system keyring at all nothing can be sealed, so a stored Allowed reads as Ask."""
import hashlib
import hmac
import json
import secrets
import sys

SERVICE = "FormMorpheus"
ACCOUNT = "settings-seal"
FIELD = "seal"
_CACHE: dict = {"tried": False, "available": False, "key": None}


def reset() -> None:
    _CACHE.update(tried=False, available=False, key=None)


def _no_ld_probe() -> None:
    if sys.platform.startswith("linux"):
        import ctypes.util

        if hasattr(ctypes.util, "_findLib_ld"):
            ctypes.util._findLib_ld = lambda name: None


def _ring():
    _no_ld_probe()
    import keyring

    return keyring


def _load(create: bool) -> bytes | None:
    if _CACHE["tried"] and (_CACHE["key"] is not None or not _CACHE["available"] or not create):
        return _CACHE["key"]
    _CACHE["tried"] = True
    try:
        ring = _ring()
        stored = ring.get_password(SERVICE, ACCOUNT)
        if not stored and create:
            ring.set_password(SERVICE, ACCOUNT, secrets.token_hex(32))
            stored = ring.get_password(SERVICE, ACCOUNT)
        key = bytes.fromhex(stored) if stored else None
    except Exception:
        key = None
        create = True
    if create and key is None:
        # a keyring that refuses the key or does not keep it cannot seal anything, so it counts as none
        _CACHE.update(available=False, key=None)
        return None
    _CACHE.update(available=True, key=key)
    return key


def available() -> bool:
    _load(False)
    return _CACHE["available"]


def ready() -> bool:
    """True when the key is in the keyring, made now if need be, so a choice can be sealed."""
    return _load(True) is not None


def sealed(values: dict) -> dict:
    blocked = {"agentsBlocked": True} if values.get("agentsBlocked") is True else {}
    return {"agentsAllowed": bool(values.get("agentsAllowed")), **blocked}


def digest(values: dict, key: bytes) -> str:
    body = json.dumps(sealed(values), sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hmac.new(key, body.encode("utf-8"), hashlib.sha256).hexdigest()


def loosened(values: dict) -> bool:
    return sealed(values)["agentsAllowed"]


def effective(stored: dict) -> dict:
    out = {k: v for k, v in stored.items() if k != FIELD}
    key = _load(False)
    if not _CACHE["available"]:
        # fail closed: with no keyring a yes in the file cannot be told apart from one written outside the app
        held = {"agentsAllowed": False} if loosened(stored) else {}
        return {**out, **held, "seal": "unavailable", "sealBroken": False}
    mark = stored.get(FIELD)
    if key is not None and isinstance(mark, str) and hmac.compare_digest(mark, digest(stored, key)):
        return {**out, "seal": "ok", "sealBroken": False}
    if not loosened(stored):
        return {**out, "seal": "unsealed", "sealBroken": False}
    out["agentsAllowed"] = False
    return {**out, "seal": "broken", "sealBroken": True}


def sign(merged: dict) -> dict:
    key = _load(True)
    if key is None:
        return {k: v for k, v in merged.items() if k != FIELD}
    return {**merged, FIELD: digest(merged, key)}
