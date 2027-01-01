"""Communication modules for the Synapse AI Windows Laptop Agent.

Phase L2.1 implements the asynchronous HTTP client foundation (`http_client`).
WebSocket communication (`websocket_client`) is a placeholder reserved for
Phase L2.2.
"""

from agent.communication.http_client import (
    HttpClientError,
    HttpConnectionError,
    HttpStatusError,
    HttpTimeoutError,
    SynapseHttpClient,
)

__all__ = [
    "HttpClientError",
    "HttpConnectionError",
    "HttpStatusError",
    "HttpTimeoutError",
    "SynapseHttpClient",
]
