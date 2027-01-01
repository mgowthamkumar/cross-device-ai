"""Phase L1.3 tests for configuration validation, secret safety, and logging."""

from __future__ import annotations

import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path

import pytest

from agent.config import ConfigError, REDACTED, load_config
from agent.main import SecretRedactingFilter, configure_logging, main, redact_sensitive_text

CONFIG_ENV_KEYS = (
    "SYNAPSE_ENV",
    "SYNAPSE_AGENT_NAME",
    "SYNAPSE_DEVICE_ID",
    "SYNAPSE_INTEGRATION_HTTP_URL",
    "SYNAPSE_INTEGRATION_WS_URL",
    "SYNAPSE_HEARTBEAT_INTERVAL_SEC",
    "SYNAPSE_REQUEST_TIMEOUT_SEC",
    "SYNAPSE_LOG_LEVEL",
    "SYNAPSE_LOG_DIR",
    "SYNAPSE_LOG_FILENAME",
    "SYNAPSE_LOG_MAX_BYTES",
    "SYNAPSE_LOG_BACKUP_COUNT",
    "SYNAPSE_LOG_TO_CONSOLE",
    "SYNAPSE_AGENT_SECRET",
)


@pytest.fixture(autouse=True)
def _clean_env_and_logging(monkeypatch: pytest.MonkeyPatch):
    for key in CONFIG_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    yield
    root = logging.getLogger()
    for handler in list(root.handlers):
        root.removeHandler(handler)
        handler.close()


def test_production_config_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv("SYNAPSE_DEVICE_ID", "win-laptop-prod-01")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_HTTP_URL", "https://api.synapse.example")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_WS_URL", "wss://api.synapse.example/ws")
    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "INFO")

    config = load_config(load_env_file=False)
    assert config.is_production is True
    assert config.integration_http_url == "https://api.synapse.example"
    assert config.integration_ws_url == "wss://api.synapse.example/ws"


def test_production_rejects_insecure_defaults_and_debug(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_HTTP_URL", "http://insecure.example")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_WS_URL", "ws://insecure.example/ws")
    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "DEBUG")

    with pytest.raises(ConfigError) as exc_info:
        load_config(load_env_file=False)

    message = str(exc_info.value)
    assert "SYNAPSE_DEVICE_ID" in message
    assert "SYNAPSE_INTEGRATION_HTTP_URL" in message
    assert "SYNAPSE_INTEGRATION_WS_URL" in message
    assert "SYNAPSE_LOG_LEVEL" in message


def test_production_requires_explicit_urls(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv("SYNAPSE_DEVICE_ID", "win-laptop-prod-02")

    with pytest.raises(ConfigError) as exc_info:
        load_config(load_env_file=False)

    message = str(exc_info.value)
    assert "SYNAPSE_INTEGRATION_HTTP_URL is required" in message
    assert "SYNAPSE_INTEGRATION_WS_URL is required" in message


def test_loads_env_file_and_respects_process_override(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(
        "SYNAPSE_AGENT_NAME=from-env-file\nSYNAPSE_HEARTBEAT_INTERVAL_SEC=45\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("SYNAPSE_AGENT_NAME", "from-process-env")

    config = load_config(load_env_file=True, env_file=env_file)
    assert config.env_file_loaded is True
    assert config.agent_name == "from-process-env"
    assert config.heartbeat_interval_sec == 45


def test_missing_env_file_uses_defaults(tmp_path: Path) -> None:
    missing_file = tmp_path / "does-not-exist.env"
    config = load_config(load_env_file=True, env_file=missing_file)
    assert config.env_file_loaded is False
    assert config.environment == "development"


def test_rejects_url_credentials_and_bad_filename(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SYNAPSE_INTEGRATION_HTTP_URL", "https://user:pass123@api.example")
    monkeypatch.setenv("SYNAPSE_LOG_FILENAME", "../escape.txt")
    monkeypatch.setenv("SYNAPSE_REQUEST_TIMEOUT_SEC", "nan")
    monkeypatch.setenv("SYNAPSE_LOG_TO_CONSOLE", "maybe")

    with pytest.raises(ConfigError) as exc_info:
        load_config(load_env_file=False)

    message = str(exc_info.value)
    assert "must not embed credentials" in message
    assert "SYNAPSE_LOG_FILENAME" in message
    assert "SYNAPSE_REQUEST_TIMEOUT_SEC" in message
    assert "SYNAPSE_LOG_TO_CONSOLE" in message


def test_rejects_short_secret_without_leaking_value(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    short_secret = "tiny1"
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", short_secret)

    with pytest.raises(ConfigError) as exc_info:
        load_config(load_env_file=False)

    assert short_secret not in str(exc_info.value)
    assert "SYNAPSE_AGENT_SECRET" in str(exc_info.value)


def test_secret_never_appears_in_repr_or_safe_dict(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret_val = "super-secret-value-98765"
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", secret_val)

    config = load_config(load_env_file=False)
    assert secret_val not in repr(config)
    safe = config.to_safe_dict()
    assert safe["agent_secret"] == REDACTED
    assert secret_val not in str(safe)


def test_secret_redacting_filter_masks_patterns() -> None:
    custom_secret = "UltraSecretKey_42"
    raw = (
        f"auth=Bearer abc.def.ghi token=tok123 password=hunter2 "
        f"api_key=k999 url=https://alice:pw99@host.local custom={custom_secret}"
    )
    sanitized = redact_sensitive_text(raw, (custom_secret,))
    for leaked in ("abc.def.ghi", "tok123", "hunter2", "k999", "alice:pw99", custom_secret):
        assert leaked not in sanitized
    assert REDACTED in sanitized

    record = logging.LogRecord(
        name="synapse.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Connected with secret=%s",
        args=(custom_secret,),
        exc_info=None,
    )
    filt = SecretRedactingFilter((custom_secret,))
    assert filt.filter(record) is True
    assert custom_secret not in record.getMessage()


def test_logging_level_secret_masking_and_rotation(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    secret_val = "MyTopSecretToken_ABC"
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", secret_val)
    monkeypatch.setenv("SYNAPSE_LOG_DIR", str(tmp_path))
    monkeypatch.setenv("SYNAPSE_LOG_FILENAME", "rotating.log")
    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "INFO")
    monkeypatch.setenv("SYNAPSE_LOG_MAX_BYTES", "1024")
    monkeypatch.setenv("SYNAPSE_LOG_BACKUP_COUNT", "2")
    monkeypatch.setenv("SYNAPSE_LOG_TO_CONSOLE", "false")

    config = load_config(load_env_file=False)
    assert configure_logging(config) is True

    root = logging.getLogger()
    rotating_handlers = [h for h in root.handlers if isinstance(h, RotatingFileHandler)]
    assert len(rotating_handlers) == 1
    assert rotating_handlers[0].maxBytes == 1024
    assert rotating_handlers[0].backupCount == 2

    test_logger = logging.getLogger("synapse.test")
    test_logger.debug("debug-should-not-appear")
    for idx in range(30):
        test_logger.info("entry-%02d payload=%s", idx, secret_val + ("x" * 40))

    log_path = tmp_path / "rotating.log"
    backup_path = tmp_path / "rotating.log.1"
    assert log_path.is_file()
    assert backup_path.is_file()

    combined = log_path.read_text(encoding="utf-8") + backup_path.read_text(encoding="utf-8")
    assert "debug-should-not-appear" not in combined
    assert secret_val not in combined
    assert REDACTED in combined


def test_configure_logging_falls_back_when_log_dir_unwritable(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    # A regular file path cannot be used as a directory -> triggers OSError safely.
    file_blocker = tmp_path / "not-a-dir"
    file_blocker.write_text("blocker", encoding="utf-8")

    monkeypatch.setenv("SYNAPSE_LOG_DIR", str(file_blocker))
    monkeypatch.setenv("SYNAPSE_LOG_TO_CONSOLE", "true")

    config = load_config(load_env_file=False)
    assert configure_logging(config) is False


def test_main_returns_code_2_on_invalid_config(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "staging")
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", "bad")

    exit_code = main(load_env_file=False)
    captured = capsys.readouterr()

    assert exit_code == 2
    assert "Configuration error" in captured.err
    assert "SYNAPSE_ENV" in captured.err
    assert "bad" not in captured.err


def test_secret_redaction_handles_json_basic_quotes_and_query_params() -> None:
    raw = (
        '{"password": "my multi word pass", \'api_key\': \'k-json-77\'} '
        'Authorization: Basic dXNlcjpwYXNz '
        'url=https://api.example/ws?token=qtok99&room=alpha'
    )
    sanitized = redact_sensitive_text(raw)
    for leaked in ("my multi word pass", "k-json-77", "dXNlcjpwYXNz", "qtok99"):
        assert leaked not in sanitized
    assert "room=alpha" in sanitized
    assert REDACTED in sanitized


def test_traceback_redacts_secrets_in_file_log(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    secret_val = "TracebackSecret_XYZ789"
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", secret_val)
    monkeypatch.setenv("SYNAPSE_LOG_DIR", str(tmp_path))
    monkeypatch.setenv("SYNAPSE_LOG_FILENAME", "exc.log")
    monkeypatch.setenv("SYNAPSE_LOG_TO_CONSOLE", "false")

    config = load_config(load_env_file=False)
    assert configure_logging(config) is True

    try:
        raise RuntimeError(f"boom with token={secret_val}")
    except RuntimeError:
        logging.getLogger("synapse.test").exception("Unhandled test error")

    content = (tmp_path / "exc.log").read_text(encoding="utf-8")
    assert secret_val not in content
    assert REDACTED in content


@pytest.mark.parametrize("bad_url", ["https://api.example:99999", "https://api.example:abc"])
def test_rejects_invalid_url_ports(
    monkeypatch: pytest.MonkeyPatch, bad_url: str
) -> None:
    monkeypatch.setenv("SYNAPSE_INTEGRATION_HTTP_URL", bad_url)
    with pytest.raises(ConfigError, match="port"):
        load_config(load_env_file=False)


@pytest.mark.parametrize("bad_name", ["CON.log", "NUL.log", "COM1.log", "trailing.log."])
def test_rejects_windows_reserved_log_filenames(
    monkeypatch: pytest.MonkeyPatch, bad_name: str
) -> None:
    monkeypatch.setenv("SYNAPSE_LOG_FILENAME", bad_name)
    with pytest.raises(ConfigError, match="SYNAPSE_LOG_FILENAME"):
        load_config(load_env_file=False)


@pytest.mark.parametrize("placeholder", ["changeme", "your-secret-here", "dev-secret"])
def test_production_rejects_placeholder_secret_without_leaking(
    monkeypatch: pytest.MonkeyPatch, placeholder: str
) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv("SYNAPSE_DEVICE_ID", "win-laptop-prod-09")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_HTTP_URL", "https://api.synapse.example")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_WS_URL", "wss://api.synapse.example/ws")
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", placeholder)

    with pytest.raises(ConfigError) as exc_info:
        load_config(load_env_file=False)

    assert "placeholder" in str(exc_info.value)
    assert placeholder not in str(exc_info.value)


def test_main_redacts_unexpected_startup_exception(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    secret_val = "StartupBoomSecret_321"
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", secret_val)

    def _boom(_cfg: object) -> bool:
        raise RuntimeError(f"failed with {secret_val}")

    monkeypatch.setattr("agent.main.configure_logging", _boom)
    exit_code = main(load_env_file=False)
    captured = capsys.readouterr()

    assert exit_code == 1
    assert "Startup failure" in captured.err
    assert secret_val not in captured.err
    assert REDACTED in captured.err
