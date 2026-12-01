package com.telegramdrive.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import java.io.File
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList

object SharedFiles {
    private val pendingUris = CopyOnWriteArrayList<Uri>()

    fun ingestIntent(intent: Intent?) {
        if (intent == null) return
        when (intent.action) {
            Intent.ACTION_SEND -> {
                @Suppress("DEPRECATION")
                val stream = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                if (stream != null) {
                    pendingUris.add(stream)
                }
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                @Suppress("DEPRECATION")
                val streams =
                    intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
                if (streams != null) {
                    pendingUris.addAll(streams)
                }
            }
        }
    }

    fun ingestUriStrings(uris: List<String>) {
        for (raw in uris) {
            try {
                pendingUris.add(Uri.parse(raw))
            } catch (_: Exception) {
                /* skip invalid */
            }
        }
    }

    fun takeResolved(context: Context): List<Resolved> {
        val snapshot = pendingUris.toList()
        pendingUris.clear()
        return snapshot.mapNotNull { resolve(context, it) }
    }

    data class Resolved(
        val path: String,
        val name: String,
        val storedName: String,
        val size: Long,
    )

    private fun resolve(context: Context, uri: Uri): Resolved? {
        val cr = context.contentResolver
        var name = "shared_file"
        cr.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) {
                    name = cursor.getString(idx) ?: name
                }
            }
        }
        val storedName =
            name.replace("/", "__").ifBlank { "shared_file" }
        val destDir = File(context.cacheDir, "shared").apply { mkdirs() }
        val dest = File(destDir, "${UUID.randomUUID()}_$storedName")
        cr.openInputStream(uri)?.use { input ->
            dest.outputStream().use { output -> input.copyTo(output) }
        } ?: return null
        if (!dest.isFile || dest.length() <= 0L) {
            dest.delete()
            return null
        }
        return Resolved(
            path = dest.absolutePath,
            name = name,
            storedName = storedName,
            size = dest.length(),
        )
    }
}
