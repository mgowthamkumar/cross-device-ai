package com.synapseai.mobile

import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.setPadding

/**
 * Minimal Phase M1.1 host activity displaying foundation readiness and environment metadata.
 * Contains zero networking logic; all config and services live inside [SynapseApplication.container].
 */
class MainActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val container = (application as SynapseApplication).container
        val config = container.apiConfig

        val density = resources.displayMetrics.density
        fun dp(value: Int): Int = (value * density).toInt()

        val root = ScrollView(this).apply {
            setBackgroundColor(ContextCompat.getColor(context, R.color.synapse_canvas))
            isFillViewport = true
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20))
        }

        ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(
                dp(20) + bars.left,
                dp(24) + bars.top,
                dp(20) + bars.right,
                dp(24) + bars.bottom,
            )
            insets
        }

        val badge = TextView(this).apply {
            text = "ENV: ${config.environment.key}  •  API ${Build.VERSION.SDK_INT}"
            setTextColor(ContextCompat.getColor(context, R.color.synapse_accent_emerald))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            typeface = Typeface.MONOSPACE
            setPadding(dp(12), dp(6), dp(12), dp(6))
            background = GradientDrawable().apply {
                setColor(ContextCompat.getColor(context, R.color.synapse_surface_raised))
                setStroke(dp(1), ContextCompat.getColor(context, R.color.synapse_border))
                cornerRadius = dp(999).toFloat()
            }
        }
        val badgeParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply { bottomMargin = dp(16) }

        val title = TextView(this).apply {
            text = getString(R.string.foundation_title)
            setTextColor(ContextCompat.getColor(context, R.color.synapse_text_primary))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }

        val subtitle = TextView(this).apply {
            text = getString(R.string.foundation_subtitle)
            setTextColor(ContextCompat.getColor(context, R.color.synapse_accent_blue))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setPadding(0, dp(4), 0, dp(20))
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16))
            background = GradientDrawable().apply {
                setColor(ContextCompat.getColor(context, R.color.synapse_surface))
                setStroke(dp(1), ContextCompat.getColor(context, R.color.synapse_border))
                cornerRadius = dp(16).toFloat()
            }
        }

        fun addRow(label: String, value: String, monospace: Boolean = false) {
            val labelView = TextView(this).apply {
                text = label
                setTextColor(ContextCompat.getColor(context, R.color.synapse_text_muted))
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            }
            val valueView = TextView(this).apply {
                text = value
                setTextColor(ContextCompat.getColor(context, R.color.synapse_text_primary))
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                typeface = if (monospace) Typeface.MONOSPACE else Typeface.DEFAULT
                setPadding(0, dp(2), 0, dp(12))
            }
            card.addView(labelView)
            card.addView(valueView)
        }

        addRow("Application ID", packageName, monospace = true)
        addRow("Version", config.apiClientVersion, monospace = true)
        addRow("Configured API Base URL (Placeholder)", config.apiBaseUrl, monospace = true)
        addRow("Configured WebSocket URL (Placeholder)", config.wsBaseUrl, monospace = true)
        addRow("API Client Integrated", if (container.apiClient.isConfigured) "Yes" else "No (Phase M1.1 stub)")
        addRow("Verbose Logging", if (config.enableVerboseLogging) "Enabled (DEV)" else "Disabled (PROD)")

        val notice = TextView(this).apply {
            text = getString(R.string.foundation_notice)
            setTextColor(ContextCompat.getColor(context, R.color.synapse_text_secondary))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setPadding(0, dp(18), 0, 0)
        }

        content.addView(badge, badgeParams)
        content.addView(title)
        content.addView(subtitle)
        content.addView(card)
        content.addView(notice)
        root.addView(content)
        setContentView(root)
    }
}
