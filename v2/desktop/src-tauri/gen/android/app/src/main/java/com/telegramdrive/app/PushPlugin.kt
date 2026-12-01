package com.telegramdrive.app

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.firebase.messaging.FirebaseMessaging

@TauriPlugin
class PushPlugin(private val activity: Activity) : Plugin(activity) {

    @Command
    fun requestPermission(invoke: Invoke) {
        val result = JSObject()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED) {
            result.put("authorized", true)
            invoke.resolve(result)
            return
        }

        ActivityCompat.requestPermissions(
            activity,
            arrayOf(Manifest.permission.POST_NOTIFICATIONS),
            NOTIFICATION_PERMISSION_REQUEST
        )
        result.put("authorized", false)
        result.put("requested", true)
        invoke.resolve(result)
    }

    @Command
    fun getToken(invoke: Invoke) {
        try {
            FirebaseMessaging.getInstance().isAutoInitEnabled = true
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (!task.isSuccessful) {
                    invoke.reject(task.exception?.message ?: "Could not obtain notification token")
                    return@addOnCompleteListener
                }
                val result = JSObject()
                result.put("token", task.result)
                invoke.resolve(result)
            }
        } catch (e: Exception) {
            invoke.reject(e.message ?: "Firebase is not configured for this Android build")
        }
    }

    @Command
    fun deleteToken(invoke: Invoke) {
        try {
            FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener {
                FirebaseMessaging.getInstance().isAutoInitEnabled = false
                invoke.resolve(JSObject())
            }
        } catch (e: Exception) {
            invoke.resolve(JSObject())
        }
    }

    companion object {
        private const val NOTIFICATION_PERMISSION_REQUEST = 5403
    }
}
