"""Entry point for the Synapse AI Windows Laptop Agent (Phase L1.1 scaffold).

This phase only validates configuration, initializes logging, and confirms the
modular package layout is ready. Remote execution, authentication, WebSocket/HTTP
clients, Windows UI automation, and WinSW service installation are intentionally
deferred to later phases.
"""

from __future__ import annotations

import logging
import platform
import sys

from agent import __phase__, __version__
from agent.config import AgentConfig, load_config

logger = logging.getLogger("synapse.laptop_agent")


def configure_logging(config: AgentConfig) -> None:
    """Configure console and file logging under ``config.log_dir``."""
    config.log_dir.mkdir(parents=True, exist_ok=True)
    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    root_logger = logging.getLogger()
    root_logger.setLevel(getattr(logging, config.log_level))

    for handler in list(root_logger.handlers):
        root_logger.removeHandler(handler)
        handler.close()

    stream_handler = logging.StreamHandler(sys.stdout)
    stream_handler.setFormatter(formatter)

    file_handler = logging.FileHandler(config.log_file_path, encoding="utf-8")
    file_handler.setFormatter(formatter)

    root_logger.addHandler(stream_handler)
    root_logger.addHandler(file_handler)


def main(*, load_env_file: bool = True) -> int:
    """Bootstrap the Phase L1.1 scaffold and exit cleanly."""
    config = load_config(load_env_file=load_env_file)
    configure_logging(config)

    logger.info(
        "Starting %s v%s (Phase %s) | env=%s | python=%s | os=%s",
        config.agent_name,
        __version__,
        __phase__,
        config.environment,
        platform.python_version(),
        platform.platform(),
    )
    logger.info(
        "Scaffold ready for device_id=%s (http_target=%s, ws_target=%s)",
        config.device_id,
        config.integration_http_url,
        config.integration_ws_url,
    )
    logger.info(
        "Phase L1.1 active: networking, authentication, execution, UI automation, "
        "and Windows service installation are not enabled yet."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
