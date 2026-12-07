package com.moneytracker.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import androidx.core.app.RemoteInput;

/**
 * Handles one-tap category selections and inline RemoteInput notes directly from the Android
 * notification shade without launching the app UI.
 */
public class TransactionActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;

        String action = intent.getAction();
        String draftId = intent.getStringExtra(MoneyTrackerNotificationListener.EXTRA_TX_DRAFT_ID);
        int notificationId = intent.getIntExtra(MoneyTrackerNotificationListener.EXTRA_NOTIFICATION_ID, 0);

        if (draftId == null || draftId.isEmpty()) return;

        if (MoneyTrackerNotificationListener.ACTION_QUICK_CATEGORIZE.equals(action)) {
            String categoryId = intent.getStringExtra(MoneyTrackerNotificationListener.EXTRA_CATEGORY_ID);
            if (categoryId != null && !categoryId.isEmpty()) {
                MoneyTrackerEventBus.emitAction(draftId, categoryId, null);
            }
        } else if (MoneyTrackerNotificationListener.ACTION_ADD_NOTE.equals(action)) {
            Bundle remoteResults = RemoteInput.getResultsFromIntent(intent);
            if (remoteResults != null) {
                CharSequence noteCs = remoteResults.getCharSequence(
                        MoneyTrackerNotificationListener.REMOTE_INPUT_NOTE_KEY
                );
                if (noteCs != null && noteCs.toString().trim().length() > 0) {
                    MoneyTrackerEventBus.emitAction(draftId, null, noteCs.toString().trim());
                }
            }
        }

        if (notificationId != 0) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(notificationId);
            }
        }
    }
}
