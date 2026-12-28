import os

# Before anything imports keyring: tests, and any program they start, never use the real keychain (on a Mac with
# Lapwing installed each read would put up a password prompt). The fixture below gives tests a working fake.
os.environ["PYTHON_KEYRING_BACKEND"] = "keyring.backends.null.Keyring"

import keyring
import keyring.backend
import keyring.errors
import pytest


class MemoryKeyring(keyring.backend.KeyringBackend):
    priority = 0  # never picked by itself

    def __init__(self):
        super().__init__()
        self.items: dict[tuple[str, str], str] = {}

    def get_password(self, service, username):
        return self.items.get((service, username))

    def set_password(self, service, username, password):
        self.items[service, username] = password

    def delete_password(self, service, username):
        if self.items.pop((service, username), None) is None:
            raise keyring.errors.PasswordDeleteError(username)


keyring.set_keyring(MemoryKeyring())  # also covers code that runs while tests are being collected


@pytest.fixture(autouse=True)
def isolated_keychain():
    """An empty in-memory keychain for each test."""
    keyring.set_keyring(MemoryKeyring())


@pytest.fixture(autouse=True)
def isolated_audit_log(tmp_path, monkeypatch):
    """Never write test tool calls into the user's real ~/.deskpilot/audit.log."""
    monkeypatch.setattr("deskpilot_agent.approvals.AUDIT_LOG", tmp_path / "audit.log")


@pytest.fixture(autouse=True)
def isolated_policies(tmp_path, monkeypatch):
    """Permission rules in a temp file, with an in-memory keychain anchor (never the user's real ones)."""
    from deskpilot_agent import policy

    secrets: dict[str, str] = {}
    monkeypatch.setattr(policy, "POLICY_PATH", tmp_path / "policies.json")
    monkeypatch.setattr(policy, "PHONE_ONLINE", tmp_path / "phone_online")
    monkeypatch.setattr(policy, "get_secret", secrets.get)
    monkeypatch.setattr(policy, "set_secret", secrets.__setitem__)
    monkeypatch.setattr(policy, "_cache", None)
    monkeypatch.setattr(policy, "_screen", None)  # the live screen's cached view of every phone's rules
    monkeypatch.setattr(policy, "_denials", {})
    monkeypatch.setattr(policy, "_on_pause", [])
    monkeypatch.setattr(policy, "PAUSE_AFTER", 0)  # tests that pause set it themselves
    policy.use_phone(None)
    return secrets


@pytest.fixture(autouse=True)
def isolated_invites(tmp_path, monkeypatch):
    """Invites in a temp file (never the user's real ~/.deskpilot/invites.json)."""
    from deskpilot_agent import invites

    monkeypatch.setattr(invites, "PATH", tmp_path / "invites.json")
    monkeypatch.setattr(invites, "STOP_FILE", tmp_path / "guests.stop")
