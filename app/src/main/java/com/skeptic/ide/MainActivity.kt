package com.skeptic.ide

import android.annotation.SuppressLint
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * Hosts the IDE (HTML/CSS/JS in assets/www) inside a WebView and exposes a small,
 * path-sandboxed native bridge (files, Termux execution, HTTPS, clipboard, share).
 */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var bridge: NativeBridge

    private val termuxReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            bridge.onTermuxResult(intent)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#1E1E1E")
        window.navigationBarColor = Color.parseColor("#007ACC")

        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#1E1E1E"))
        setContentView(web)

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            allowContentAccess = false
            textZoom = 100
            setSupportZoom(false)
            builtInZoomControls = false
        }

        bridge = NativeBridge(this, web)
        web.addJavascriptInterface(bridge, "Native")
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.scheme == "file") return false
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                } catch (_: Exception) {
                }
                return true
            }
        }

        val filter = IntentFilter(NativeBridge.ACTION_RESULT)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(termuxReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(termuxReceiver, filter)
        }

        web.loadUrl("file:///android_asset/www/index.html")
    }

    fun pickFile() {
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
        }
        startActivityForResult(i, REQ_PICK)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_PICK || resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        val out = JSONObject()
        try {
            var name = "imported.txt"
            contentResolver.query(uri, null, null, null, null)?.use { c ->
                val ix = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (ix >= 0 && c.moveToFirst()) name = c.getString(ix)
            }
            val bytes = contentResolver.openInputStream(uri)!!.use { it.readBytes() }
            if (bytes.size > 2_000_000) throw Exception("File too large (max 2 MB)")
            out.put("name", name).put("text", String(bytes, Charsets.UTF_8))
        } catch (e: Exception) {
            out.put("error", e.message ?: "Import failed")
        }
        bridge.js("SK.onImport", out)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("(window.SK&&SK.onBack)?SK.onBack():false") { r ->
            if (r != "true") super@MainActivity.onBackPressed()
        }
    }

    override fun onPause() {
        web.evaluateJavascript("window.SK&&SK.app&&SK.app.flush&&SK.app.flush()", null)
        super.onPause()
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(termuxReceiver)
        } catch (_: Exception) {
        }
        super.onDestroy()
    }

    companion object {
        private const val REQ_PICK = 1001
    }
}
