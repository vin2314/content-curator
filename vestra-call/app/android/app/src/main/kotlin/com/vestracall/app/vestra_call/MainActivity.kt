package com.vestracall.app.vestra_call

import android.app.PictureInPictureParams
import android.content.res.Configuration
import android.os.Build
import android.util.Rational
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine

class MainActivity : FlutterActivity() {
    override fun provideFlutterEngine(context: android.content.Context): FlutterEngine {
        return (application as VestraApplication).engine
    }

    override fun shouldDestroyEngineWithHost(): Boolean = false

    override fun onUserLeaveHint() {
        val app = application as VestraApplication
        // The screen-capture consent dialog also looks like leaving the app.
        // Entering picture-in-picture then aborts the projection and kills us.
        if (app.inCall && !app.suppressPip && !isInPictureInPictureMode) {
            enterCallPip()
        }
        super.onUserLeaveHint()
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration,
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        (application as VestraApplication).notifyPipChanged(isInPictureInPictureMode)
    }

    fun enterCallPip(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        val params = PictureInPictureParams.Builder()
            .setAspectRatio(Rational(9, 16))
            .build()
        return enterPictureInPictureMode(params)
    }
}
