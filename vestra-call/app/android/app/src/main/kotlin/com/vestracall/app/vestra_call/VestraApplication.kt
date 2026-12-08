package com.vestracall.app.vestra_call

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.os.Build
import android.os.Bundle
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.embedding.engine.FlutterEngineCache
import io.flutter.plugin.common.MethodChannel

class VestraApplication : Application(), Application.ActivityLifecycleCallbacks {
    lateinit var engine: FlutterEngine
        private set

    private lateinit var sessionChannel: MethodChannel
    var callActivity: MainActivity? = null
        private set
    var inCall: Boolean = false
        private set

    /** Skip automatic picture-in-picture while the capture consent is up. */
    var suppressPip: Boolean = false
        private set

    override fun onCreate() {
        super.onCreate()
        registerActivityLifecycleCallbacks(this)
        engine = FlutterEngine(this)
        FlutterEngineCache.getInstance().put(ENGINE_ID, engine)
        sessionChannel = MethodChannel(engine.dartExecutor.binaryMessenger, CHANNEL)
        sessionChannel.setMethodCallHandler { call, result ->
            when (call.method) {
                "setInCall" -> {
                    val args = call.arguments as? Map<*, *>
                    val active = args?.get("active") as? Boolean ?: false
                    val camera = args?.get("camera") as? Boolean ?: false
                    val microphone = args?.get("microphone") as? Boolean ?: false
                    setInCall(active, camera, microphone)
                    result.success(null)
                }
                "enterPip" -> {
                    val activity = callActivity
                    if (activity == null) {
                        result.error("no_activity", "Окно звонка сейчас не на экране.", null)
                    } else {
                        result.success(activity.enterCallPip())
                    }
                }
                "setSuppressPip" -> {
                    suppressPip = call.arguments == true
                    result.success(null)
                }
                "startScreenShare" -> startScreenShare(result)
                "stopScreenShare" -> {
                    stopService(Intent(this, ScreenShareService::class.java))
                    suppressPip = false
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
    }

    fun setInCall(active: Boolean, camera: Boolean, microphone: Boolean) {
        inCall = active
        val intent = Intent(this, CallForegroundService::class.java)
        if (active) {
            intent.putExtra(CallForegroundService.EXTRA_CAMERA, camera)
            intent.putExtra(CallForegroundService.EXTRA_MICROPHONE, microphone)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        } else {
            stopService(intent)
            stopService(Intent(this, ScreenShareService::class.java))
            suppressPip = false
        }
    }

    private fun startScreenShare(result: MethodChannel.Result) {
        if (ScreenShareService.running) {
            result.success(true)
            return
        }
        ScreenShareService.deliver = { ok -> result.success(ok) }
        val intent = Intent(this, ScreenShareService::class.java)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        } catch (error: Exception) {
            ScreenShareService.deliver = null
            result.success(false)
        }
    }

    fun notifyPipChanged(inPip: Boolean) {
        sessionChannel.invokeMethod("onPipChanged", inPip)
    }

    override fun onActivityStarted(activity: Activity) {
        if (activity is MainActivity) callActivity = activity
    }

    override fun onActivityResumed(activity: Activity) {
        if (activity is MainActivity) callActivity = activity
    }

    override fun onActivityDestroyed(activity: Activity) {
        if (callActivity == activity) callActivity = null
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit

    override fun onActivityPaused(activity: Activity) = Unit

    override fun onActivityStopped(activity: Activity) = Unit

    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

    companion object {
        const val ENGINE_ID = "vestra_call_engine"
        const val CHANNEL = "vestra_call/session"
    }
}
