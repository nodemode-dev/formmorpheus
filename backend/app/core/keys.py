"""Where FormMorpheus keeps keys: the family's shared key store (form_secrets.py, copied unchanged), set up once per
engine, and the keys this app kept in the system keychain under its old service name moved into it on first use.

The store answers with the system keychain first; only where none answers does it use an AES-GCM file in the data
folder, its key in the user config folder. On Android the app hands in a key the Android Keystore unwrapped, and
form_secrets is configured with it before anything here runs. A store that cannot be used raises SecretsError, which
callers report in their own words; it is never read as "no key"."""
import logging
import threading

from app.core import config, form_secrets, key_index

APP_ID = "formmorpheus"
LEGACY_SERVICE = "FormMorpheus"
LEGACY = {"comfy": "comfy-key", "voice-local": "voice-local-key", "voice-online": "voice-online-key"}
SecretsError = form_secrets.SecretsError

log = logging.getLogger("formmorpheus")
_lock = threading.Lock()
_moved = {"done": False}


def _configured() -> bool:
    try:
        form_secrets.store()
    except form_secrets.SecretsError:
        return False
    return True


def _legacy_ring():
    try:
        import keyring
        from keyring.backends import fail, null

        ring = keyring.get_keyring()
    except Exception:
        return None
    if isinstance(ring, (fail.Keyring, null.Keyring)) or getattr(ring, "priority", 1) <= 0:
        return None
    return ring


def _move_legacy() -> None:
    ring = _legacy_ring()
    if ring is None:
        return
    for name, account in LEGACY.items():
        try:
            old = ring.get_password(LEGACY_SERVICE, account)
        except Exception:
            continue
        if not old:
            continue
        try:
            form_secrets.migrate_plain(name, old)
        except form_secrets.SecretsError as err:
            log.warning("a key kept before 0.81.0 (%s) stays where it was: %s", name, err)
            continue
        try:
            ring.delete_password(LEGACY_SERVICE, account)
        except Exception:
            log.warning("a key kept before 0.81.0 (%s) was moved, and its old copy could not be removed", name)


def _set_up() -> None:
    with _lock:
        if not _configured():
            form_secrets.configure(APP_ID, config.data_dir())


def ready() -> None:
    """Configures the store for this engine (unless the Android start already did) and moves the old keys, once."""
    _set_up()
    with _lock:
        if not _moved["done"]:
            _moved["done"] = True
            _move_legacy()


def get(name: str) -> str | None:
    ready()
    return key_index.get(name)


def put(name: str, value: str) -> None:
    ready()
    key_index.put(name, value)


def drop(name: str) -> None:
    ready()
    key_index.delete(name)


def summary(name: str) -> tuple[bool, str]:
    """Whether a key is saved, and its last four characters, without opening the keychain."""
    ready()
    return key_index.summary(name)


def adopt() -> None:
    """For Preferences: asks again for the names of the keys saved before, when the keychain refused at first."""
    try:
        ready()
        key_index.adopt()
    except (form_secrets.SecretsError, OSError) as err:
        log.warning("the keys saved before could not be listed: %s", err)


def where() -> dict:
    _set_up()
    return {"store": "system"} if key_index.store() == "system" else form_secrets.where()
