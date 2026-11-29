"""The person's standing choice for outside agents: ask (the default: nothing changes until the person says yes in the
window), allowed or blocked. Kept in settings.json beside libraryDir and sealed (core/seal.py), as FormDeck keeps it."""
from app.core import config, seal

CHOICES = ("ask", "allowed", "blocked")


class NeedsKeyring(ValueError):
    """Allowed cannot be kept: with no system keyring it could not be sealed, and an unsealed yes reads as Ask."""


def can_allow() -> bool:
    return seal.available()


def state() -> dict:
    s = seal.effective(config.read_settings())
    value = "blocked" if s.get("agentsBlocked") is True else "allowed" if s.get("agentsAllowed") is True else "ask"
    return {"choice": value, "changedOutside": bool(s.get("sealBroken")), "seal": s.get("seal"), "keyring": s.get("seal") != "unavailable"}


def choice() -> str:
    return state()["choice"]


def set_choice(value: str) -> dict:
    if value not in CHOICES:
        raise ValueError(f"The choice is one of {', '.join(CHOICES)}.")
    if value == "allowed" and not seal.ready():
        raise NeedsKeyring("Allowed needs a system keyring on this computer, and none was found, so outside agents keep asking.")
    mark = {"allowed": {"agentsAllowed": True}, "blocked": {"agentsBlocked": True}}.get(value, {})

    def change(settings: dict) -> dict:
        stored = {k: v for k, v in settings.items() if k not in ("agentsAllowed", "agentsBlocked", seal.FIELD)}
        return seal.sign({**stored, **mark})

    config.update_settings(change)
    return state()
