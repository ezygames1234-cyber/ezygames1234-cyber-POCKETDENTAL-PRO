package com.example

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.ActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

/**
 * Android is a secure native container for the same POCKETDENTAL PRO workspace.
 * Login, clinic membership, patient records and permissions are provided by the
 * shared Supabase-backed web application. No Google or Firebase sign-in is used.
 */
class MainActivity : ComponentActivity() {
    private var activeWebView: WebView? = null
    private var pendingFileChooser: ValueCallback<Array<Uri>>? = null

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result: ActivityResult ->
        val callback = pendingFileChooser
        pendingFileChooser = null
        callback?.onReceiveValue(
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        )
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                SharedPocketDentalWorkspace(
                    activity = this@MainActivity,
                    savedState = savedInstanceState?.getBundle(WEBVIEW_STATE_KEY),
                    onWebViewCreated = { activeWebView = it },
                    onPickFile = { params, callback -> launchFilePicker(params, callback) }
                )
            }
        }
    }

    private fun launchFilePicker(
        params: WebChromeClient.FileChooserParams,
        callback: ValueCallback<Array<Uri>>
    ): Boolean {
        pendingFileChooser?.onReceiveValue(null)
        pendingFileChooser = callback
        return try {
            filePickerLauncher.launch(params.createIntent())
            true
        } catch (error: Exception) {
            pendingFileChooser = null
            callback.onReceiveValue(null)
            Toast.makeText(this, "Unable to open file picker.", Toast.LENGTH_SHORT).show()
            false
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWorkspaceWebView(
        context: Context,
        onProgress: (Int) -> Unit,
        onNavigationChanged: (Boolean) -> Unit,
        onFileChooser: (WebChromeClient.FileChooserParams, ValueCallback<Array<Uri>>) -> Boolean
    ): WebView {
        val trustedHost = Uri.parse(BuildConfig.POCKETDENTAL_WEB_APP_URL).host
            ?: error("POCKETDENTAL_WEB_APP_URL must contain a valid host.")

        return WebView(context).apply {
            activeWebView = this
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            settings.setSupportZoom(false)

            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url
                    if (uri.scheme == "https" && uri.host == trustedHost) {
                        if (uri.path?.endsWith(".pdf", ignoreCase = true) == true) {
                            openExternal(uri)
                            return true
                        }
                        return false
                    }
                    openExternal(uri)
                    return true
                }

                override fun onPageFinished(view: WebView, url: String) {
                    onProgress(100)
                    onNavigationChanged(view.canGoBack())
                    super.onPageFinished(view, url)
                }

                override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                    onNavigationChanged(view.canGoBack())
                    super.doUpdateVisitedHistory(view, url, isReload)
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView, newProgress: Int) {
                    onProgress(newProgress)
                    super.onProgressChanged(view, newProgress)
                }

                override fun onShowFileChooser(
                    webView: WebView,
                    filePathCallback: ValueCallback<Array<Uri>>,
                    fileChooserParams: FileChooserParams
                ): Boolean = onFileChooser(fileChooserParams, filePathCallback)
            }

            setDownloadListener { url, _, _, _, _ ->
                runCatching { openExternal(Uri.parse(url)) }
                    .onFailure {
                        Toast.makeText(context, "Unable to open this download.", Toast.LENGTH_SHORT).show()
                    }
            }
        }
    }

    fun createWorkspaceWebViewForCompose(
        context: Context,
        onProgress: (Int) -> Unit,
        onNavigationChanged: (Boolean) -> Unit,
        onFileChooser: (WebChromeClient.FileChooserParams, ValueCallback<Array<Uri>>) -> Boolean
    ): WebView = createWorkspaceWebView(context, onProgress, onNavigationChanged, onFileChooser)

    private fun openExternal(uri: Uri) {
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
            .onFailure {
                Toast.makeText(this, "No app is available to open this link.", Toast.LENGTH_SHORT).show()
            }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        val webViewState = Bundle()
        activeWebView?.saveState(webViewState)
        outState.putBundle(WEBVIEW_STATE_KEY, webViewState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        pendingFileChooser?.onReceiveValue(null)
        pendingFileChooser = null
        activeWebView?.stopLoading()
        activeWebView?.destroy()
        activeWebView = null
        super.onDestroy()
    }

    companion object {
        private const val WEBVIEW_STATE_KEY = "pocketdental_webview_state"
    }
}

@Composable
private fun SharedPocketDentalWorkspace(
    activity: MainActivity,
    savedState: Bundle?,
    onWebViewCreated: (WebView) -> Unit,
    onPickFile: (WebChromeClient.FileChooserParams, ValueCallback<Array<Uri>>) -> Boolean
) {
    var progress by remember { mutableIntStateOf(0) }
    val lifecycleOwner = LocalLifecycleOwner.current
    var workspaceView by remember { mutableStateOf<WebView?>(null) }
    var canGoBack by remember { mutableStateOf(false) }

    DisposableEffect(lifecycleOwner, workspaceView) {
        val view = workspaceView
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> view?.onResume()
                Lifecycle.Event.ON_PAUSE -> view?.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    BackHandler(enabled = canGoBack) {
        workspaceView?.goBack()
    }

    Box(modifier = Modifier.fillMaxSize()) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { androidContext ->
                val view = activity.createWorkspaceWebViewForCompose(
                    context = androidContext,
                    onProgress = { progress = it },
                    onNavigationChanged = { canGoBack = it },
                    onFileChooser = onPickFile
                )
                val restored = savedState?.let { state -> view.restoreState(state) }
                if (restored == null) view.loadUrl(BuildConfig.POCKETDENTAL_WEB_APP_URL)
                canGoBack = view.canGoBack()
                workspaceView = view
                onWebViewCreated(view)
                view
            },
            update = { view ->
                if (workspaceView !== view) workspaceView = view
            }
        )
        if (progress in 0..99) {
            LinearProgressIndicator(
                progress = progress / 100f,
                modifier = Modifier.align(Alignment.TopCenter)
            )
        }
    }
}
