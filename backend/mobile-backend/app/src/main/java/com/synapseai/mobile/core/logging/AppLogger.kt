package com.synapseai.mobile.core.logging

/**
 * Centralized logging contract decoupled from Android framework classes so core code stays unit-testable.
 */
interface AppLogger {
    val minLevel: LogLevel

    fun log(level: LogLevel, tag: String, message: String, throwable: Throwable? = null)

    fun v(tag: String, message: String) = log(LogLevel.VERBOSE, tag, message)

    fun d(tag: String, message: String) = log(LogLevel.DEBUG, tag, message)

    fun i(tag: String, message: String) = log(LogLevel.INFO, tag, message)

    fun w(tag: String, message: String, throwable: Throwable? = null) =
        log(LogLevel.WARN, tag, message, throwable)

    fun e(tag: String, message: String, throwable: Throwable? = null) =
        log(LogLevel.ERROR, tag, message, throwable)
}

/**
 * Masks sensitive key/value patterns before emitting log messages.
 */
object LogSanitizer {
    private val sensitivePattern = Regex(
        pattern = """(authorization|token|password|secret|api[_-]?key|pin)(\s*[:=]\s*)([^\s,;]+)""",
        option = RegexOption.IGNORE_CASE,
    )

    fun redact(raw: String): String =
        sensitivePattern.replace(raw) { match ->
            "${match.groupValues[1]}${match.groupValues[2]}[REDACTED]"
        }
}
