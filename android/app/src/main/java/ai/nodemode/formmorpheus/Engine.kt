package ai.nodemode.formmorpheus

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import java.util.concurrent.Executors

class Engine(private val context: Context) {
    data class Address(val origin: String, val key: String)

    private companion object {
        const val MODULE = "formmorpheus_android"
        const val SECRET_ALIAS = "formmorpheus-secrets"
        const val WATCH_MS = 5000L
    }

    private val worker = Executors.newSingleThreadExecutor { task -> Thread(task, "formmorpheus-python").apply { isDaemon = true } }
    private val main = Handler(Looper.getMainLooper())
    private val waiting = mutableListOf<(Result<Address>) -> Unit>()
    private var outcome: Result<Address>? = null
    private var starting = false

    private fun watch() {
        Thread({
            val module = Python.getInstance().getModule(MODULE)
            while (runCatching { module.callAttr("alive").toBoolean() }.getOrDefault(false)) Thread.sleep(WATCH_MS)
            EngineProvider.clear()
            main.post { if (!starting) outcome = null }
        }, "formmorpheus-engine-watch").apply { isDaemon = true }.start()
    }

    fun stop() {
        EngineProvider.clear()
        if (!Python.isStarted() || outcome?.isSuccess != true) return
        worker.execute {
            runCatching { Python.getInstance().getModule(MODULE).callAttr("stop") }
            EngineProvider.clear()
            main.post { if (!starting) outcome = null }
        }
    }

    fun windowScript(done: (String) -> Unit) {
        worker.execute {
            val script = runCatching { Python.getInstance().getModule(MODULE).callAttr("window_script").toString() }.getOrDefault("")
            main.post { done(script) }
        }
    }

    fun whenReady(done: (Result<Address>) -> Unit) {
        outcome?.let { done(it); return }
        waiting.add(done)
        if (starting) return
        starting = true
        worker.execute {
            val result = runCatching {
                val key = FormSecretKey.load(context, SECRET_ALIAS)
                try {
                    if (!Python.isStarted()) {
                        runCatching { Files.clearOutbox(context) }
                        Python.start(AndroidPlatform(context))
                    }
                    val said = Python.getInstance().getModule(MODULE).callAttr("start", context.filesDir.absolutePath, key).toString()
                    val parts = said.split("\n", limit = 2)
                    require(parts.size == 2 && parts[0].startsWith("http://127.0.0.1:")) { "the engine gave no address" }
                    Address(parts[0], parts[1])
                } finally {
                    key.fill(0)
                }
            }
            result.onSuccess { EngineProvider.publish(it.origin, it.key, "/mcp") }.onFailure { EngineProvider.clear() }
            if (result.isSuccess) watch()
            main.post {
                outcome = result
                starting = false
                val calls = waiting.toList()
                waiting.clear()
                calls.forEach { it(result) }
            }
        }
    }
}
