plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
}

fun readOptionalProperty(name: String, defaultValue: String): String {
    val fromGradle = providers.gradleProperty(name).orNull?.trim()
    if (!fromGradle.isNullOrEmpty()) return fromGradle
    val fromEnv = providers.environmentVariable(name).orNull?.trim()
    if (!fromEnv.isNullOrEmpty()) return fromEnv
    return defaultValue
}

// Placeholder endpoints only — no production secrets or live servers in Phase M1.1.
val devApiBaseUrl = readOptionalProperty(
    name = "SYNAPSE_DEV_API_BASE_URL",
    defaultValue = "http://10.0.2.2:8080/api/v1/",
)
val devWsBaseUrl = readOptionalProperty(
    name = "SYNAPSE_DEV_WS_BASE_URL",
    defaultValue = "ws://10.0.2.2:8080/ws",
)
val prodApiBaseUrl = readOptionalProperty(
    name = "SYNAPSE_PROD_API_BASE_URL",
    defaultValue = "https://api.synapseai.invalid/api/v1/",
)
val prodWsBaseUrl = readOptionalProperty(
    name = "SYNAPSE_PROD_WS_BASE_URL",
    defaultValue = "wss://api.synapseai.invalid/ws",
)

android {
    namespace = "com.synapseai.mobile"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "com.synapseai.mobile"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0-m1.1"

        buildConfigField("long", "CONNECT_TIMEOUT_MS", "15000L")
        buildConfigField("long", "READ_TIMEOUT_MS", "20000L")
        buildConfigField("long", "WRITE_TIMEOUT_MS", "20000L")
    }

    flavorDimensions += "environment"

    productFlavors {
        create("dev") {
            dimension = "environment"
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            resValue("string", "app_name", "Synapse AI (Dev)")
            buildConfigField("String", "APP_ENV", "\"DEV\"")
            buildConfigField("String", "API_BASE_URL", "\"${devApiBaseUrl.replace("\"", "\\\"")}\"")
            buildConfigField("String", "WS_BASE_URL", "\"${devWsBaseUrl.replace("\"", "\\\"")}\"")
            buildConfigField("boolean", "ENABLE_VERBOSE_LOGGING", "true")
        }

        create("prod") {
            dimension = "environment"
            resValue("string", "app_name", "Synapse AI")
            buildConfigField("String", "APP_ENV", "\"PROD\"")
            buildConfigField("String", "API_BASE_URL", "\"${prodApiBaseUrl.replace("\"", "\\\"")}\"")
            buildConfigField("String", "WS_BASE_URL", "\"${prodWsBaseUrl.replace("\"", "\\\"")}\"")
            buildConfigField("boolean", "ENABLE_VERBOSE_LOGGING", "false")
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            isDebuggable = true
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.google.material)

    // Future Retrofit / OkHttp / Coroutines / Serialization dependencies will be added in Phase M1.2+.
    testImplementation(libs.junit)
}
