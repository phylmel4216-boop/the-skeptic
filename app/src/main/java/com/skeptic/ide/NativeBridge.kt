package com.skeptic.ide

import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Everything the web layer may ask of Android. All file paths are resolved inside
 * <filesDir>/workspace and rejected if they escape it. Every method returns a JSON
 * string: {"ok":true,"data":...} or {"ok":false,"error":"..."}.
 */
class NativeBridge(private val act: MainActivity, private val web: WebView) {

    companion object {
        const val ACTION_RESULT = "com.skeptic.ide.TERMUX_RESULT"
        const val TERMUX = "com.termux"
        const val TERMUX_PERM = "com.termux.permission.RUN_COMMAND"
        const val TERMUX_HOME = "/data/data/com.termux/files/home"
        const val TERMUX_BASH = "/data/data/com.termux/files/usr/bin/bash"
    }

    private val root: File = File(act.filesDir, "workspace").apply { mkdirs() }

    // ---------- helpers ----------
    private fun safe(path: String): File {
        val f = File(root, path).canonicalFile
        val base = root.canonicalFile
        if (f != base && !f.path.startsWith(base.path + File.separator)) {
            throw SecurityException("Path is outside the workspace")
        }
        return f
    }

    private fun ok(data: Any? = null): String =
        JSONObject().put("ok", true).put("data", data ?: JSONObject.NULL).toString()

    private fun fail(e: Throwable): String =
        JSONObject().put("ok", false).put("error", e.message ?: e.toString()).toString()

    private fun guard(block: () -> Any?): String = try {
        ok(block())
    } catch (e: Throwable) {
        fail(e)
    }

    private fun kids(f: File): List<File> =
        (f.listFiles() ?: emptyArray()).sortedWith(compareBy({ !it.isDirectory }, { it.name.lowercase() }))

    private fun node(f: File): JSONObject {
        val o = JSONObject()
            .put("name", f.name)
            .put("path", f.relativeTo(root).path.replace(File.separatorChar, '/'))
            .put("dir", f.isDirectory)
        if (f.isDirectory) {
            val arr = JSONArray()
            kids(f).forEach { arr.put(node(it)) }
            o.put("children", arr)
        }
        return o
    }

    fun js(fn: String, vararg args: Any) {
        val a = args.joinToString(",") {
            if (it is JSONObject || it is Number || it is Boolean) it.toString() else JSONObject.quote(it.toString())
        }
        act.runOnUiThread { web.evaluateJavascript("$fn($a)", null) }
    }

    // ---------- file system ----------
    @JavascriptInterface
    fun tree(): String = guard {
        val arr = JSONArray()
        kids(root).forEach { arr.put(node(it)) }
        arr
    }

    @JavascriptInterface
    fun read(path: String): String = guard {
        val f = safe(path)
        if (!f.isFile) throw Exception("Not a file: $path")
        if (f.length() > 5_000_000) throw Exception("File too large (max 5 MB)")
        f.readText()
    }

    @JavascriptInterface
    fun write(path: String, text: String): String = guard {
        val f = safe(path)
        f.parentFile?.mkdirs()
        f.writeText(text)
        true
    }

    @JavascriptInterface
    fun mkdir(path: String): String = guard { safe(path).mkdirs() }

    @JavascriptInterface
    fun remove(path: String): String = guard {
        val f = safe(path)
        if (f == root.canonicalFile) throw Exception("Cannot delete the workspace root")
        f.deleteRecursively()
    }

    @JavascriptInterface
    fun rename(from: String, to: String): String = guard {
        val a = safe(from)
        val b = safe(to)
        if (b.exists()) throw Exception("Target already exists")
        b.parentFile?.mkdirs()
        if (!a.renameTo(b)) throw Exception("Rename failed")
        true
    }

    @JavascriptInterface
    fun exists(path: String): String = guard { safe(path).exists() }

    // ---------- device helpers ----------
    @JavascriptInterface
    fun info(): String = guard {
        JSONObject()
            .put("sdk", Build.VERSION.SDK_INT)
            .put("termux", termuxInstalled())
            .put("version", "1.0.0")
    }

    private fun termuxInstalled(): Boolean = try {
        act.packageManager.getPackageInfo(TERMUX, 0)
        true
    } catch (e: Exception) {
        false
    }

    @JavascriptInterface
    fun copy(text: String) {
        act.runOnUiThread {
            val cm = act.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("The Skeptic", text))
        }
    }

    @JavascriptInterface
    fun toast(msg: String) {
        act.runOnUiThread { Toast.makeText(act, msg, Toast.LENGTH_SHORT).show() }
    }

    @JavascriptInterface
    fun share(name: String, text: String) {
        act.runOnUiThread {
            val i = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, name)
                putExtra(Intent.EXTRA_TEXT, text)
            }
            act.startActivity(Intent.createChooser(i, "Share $name"))
        }
    }

    @JavascriptInterface
    fun pickFile() {
        act.runOnUiThread { act.pickFile() }
    }

    // ---------- HTTPS (used by the AI assistant, avoids WebView CORS limits) ----------
    @JavascriptInterface
    fun http(id: Int, url: String, headers: String, body: String) {
        Thread {
            val out = JSONObject()
            try {
                if (!url.startsWith("https://")) throw Exception("Only https:// URLs are allowed")
                val c = URL(url).openConnection() as HttpURLConnection
                c.requestMethod = "POST"
                c.connectTimeout = 20_000
                c.readTimeout = 120_000
                c.doOutput = true
                val h = JSONObject(headers)
                h.keys().forEach { k -> c.setRequestProperty(k, h.getString(k)) }
                c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                val code = c.responseCode
                val stream = if (code in 200..399) c.inputStream else c.errorStream
                val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
                out.put("status", code).put("body", text)
            } catch (e: Exception) {
                out.put("status", 0).put("body", e.message ?: "Network error")
            }
            js("SK.onHttp", id, out)
        }.start()
    }

    // ---------- Termux (real compilers / interpreters) ----------
    @JavascriptInterface
    fun runTermux(id: Int, script: String): String = guard {
        if (!termuxInstalled()) throw Exception("Termux is not installed")
        if (Build.VERSION.SDK_INT >= 23 && act.checkSelfPermission(TERMUX_PERM) != PackageManager.PERMISSION_GRANTED) {
            act.runOnUiThread { act.requestPermissions(arrayOf(TERMUX_PERM), 2001) }
            throw Exception("Permission requested - allow 'Run commands in Termux environment', then tap Run again")
        }
        val i = Intent().apply {
            setClassName(TERMUX, "com.termux.app.RunCommandService")
            action = "com.termux.RUN_COMMAND"
            putExtra("com.termux.RUN_COMMAND_PATH", TERMUX_BASH)
            putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-c", script))
            putExtra("com.termux.RUN_COMMAND_WORKDIR", TERMUX_HOME)
            putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
        }
        val reply = Intent(ACTION_RESULT).setPackage(act.packageName).putExtra("id", id)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
        i.putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", PendingIntent.getBroadcast(act, id, reply, flags))
        act.startService(i)
        true
    }

    fun onTermuxResult(i: Intent) {
        val id = i.getIntExtra("id", -1)
        val r = i.getBundleExtra("result")
        val o = JSONObject()
            .put("stdout", r?.getString("stdout") ?: "")
            .put("stderr", r?.getString("stderr") ?: "")
            .put("exitCode", r?.getInt("exitCode", -1) ?: -1)
            .put("err", r?.getInt("err", -1) ?: -1)
            .put("errmsg", r?.getString("errmsg") ?: "")
        js("SK.onTermux", id, o)
    }
}
