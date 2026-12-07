package com.moneytracker.notifications

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings

/**
 * React Native / Expo Native Module bridge surface for Android Notification Listener controls.
 * Wire this into Expo Modules API (`Module`) or ReactContextBaseJavaModule when running Expo Prebuild.
 */
object MoneyTrackerNotificationModule {

    private var onDraftListener: ((Map<String, Any>) -> Unit)? = null
    private var onActionListener: ((Map<String, Any?>) -> Unit)? = null

    fun setListeners(
        onDraft: (Map<String, Any>) -> Unit,
        onAction: (Map<String, Any?>) -> Unit
    ) {
        onDraftListener = onDraft
        onActionListener = onAction
    }

    fun isNotificationAccessGranted(context: Context): Boolean {
        val enabledListeners = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners"
        ) ?: return false
        val flat = ComponentName(context, MoneyTrackerNotificationListener::class.java).flattenToString()
        return enabledListeners.contains(flat)
    }

    fun openNotificationAccessSettings(context: Context) {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun setAllowedPackages(context: Context, packages: List<String>) {
        val prefs = context.getSharedPreferences(
            MoneyTrackerNotificationListener.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        prefs.edit()
            .putStringSet(MoneyTrackerNotificationListener.KEY_ALLOWED_PACKAGES, packages.toSet())
            .apply()
    }

    internal fun emitLocalDraftEvent(
        draftId: String,
        packageName: String,
        title: String,
        body: String,
        direction: String,
        amount: Long,
        receivedAtMs: Long
    ) {
        onDraftListener?.invoke(
            mapOf(
                "draftId" to draftId,
                "packageName" to packageName,
                "title" to title,
                "body" to body,
                "direction" to direction,
                "amount" to amount,
                "receivedAtMs" to receivedAtMs
            )
        )
    }

    internal fun emitQuickCategorizeAction(
        draftId: String,
        categoryId: String?,
        note: String?
    ) {
        onActionListener?.invoke(
            mapOf(
                "draftId" to draftId,
                "categoryId" to categoryId,
                "note" to note
            )
        )
    }
}
