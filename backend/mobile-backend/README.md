# Synapse AI — Android Mobile Backend (Phase M1.1 Foundation)

Kotlin + Gradle Kotlin DSL foundation for the **Android companion backend** inside `backend/mobile-backend/` (Member 1 scope).

> **Current Status:** Phase M1.1 — Project Foundation only. No live network calls, authentication, device pairing, WebSocket relay, or voice pipelines are implemented yet.

## Requirements & Local Toolchain

- **OS:** Windows 11
- **Language:** Kotlin `2.1.0`
- **JDK:** OpenJDK 17 (`D:\Synapse-Development\java\jdk-17`)
- **Android SDK:** `D:\Android`
  - `compileSdk`: `36` (`platforms/android-36`)
  - `targetSdk`: `36`
  - `minSdk`: `26` (Android 8.0+ for modern security, Keystore, and notification foundations)
  - `buildToolsVersion`: `36.0.0`
  - `platform-tools`: `37.0.3`
- **Gradle:** `8.11.1` (via included Gradle Wrapper)
- **Android Gradle Plugin (AGP):** `8.9.1`

## Application Identifiers & Environments

Configured via Gradle product flavors (`environment` dimension):

| Flavor | Application ID | App Name | Default Placeholder API URL | Verbose Logging |
| :--- | :--- | :--- | :--- | :--- |
| `dev` | `com.synapseai.mobile.dev` | Synapse AI (Dev) | `http://10.0.2.2:8080/api/v1/` | Enabled |
| `prod` | `com.synapseai.mobile` | Synapse AI | `https://api.synapseai.invalid/api/v1/` | Disabled |

Override non-secret base URLs via `local.properties`, Gradle properties (`-PSYNAPSE_DEV_API_BASE_URL=...`), or environment variables. Do **not** commit real secrets, API keys, or credentials.

Network security:
- `app/src/main/res/xml/network_security_config.xml` enforces HTTPS-only in production.
- `app/src/dev/res/xml/network_security_config.xml` permits cleartext HTTP solely to loopback/emulator hosts (`10.0.2.2`, `localhost`, `127.0.0.1`) during local development.

## Folder Structure

```text
backend/mobile-backend/
├── build.gradle.kts                      # Root Gradle Kotlin DSL build
├── settings.gradle.kts                   # Project settings & repository config
├── gradle.properties                     # JVM & AndroidX build flags
├── local.properties.example              # Safe SDK path template (copy to local.properties)
├── gradlew / gradlew.bat                 # Gradle 8.11.1 wrapper scripts
├── gradle/
│   ├── libs.versions.toml                # Centralized version catalog
│   └── wrapper/                          # Wrapper JAR & properties
└── app/
    ├── build.gradle.kts                  # Module config, SDKs, dev/prod flavors, BuildConfig
    ├── proguard-rules.pro                # Base R8 / ProGuard rules
    └── src/
        ├── main/
        │   ├── AndroidManifest.xml
        │   ├── res/                      # Theme, colors, strings, prod network security config
        │   └── java/com/synapseai/mobile/
        │       ├── SynapseApplication.kt # Process-level ServiceContainer initialization
        │       ├── MainActivity.kt       # Minimal environment/status host screen (no net logic)
        │       ├── di/
        │       │   └── ServiceContainer.kt
        │       └── core/
        │           ├── config/           # AppEnvironment, ApiEndpoints, ApiConfig, EnvironmentConfigProvider
        │           ├── logging/          # LogLevel, AppLogger, LogSanitizer, AndroidAppLogger
        │           ├── model/            # ApiResponse, ApiError, ApiErrorCode, ConnectionState
        │           └── network/          # ApiRequest, ApiClient, ApiClientFactory, NetworkErrorMapper,
        │                                 # UnconfiguredApiClient, NetworkContracts
        ├── dev/res/xml/
        │   └── network_security_config.xml
        └── test/java/com/synapseai/mobile/core/
            └── FoundationUnitTest.kt
```

## Setup & Common Commands (PowerShell)

```powershell
# 1. Copy local.properties.example -> local.properties if needed and confirm sdk.dir=D\:\\Android
cd backend\mobile-backend
$env:JAVA_HOME = "D:\Synapse-Development\java\jdk-17"
$env:ANDROID_HOME = "D:\Android"

# 2. Run unit tests
.\gradlew.bat testDevDebugUnitTest

# 3. Build dev debug APK
.\gradlew.bat assembleDevDebug

# 4. Install on connected Android device
D:\Android\platform-tools\adb.exe install -r app\build\outputs\apk\dev\debug\app-dev-debug.apk
```

## Future Phase Readiness (Not Implemented Yet)

- **Phase M1.2 (Networking):** Replace `UnconfiguredApiClient` inside `ApiClientFactory` with an OkHttp + Retrofit adapter implementing `ApiClient`.
- **Auth & Device Pairing:** Implement `AuthApiContract` and `DevicePairingContract` using `ApiEndpoints.Auth` and `ApiEndpoints.Pairing`.
- **Real-Time Relay:** Implement `WebSocketClientContract` using `ConnectionState` and `ApiConfig.wsBaseUrl`.
- **Voice Pipeline:** Implement `VoicePipelineContract` using `ApiEndpoints.Voice`.
