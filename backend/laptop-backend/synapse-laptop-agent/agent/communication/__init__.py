"""Communication modules for the Synapse AI Windows Laptop Agent.

Implements the async HTTP client with timeout, error handling, and safe retry
management (`http_client`, Phases L2.1, L2.2 & L2.4) and configurable
health-check module (`health_check`, Phase L2.3). WebSocket communication
(`websocket_client`) remains a placeholder stub.
"""

from agent.communication.health_check import (
    HealthChecker,
    HealthCheckResult,
    HealthResponseContract,
    HealthStatus,
    HealthValidator,
    validate_health_response,
)
from agent.communication.http_client import (
    HttpClientError,
    HttpConnectionError,
    HttpStatusError,
    HttpTimeoutError,
    RetryPolicy,
    SynapseHttpClient,
    compute_retry_delay,
    parse_retry_after,
)

__all__ = [
    "HealthCheckResult",
    "HealthChecker",
    "HealthResponseContract",
    "HealthStatus",
    "HealthValidator",
    "HttpClientError",
    "HttpConnectionError",
    "HttpStatusError",
    "HttpTimeoutError",
    "RetryPolicy",
    "SynapseHttpClient",
    "compute_retry_delay",
    "parse_retry_after",
    "validate_health_response",
]
