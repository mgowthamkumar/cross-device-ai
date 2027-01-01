"""Smoke tests for the Phase L1.1 synapse-laptop-agent scaffold."""

from __future__ import annotations

import importlib
import logging
from pathlib import Path

import pytest

from agent import __phase__, __version__
from agent.config import AgentConfig, load_config
from agent.main import main


@pytest.mark.parametrize(
    "module_name",
    [
        "agent",
        "agent.config",
        "agent.main",
        "agent.communication",
        "agent.device",
        "agent.execution",
        "agent.security",
        "agent.service",
    ],
)
def test_scaffold_modules_importable(module_name: str) -> None:
    module = importlib.import_module(module_name)
    assert module is not None


def test_package_metadata() -> None:
    assert __version__ == "0.1.0"
    assert __phase__ == "L1.3"


def test_load_config_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    for key in (
        "SYNAPSE_AGENT_NAME",
        "SYNAPSE_ENV",
        "SYNAPSE_DEVICE_ID",
        "SYNAPSE_INTEGRATION_HTTP_URL",
        "SYNAPSE_INTEGRATION_WS_URL",
        "SYNAPSE_HEARTBEAT_INTERVAL_SEC",
        "SYNAPSE_REQUEST_TIMEOUT_SEC",
        "SYNAPSE_LOG_LEVEL",
        "SYNAPSE_LOG_DIR",
        "SYNAPSE_LOG_FILENAME",
    ):
        monkeypatch.delenv(key, raising=False)

    config = load_config(load_env_file=False)
    assert isinstance(config, AgentConfig)
    assert config.agent_name == "synapse-laptop-agent"
    assert config.environment == "development"
    assert config.heartbeat_interval_sec == 30
    assert config.request_timeout_sec == 10.0
    assert config.log_level == "INFO"


def test_load_config_env_overrides(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("SYNAPSE_AGENT_NAME", "atlas-win-agent")
    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "debug")
    monkeypatch.setenv("SYNAPSE_HEARTBEAT_INTERVAL_SEC", "15")
    monkeypatch.setenv("SYNAPSE_REQUEST_TIMEOUT_SEC", "5.5")
    monkeypatch.setenv("SYNAPSE_LOG_DIR", str(tmp_path))

    config = load_config(load_env_file=False)
    assert config.agent_name == "atlas-win-agent"
    assert config.log_level == "DEBUG"
    assert config.heartbeat_interval_sec == 15
    assert config.request_timeout_sec == 5.5
    assert config.log_dir == tmp_path


def test_load_config_rejects_invalid_values(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "VERBOSE")
    with pytest.raises(ValueError, match="SYNAPSE_LOG_LEVEL"):
        load_config(load_env_file=False)

    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "INFO")
    monkeypatch.setenv("SYNAPSE_HEARTBEAT_INTERVAL_SEC", "0")
    with pytest.raises(ValueError, match="SYNAPSE_HEARTBEAT_INTERVAL_SEC"):
        load_config(load_env_file=False)


def test_main_exits_cleanly_and_writes_log(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("SYNAPSE_LOG_DIR", str(tmp_path))
    monkeypatch.setenv("SYNAPSE_LOG_FILENAME", "test-agent.log")

    exit_code = main(load_env_file=False)
    for handler in list(logging.getLogger().handlers):
        logging.getLogger().removeHandler(handler)
        handler.close()

    assert exit_code == 0
    log_path = tmp_path / "test-agent.log"
    assert log_path.is_file()
    content = log_path.read_text(encoding="utf-8")
    assert "Phase L1.3" in content
