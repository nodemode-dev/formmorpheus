package ai.nodemode.formmorpheus

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

object Files {
    private const val NAME_MAX = 120
    private const val SIZE_CAP = 1L shl 30
    private const val OUTBOX_KEEP_MS = 24 * 60 * 60 * 1000L
    private val unsafe = Regex("[^A-Za-z0-9 ._()-]")
    private val MOVIE = setOf("fmo")
    private val MEDIA = setOf("png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff", "heic", "heif", "svg", "psd", "ora", "kra",
        "mp4", "mov", "webm", "mkv", "m4v", "wav", "mp3", "m4a", "aac", "ogg", "opus", "flac", "aif", "aiff")
    private val ENDINGS = mapOf(
        "application/x-formmorpheus" to "fmo", "image/png" to "png", "image/jpeg" to "jpg", "image/webp" to "webp", "image/gif" to "gif",
        "video/mp4" to "mp4", "video/quicktime" to "mov", "video/webm" to "webm", "audio/wav" to "wav", "audio/x-wav" to "wav",
        "audio/mpeg" to "mp3", "audio/mp4" to "m4a", "audio/ogg" to "ogg", "audio/flac" to "flac",
    )

    fun home(context: Context): File = File(context.filesDir, "Formmorpheus").canonicalFile.apply { mkdirs() }

    fun inside(context: Context, path: String): File? {
        val file = runCatching { File(path).canonicalFile }.getOrNull() ?: return null
        val root = home(context)
        return file.takeIf { it.isFile && it.path.startsWith(root.path + File.separator) }
    }

    fun displayName(context: Context, uri: Uri): String? = runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/')

    fun isMovie(file: File): Boolean = file.extension.lowercase() in MOVIE

    fun bringIn(context: Context, uri: Uri, mime: String?): File? = runCatching {
        if (uri.scheme != "content") return null
        val given = displayName(context, uri)?.let { unsafe.replace(it, "_").trim('.', ' ') }.orEmpty()
        val typed = given.substringAfterLast('.', "").lowercase()
        val ending = if (typed in MOVIE || typed in MEDIA) typed else ENDINGS[mime?.lowercase()] ?: return null
        val stem = given.ifEmpty { "File.$ending" }.take(NAME_MAX)
        val name = if (stem.lowercase().endsWith(".$ending")) stem else "$stem.$ending"
        val inbox = File(home(context), "Inbox").apply { mkdirs() }
        var target = File(inbox, name)
        var n = 2
        while (target.exists()) target = File(inbox, "${name.removeSuffix(".$ending")} ($n).$ending").also { n++ }
        val copied = context.contentResolver.openInputStream(uri)?.use { input ->
            FileOutputStream(target).use { out ->
                val buffer = ByteArray(1 shl 16)
                var total = 0L
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    total += read
                    if (total > SIZE_CAP) return@use false
                    out.write(buffer, 0, read)
                }
                true
            }
        }
        if (copied != true) {
            target.delete()
            return null
        }
        target
    }.getOrNull()

    fun copyOut(context: Context, file: File, uri: Uri): Boolean {
        var opened = false
        val ok = runCatching {
            FileInputStream(file).use { input ->
                context.contentResolver.openOutputStream(uri, "wt")?.use { out ->
                    opened = true
                    input.copyTo(out)
                } != null
            }
        }.getOrDefault(false)
        // The sheet also lets a person pick a file that was there before: one we never opened goes only when it is empty.
        if (!ok && (opened || sizeOf(context, uri) == 0L)) runCatching { DocumentsContract.deleteDocument(context.contentResolver, uri) }
        return ok
    }

    private fun sizeOf(context: Context, uri: Uri): Long? = runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst() && !cursor.isNull(0)) cursor.getLong(0) else null
        }
    }.getOrNull()

    fun clearOutbox(context: Context) {
        val before = System.currentTimeMillis() - OUTBOX_KEEP_MS
        File(home(context), "Outbox").listFiles().orEmpty().filter { it.lastModified() < before }.forEach { it.deleteRecursively() }
    }
}
