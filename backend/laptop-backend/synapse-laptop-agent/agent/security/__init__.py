"""Security abstractions for the Synapse AI Windows Laptop Agent (Phase L2.5).

Provides credential-provider, Bearer-token auth, token-refresh, and
request-signing preparation interfaces without inventing a production backend
authentication protocol or pretending OS Credential Manager is implemented.
"""

from agent.security.auth import (
    SENSITIVE_HEADER_NAMES,
    SENSITIVE_QUERY_PARAMS,
    AuthStrategy,
    AuthenticationError,
    BearerTokenAuth,
    ExpiredCredentialError,
    MissingCredentialError,
    RequestSigner,
    TokenRefreshError,
    TokenRefresher,
    ensure_no_token_in_query,
    redact_headers,
)
from agent.security.credentials import (
    CredentialError,
    CredentialExpiredError,
    CredentialMissingError,
    CredentialProvider,
    CredentialRecord,
    EnvCredentialProvider,
)

__all__ = [
    "AuthStrategy",
    "AuthenticationError",
    "BearerTokenAuth",
    "CredentialError",
    "CredentialExpiredError",
    "CredentialMissingError",
    "CredentialProvider",
    "CredentialRecord",
    "EnvCredentialProvider",
    "ExpiredCredentialError",
    "MissingCredentialError",
    "RequestSigner",
    "SENSITIVE_HEADER_NAMES",
    "SENSITIVE_QUERY_PARAMS",
    "TokenRefreshError",
    "TokenRefresher",
    "ensure_no_token_in_query",
    "redact_headers",
]
