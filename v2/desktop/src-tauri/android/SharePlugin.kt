package com.telegramdrive.app

import android.app.Activity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONArray

@InvokeArg
class IngestUrisArgs {
    var uris: Array<String> = emptyArray()
}

@TauriPlugin
class SharePlugin(private val activity: Activity) : Plugin(activity) {

    @Command
    fun ingestUris(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(IngestUrisArgs::class.java)
            SharedFiles.ingestUriStrings(args.uris.toList())
            invoke.resolve(JSObject())
        } catch (e: Exception) {
            invoke.reject(e.message ?: "Failed to ingest URIs")
        }
    }

    @Command
    fun takePending(invoke: Invoke) {
        try {
            val files = SharedFiles.takeResolved(activity)
            val arr = JSONArray()
            for (file in files) {
                val obj = JSObject()
                obj.put("path", file.path)
                obj.put("name", file.name)
                obj.put("stored_name", file.storedName)
                obj.put("size", file.size)
                arr.put(obj)
            }
            val ret = JSObject()
            ret.put("files", arr)
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject(e.message ?: "Failed to read shared files")
        }
    }
}
