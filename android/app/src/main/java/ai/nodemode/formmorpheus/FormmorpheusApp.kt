package ai.nodemode.formmorpheus

import android.app.Application
import android.os.SystemClock

class FormmorpheusApp : Application() {
    val engine: Engine by lazy { Engine(this) }

    private val ended = ArrayDeque<Long>()

    /** A page's process ended; true when that keeps happening, so a new window would only end again. */
    fun pageEnded(): Boolean {
        val now = SystemClock.elapsedRealtime()
        ended.addLast(now)
        while (now - ended.first() > PAGE_ENDS_WITHIN_MS) ended.removeFirst()
        return ended.size >= PAGE_ENDS_LIMIT
    }

    private companion object {
        const val PAGE_ENDS_LIMIT = 3
        const val PAGE_ENDS_WITHIN_MS = 5 * 60 * 1000L
    }
}
