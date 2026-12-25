package ai.nodemode.formmorpheus

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.hardware.input.InputManager
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.InputDevice
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.content.IntentCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {
    private data class Saving(val token: String, val file: File, val pageGone: Boolean = false)

    private companion object {
        const val REFUSED = "/refused"
        const val SAVING_TOKEN = "saving-token"
        const val SAVING_PATH = "saving-path"
    }

    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private var origin: String? = null
    private var shown = false
    private var loaded = false
    private var gaveUp = false
    private val incoming = mutableListOf<File>()
    private val io = Executors.newSingleThreadExecutor()
    private var choosing: ValueCallback<Array<Uri>>? = null
    private var saving: Saving? = null
    private var form = ""
    private var platform: ScriptHandler? = null
    private var asking: String? = null

    private val allow = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        asking?.let { done(it, if (granted) "yes" else "") }
        asking = null
    }

    private val devices = object : InputManager.InputDeviceListener {
        override fun onInputDeviceAdded(deviceId: Int) = reform()
        override fun onInputDeviceRemoved(deviceId: Int) = reform()
        override fun onInputDeviceChanged(deviceId: Int) = reform()
    }

    private val chooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = choosing ?: return@registerForActivityResult
        choosing = null
        val data = result.data
        val clips = data?.clipData
        val picked = when {
            result.resultCode != RESULT_OK -> null
            clips != null -> Array(clips.itemCount) { clips.getItemAt(it).uri }
            data?.data != null -> arrayOf(data.data!!)
            else -> null
        }
        callback.onReceiveValue(picked)
    }

    private val saver = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val (token, file, pageGone) = saving ?: return@registerForActivityResult
        saving = null
        val uri = result.data?.data
        if (result.resultCode != RESULT_OK || uri == null) {
            file.delete()
            done(token, "")
            return@registerForActivityResult
        }
        io.execute {
            val ok = Files.copyOut(applicationContext, file, uri)
            file.delete()
            val name = if (ok) Files.displayName(applicationContext, uri)?.ifBlank { null } ?: file.name else REFUSED
            runOnUiThread {
                if (!pageGone && web != null) done(token, name)
                else Toast.makeText(applicationContext, if (ok) getString(R.string.saved_as, name) else getString(R.string.save_refused), Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        savedInstanceState?.getString(SAVING_PATH)?.let { saving = Saving(savedInstanceState.getString(SAVING_TOKEN).orEmpty(), File(it), pageGone = true) }
        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val view = web
                if (view != null && view.canGoBack()) view.goBack() else moveTaskToBack(true)
            }
        })
        // a window made again by Android still holds the file it was first opened with
        if (savedInstanceState == null) take(intent)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            say(getString(R.string.webview_old))
            return
        }
        val engine = (application as FormmorpheusApp).engine
        engine.whenReady { result ->
            result.onSuccess { address ->
                engine.windowScript { kept -> if (!isDestroyed) open(address, kept) }
            }.onFailure {
                say(if (it is SecretKeyError) it.message.orEmpty() else getString(R.string.engine_failed, it.message ?: it.javaClass.simpleName))
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        saving?.let {
            outState.putString(SAVING_TOKEN, it.token)
            outState.putString(SAVING_PATH, it.file.path)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        take(intent)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        reform()
    }

    override fun onRestart() {
        super.onRestart()
        if (gaveUp) recreate()
    }

    override fun onStart() {
        super.onStart()
        web?.onResume()
        (getSystemService(INPUT_SERVICE) as InputManager).registerInputDeviceListener(devices, null)
        reform()
    }

    override fun onResume() {
        super.onResume()
        web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('form-resume'));", null)
    }

    override fun onStop() {
        web?.onPause()
        (getSystemService(INPUT_SERVICE) as InputManager).unregisterInputDeviceListener(devices)
        super.onStop()
    }

    private fun pointer(): Boolean = InputDevice.getDeviceIds().any { id ->
        InputDevice.getDevice(id)?.let { !it.isVirtual && (it.supportsSource(InputDevice.SOURCE_MOUSE) || it.supportsSource(InputDevice.SOURCE_TOUCHPAD)) } == true
    }

    private fun formFactor(): String {
        val wide = resources.configuration.screenWidthDp
        return when {
            wide >= 1024 && pointer() -> "desktop"
            wide >= 600 -> "tablet"
            else -> "phone"
        }
    }

    private fun platformScript(): String = "window.__FORM_PLATFORM__ = Object.freeze({os: \"android\", form: \"$form\"});"

    private fun reform() {
        val now = formFactor()
        if (now == form) return
        form = now
        val view = web ?: return
        val here = origin ?: return
        platform?.remove()
        platform = WebViewCompat.addDocumentStartJavaScript(view, platformScript(), setOf(here))
        view.evaluateJavascript("${platformScript()}window.dispatchEvent(new CustomEvent('form-platform'));", null)
    }

    override fun onDestroy() {
        web?.let {
            root.removeView(it)
            it.destroy()
        }
        web = null
        super.onDestroy()
    }

    private fun say(text: String) {
        root.removeAllViews()
        root.addView(TextView(this).apply {
            setTextColor(Color.rgb(237, 237, 237))
            textSize = 16f
            setPadding(48, 48, 48, 48)
            this.text = text
        })
    }

    private fun take(intent: Intent?) {
        if (intent == null) return
        val uri: Uri = when (intent.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
            else -> null
        } ?: return
        val mime = intent.type
        intent.action = Intent.ACTION_MAIN
        if (uri.scheme != "content") {
            Toast.makeText(this, R.string.open_failed, Toast.LENGTH_LONG).show()
            return
        }
        io.execute {
            val file = Files.bringIn(this, uri, mime)
            runOnUiThread {
                when {
                    file == null -> Toast.makeText(this, R.string.open_failed, Toast.LENGTH_LONG).show()
                    loaded -> hand(listOf(file))
                    else -> incoming.add(file)
                }
            }
        }
    }

    private fun hand(files: List<File>) {
        val list = JSONArray(files.map { JSONObject().put("path", it.path).put("name", it.name).put("movie", Files.isMovie(it)) }).toString()
        web?.evaluateJavascript("(function f(n){if(window.__formmorpheusOpen)window.__formmorpheusOpen($list);else if(n<120)setTimeout(function(){f(n+1)},250)})(0)", null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open(address: Engine.Address, kept: String) {
        origin = address.origin
        val view = WebView(this)
        web = view
        view.setBackgroundColor(Color.BLACK)
        view.visibility = View.INVISIBLE
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            setSupportMultipleWindows(false)
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            textZoom = 100
            mediaPlaybackRequiresUserGesture = false
            userAgentString = "$userAgentString FormMorpheus-Android/${BuildConfig.VERSION_NAME}"
        }
        WebViewCompat.addDocumentStartJavaScript(view, "window.__FORMMORPHEUS_WINDOW_KEY = ${JSONObject.quote(address.key)};", setOf(address.origin))
        if (kept.isNotEmpty()) WebViewCompat.addDocumentStartJavaScript(view, kept, setOf(address.origin))
        form = formFactor()
        platform = WebViewCompat.addDocumentStartJavaScript(view, platformScript(), setOf(address.origin))
        view.addJavascriptInterface(Bridge(), "FormmorpheusAndroid")
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (ours(request.url)) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url).addCategory(Intent.CATEGORY_BROWSABLE)) }
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                if (!ours(Uri.parse(url ?: ""))) return
                loaded = true
                if (!shown) {
                    shown = true
                    view.visibility = View.VISIBLE
                }
                if (incoming.isNotEmpty()) {
                    hand(incoming.toList())
                    incoming.clear()
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                root.removeView(view)
                view.destroy()
                web = null
                loaded = false
                shown = false
                gaveUp = (application as FormmorpheusApp).pageEnded()
                if (gaveUp) say(getString(R.string.page_ends)) else recreate()
                return true
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                choosing?.onReceiveValue(null)
                choosing = callback
                val asked = params.acceptTypes.flatMap { it.split(',') }.map { it.trim() }.filter { it.isNotEmpty() }
                // Android knows no type for .fmo, .psd or .brush: once an ending is asked for, every file can be picked.
                val types = if (asked.all { it.contains('/') }) asked else emptyList()
                val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).apply {
                    type = types.singleOrNull() ?: "*/*"
                    if (types.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                }
                return try {
                    chooser.launch(pick)
                    true
                } catch (_: ActivityNotFoundException) {
                    choosing = null
                    false
                }
            }
        }
        view.setDownloadListener { url, _, _, mime, _ ->
            Log.w("FormMorpheus", "a download nobody handles: $mime ${url.take(80)}")
            Toast.makeText(this, R.string.not_saved, Toast.LENGTH_LONG).show()
        }
        root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        view.loadUrl(Uri.parse(address.origin).buildUpon().path("/").build().toString())
    }

    private fun ours(uri: Uri): Boolean {
        val here = origin?.let { Uri.parse(it) } ?: return false
        return uri.scheme == "http" && uri.host == here.host && uri.port == here.port
    }

    private fun done(token: String, said: String) {
        web?.evaluateJavascript("window.__formmorpheusAndroidDone && window.__formmorpheusAndroidDone(${JSONObject.quote(token)}, ${JSONObject.quote(said)})", null)
    }

    private fun onOurs(token: String, action: () -> Unit) {
        runOnUiThread {
            val view = web
            if (view == null || !ours(Uri.parse(view.url ?: ""))) {
                done(token, "")
                return@runOnUiThread
            }
            action()
        }
    }

    private fun onFile(token: String, path: String, action: (File) -> Unit) = onOurs(token) {
        val file = Files.inside(this, path)
        if (file == null) done(token, REFUSED) else action(file)
    }

    inner class Bridge {
        @JavascriptInterface
        fun save(token: String, path: String, name: String, mime: String) = onFile(token, path) { file ->
            saving?.let {
                it.file.delete()
                done(it.token, "")
            }
            saving = Saving(token, file)
            val ask = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setTypeAndNormalize(mime.ifBlank { "application/octet-stream" })
                .putExtra(Intent.EXTRA_TITLE, name)
            try {
                saver.launch(ask)
            } catch (_: ActivityNotFoundException) {
                saving = null
                file.delete()
                done(token, REFUSED)
            }
        }

        @JavascriptInterface
        fun share(token: String, path: String, name: String, mime: String) = onFile(token, path) { file ->
            val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", file)
            val send = Intent(Intent.ACTION_SEND).setType(mime.ifBlank { "application/octet-stream" })
                .putExtra(Intent.EXTRA_STREAM, uri)
                .putExtra(Intent.EXTRA_TITLE, name)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            val sent = runCatching { startActivity(Intent.createChooser(send, getString(R.string.share_title))) }.isSuccess
            done(token, if (sent) name else "")
        }

        @JavascriptInterface
        fun termuxProbe(token: String) = onOurs(token) {
            Termux.probe(this@MainActivity) { state -> done(token, state.json()) }
        }

        @JavascriptInterface
        fun termuxAllow(token: String) = onOurs(token) {
            asking?.let { done(it, "") }
            asking = token
            allow.launch(Termux.PERMISSION)
        }

        @JavascriptInterface
        fun termuxStart(token: String, id: String) = onOurs(token) {
            done(token, if (Termux.start(this@MainActivity, id)) "ok" else "")
        }
    }
}
