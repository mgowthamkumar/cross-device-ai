package com.synapseai.mobile.core.logging

import android.util.Log

/**
 * Android Logcat implementation of [AppLogger].
 * Filters below [minLevel] and sanitizes sensitive field values automatically.
 */
class AndroidAppLogger(
    override val minLevel: LogLevel,
    private val tagPrefix: String = "Synapse",
) : AppLogger {

    override fun log(level: LogLevel, tag: String, message: String, throwable: Throwable?) {
        if (level.priority < minLevel.priority) return
        val fullTag = "$tagPrefix/$tag".take(23)
        val safeMessage = LogSanitizer.redact(message)

        when (level) {
            LogLevel.VERBOSE -> Log.v(fullTag, safeMessage, throwable)
            LogLevel.DEBUG -> Log.d(fullTag, safeMessage, throwable)
            LogLevel.INFO -> Log.i(fullTag, safeMessage, throwable)
            LogLevel.WARN -> Log.w(fullTag, safeMessage, throwable)
            LogLevel.ERROR -> Log.e(fullTag, safeMessage, throwable)
        }
    }
}
