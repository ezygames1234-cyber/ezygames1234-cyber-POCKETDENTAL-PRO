package com.example.auth

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

private const val AUTH_TAG = "FirebaseSession"

fun attemptAnonymousSignIn(
    onUnauthenticated: () -> Unit,
    scope: CoroutineScope
) {
    if (Firebase.auth.currentUser != null) return
    scope.launch {
        try {
            Firebase.auth.signInAnonymously().await()
        } catch (error: Exception) {
            Log.e(AUTH_TAG, "Anonymous Firebase sign-in failed", error)
            onUnauthenticated()
        }
    }
}

fun signInAnonymously(
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit,
    scope: CoroutineScope
) {
    scope.launch {
        try {
            Firebase.auth.signInAnonymously().await()
            onAuthSuccess()
        } catch (error: Exception) {
            Log.e(AUTH_TAG, "Anonymous Firebase sign-in failed", error)
            onAuthError(error.localizedMessage ?: "Could not create a secure app session. Please try again.")
        }
    }
}

fun signOut(
    scope: CoroutineScope,
    onSignOutComplete: () -> Unit = {}
) {
    scope.launch {
        Firebase.auth.signOut()
        onSignOutComplete()
    }
}
