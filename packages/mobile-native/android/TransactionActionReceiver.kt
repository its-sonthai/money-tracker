package com.moneytracker.notifications

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.RemoteInput

/**
 * Handles one-tap category selections and inline RemoteInput notes directly from the Android
 * notification shade without opening the full app UI.
 */
class TransactionActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val draftId = intent.getStringExtra(MoneyTrackerNotificationListener.EXTRA_TX_DRAFT_ID) ?: return
        val notificationId = intent.getIntExtra("notification_id", 0)

        when (intent.action) {
            MoneyTrackerNotificationListener.ACTION_QUICK_CATEGORIZE -> {
                val categoryId = intent.getStringExtra(MoneyTrackerNotificationListener.EXTRA_CATEGORY_ID) ?: return
                MoneyTrackerNotificationModule.emitQuickCategorizeAction(
                    draftId = draftId,
                    categoryId = categoryId,
                    note = null
                )
            }
            MoneyTrackerNotificationListener.ACTION_ADD_NOTE -> {
                val results = RemoteInput.getResultsFromIntent(intent)
                val note = results?.getCharSequence(MoneyTrackerNotificationListener.REMOTE_INPUT_NOTE_KEY)?.toString()
                if (!note.isNullOrBlank()) {
                    MoneyTrackerNotificationModule.emitQuickCategorizeAction(
                        draftId = draftId,
                        categoryId = null,
                        note = note.trim()
                    )
                }
            }
        }

        // Dismiss the interactive notification immediately after recording the action
        if (notificationId != 0) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(notificationId)
        }
    }
}
