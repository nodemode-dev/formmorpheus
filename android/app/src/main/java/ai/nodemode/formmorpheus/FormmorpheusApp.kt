package ai.nodemode.formmorpheus

import android.app.Application

class FormmorpheusApp : Application() {
    val engine: Engine by lazy { Engine(this) }
}
