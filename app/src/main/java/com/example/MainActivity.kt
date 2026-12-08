package com.example

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.os.Build
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView

class MainActivity : ComponentActivity() {
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val startUrl = BuildConfig.POCKETDENTAL_WEB_URL
        setContent {
            MaterialTheme {
                val webViewState = remember { mutableStateOf<WebView?>(null) }
                var loading by remember { mutableStateOf(true) }
                var failed by remember { mutableStateOf(false) }
                var canGoBack by remember { mutableStateOf(false) }

                BackHandler(enabled = canGoBack) {
                    webViewState.value?.goBack()
                }

                Surface(modifier = Modifier.fillMaxSize()) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        AndroidView(
                            modifier = Modifier.fillMaxSize(),
                            factory = { context ->
                                WebView(context).apply {
                                    settings.javaScriptEnabled = true
                                    settings.domStorageEnabled = true
                                    settings.databaseEnabled = true
                                    settings.allowFileAccess = false
                                    settings.allowContentAccess = true
                                    settings.javaScriptCanOpenWindowsAutomatically = false
                                    settings.setSupportMultipleWindows(false)
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                        settings.safeBrowsingEnabled = true
                                    }
                                    CookieManager.getInstance().setAcceptCookie(true)
                                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                                    webChromeClient = WebChromeClient()
                                    webViewClient = object : WebViewClient() {
                                        override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                                            loading = true
                                            failed = false
                                        }

                                        override fun onPageFinished(view: WebView?, url: String?) {
                                            loading = false
                                            failed = false
                                            canGoBack = view?.canGoBack() == true
                                        }

                                        override fun onReceivedError(
                                            view: WebView?,
                                            request: WebResourceRequest?,
                                            error: android.webkit.WebResourceError?
                                        ) {
                                            if (request?.isForMainFrame == true) {
                                                loading = false
                                                failed = true
                                            }
                                        }

                                        override fun shouldOverrideUrlLoading(
                                            view: WebView?,
                                            request: WebResourceRequest?
                                        ): Boolean {
                                            val uri = request?.url ?: return false
                                            val host = uri.host.orEmpty()
                                            val internal = uri.scheme == "https" &&
                                                (host == "pocketdental-pro-preview.ezygames1234.workers.dev" ||
                                                 host == "ezygames1234-cyber-pocketdental-pro.ezygames1234.workers.dev")
                                            if (internal) return false
                                            if (uri.scheme == "http" || uri.scheme == "https") {
                                                startActivity(Intent(Intent.ACTION_VIEW, uri))
                                                return true
                                            }
                                            return true
                                        }
                                    }
                                    webViewState.value = this
                                    loadUrl(startUrl)
                                }
                            },
                            update = { webViewState.value = it }
                        )
                        if (loading) {
                            CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
                        }
                        if (failed) {
                            Column(
                                modifier = Modifier.align(Alignment.Center).padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text("Unable to load POCKETDENTAL PRO. Check your internet connection and try again.")
                                Button(onClick = {
                                    failed = false
                                    loading = true
                                    webViewState.value?.reload() ?: webViewState.value?.loadUrl(startUrl)
                                }) { Text("Try again") }
                            }
                        }
                    }
                }

                DisposableEffect(Unit) {
                    onDispose { webViewState.value?.destroy(); webViewState.value = null }
                }
            }
        }
    }

}
