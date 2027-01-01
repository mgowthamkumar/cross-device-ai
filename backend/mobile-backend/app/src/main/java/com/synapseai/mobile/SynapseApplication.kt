package com.synapseai.mobile

import android.app.Application
import com.synapseai.mobile.di.ServiceContainer

/**
 * Application entry point initializing shared foundation services once per process.
 */
class SynapseApplication : Application() {

    lateinit var container: ServiceContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = ServiceContainer()
        container.logger.i(
            tag = TAG,
            message = "Initialized Synapse Mobile Foundation (env=${container.apiConfig.environment.key}, apiClientConfigured=${container.apiClient.isConfigured})",
        )
    }

    private companion object {
        const val TAG = "App"
    }
}
