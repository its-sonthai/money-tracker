package com.moneytracker.notifications

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput

/**
 * Money Tracker — Privacy-First Android NotificationListenerService
 *
 * Security & Google Play Compliance Guarantees:
 * 1. Immediate Allowlist Filter: Drops notifications from any package not explicitly enabled by the user.
 * 2. Hard OTP / Credential Blocker: Immediately discards notifications containing OTP, SmartOTP,
 *    PIN, password, or verification code keywords before allocating or emitting anything.
 * 3. Local-First Processing: Never transmits raw banking notification payloads to external servers
 *    or AI endpoints. Emits structured local drafts only.
 * 4. One-Tap Categorization: Posts a local interactive notification with Quick Category buttons
 *    and inline RemoteInput ("Add Note") handled directly by TransactionActionReceiver.
 */
class MoneyTrackerNotificationListener : NotificationListenerService() {

    companion object {
        const val CHANNEL_ID = "money_tracker_tx_categorize"
        const val PREFS_NAME = "money_tracker_listener_prefs"
        const val KEY_ALLOWED_PACKAGES = "allowed_packages"
        const val ACTION_QUICK_CATEGORIZE = "com.moneytracker.ACTION_QUICK_CATEGORIZE"
        const val ACTION_ADD_NOTE = "com.moneytracker.ACTION_ADD_NOTE"
        const val EXTRA_TX_DRAFT_ID = "extra_tx_draft_id"
        const val EXTRA_CATEGORY_ID = "extra_category_id"
        const val REMOTE_INPUT_NOTE_KEY = "key_inline_note"

        // Hard-coded local OTP/credential regex guard (mirrors @money-tracker/core; evaluated after NFD diacritic stripping)
        private val COMBINING_MARKS = Regex("\\p{InCombiningDiacriticalMarks}+")
        private val DATE_HYPHEN_REGEX = Regex("\\b(?:\\d{1,2}-\\d{1,2}-\\d{2,4}|\\d{4}-\\d{1,2}-\\d{1,2})\\b")

        private val SENSITIVE_REGEX = Regex(
            "(smart\\s*otp|m-?otp|\\botp\\b|ma\\s*xac\\s*thuc|ma\\s*xac\\s*nhan|verification\\s*code|security\\s*code|mat\\s*khau|password|passcode|\\bpin\\b|ma\\s*pin|cvv|cvc|khong\\s*chia\\s*se|do\\s*not\\s*share)",
            RegexOption.IGNORE_CASE
        )

        private val SIGNED_VND_REGEX = Regex(
            "(?:^|[\\s:|])(?:\\(([+-])\\)\\s*_?|([+-])\\s*)([0-9][0-9.,]*)\\s*(?:vnd|d\\b)",
            RegexOption.IGNORE_CASE
        )

        private fun stripDiacritics(input: String): String {
            val norm = java.text.Normalizer.normalize(input, java.text.Normalizer.Form.NFD)
            return COMBINING_MARKS.replace(norm, "").replace('đ', 'd').replace('Đ', 'D')
        }
    }

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return

        // 1. Strict user-managed allowlist check (drop non-banking apps instantly in native layer)
        val allowedPackages = getAllowedPackages(this)
        if (!allowedPackages.contains(pkg)) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
        val body = bigText.ifEmpty {
            extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        }
        if (body.isEmpty()) return

        val combined = "$title $body"
        val plain = stripDiacritics(combined)

        // 2. Strict OTP / Credential Blocker (diacritic-normalized)
        if (SENSITIVE_REGEX.containsMatchIn(plain)) {
            return
        }

        // 3. Lightweight local pre-check for VND amount + direction (with date hyphens masked)
        val sanitized = DATE_HYPHEN_REGEX.replace(plain, " ")
        val match = SIGNED_VND_REGEX.find(sanitized) ?: return
        val sign = match.groupValues[1].ifEmpty { match.groupValues[2] }
        val amountDigits = match.groupValues[3].replace(Regex("[^0-9]"), "")
        val amount = amountDigits.toLongOrNull() ?: return
        if (amount <= 0L) return

        val direction = if (sign == "+") "inflow" else "outflow"
        val draftId = "draft_${sbn.postTime}_${pkg.hashCode()}"

        // 4. Persist locally / forward to React Native bridge for full @money-tracker/core categorization
        MoneyTrackerNotificationModule.emitLocalDraftEvent(
            draftId = draftId,
            packageName = pkg,
            title = title,
            body = body,
            direction = direction,
            amount = amount,
            receivedAtMs = sbn.postTime
        )

        // 5. Post local one-tap categorization notification
        if (direction == "outflow") {
            postOneTapCategorizeNotification(draftId = draftId, amount = amount, bankTitle = title)
        }
    }

    private fun getAllowedPackages(context: Context): Set<String> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getStringSet(KEY_ALLOWED_PACKAGES, emptySet()) ?: emptySet()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Transaction Quick Categorization",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "One-tap categorization prompts for detected bank transactions"
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun postOneTapCategorizeNotification(draftId: String, amount: Long, bankTitle: String) {
        val formatted = String.format("%,d VND", amount)
        val notificationId = draftId.hashCode()

        val quickActions = listOf(
            "Food & Drinks" to "exp_food",
            "Shopping" to "exp_shopping",
            "Transport" to "exp_transport"
        )

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("You spent $formatted")
            .setContentText("Detected from $bankTitle. What was this for?")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)

        // Up to 3 instant one-tap action buttons (no app launch required)
        quickActions.forEachIndexed { idx, (label, catId) ->
            val intent = Intent(this, TransactionActionReceiver::class.java).apply {
                action = ACTION_QUICK_CATEGORIZE
                putExtra(EXTRA_TX_DRAFT_ID, draftId)
                putExtra(EXTRA_CATEGORY_ID, catId)
                putExtra("notification_id", notificationId)
            }
            val pending = PendingIntent.getBroadcast(
                this,
                notificationId + idx + 1,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, label, pending)
        }

        // Inline RemoteInput action ("Add Note") directly from notification shade
        val remoteInput = RemoteInput.Builder(REMOTE_INPUT_NOTE_KEY)
            .setLabel("Add note (e.g., Lunch with colleagues)")
            .build()
        val noteIntent = Intent(this, TransactionActionReceiver::class.java).apply {
            action = ACTION_ADD_NOTE
            putExtra(EXTRA_TX_DRAFT_ID, draftId)
            putExtra("notification_id", notificationId)
        }
        val notePending = PendingIntent.getBroadcast(
            this,
            notificationId + 99,
            noteIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
        )
        val noteAction = NotificationCompat.Action.Builder(0, "Add Note", notePending)
            .addRemoteInput(remoteInput)
            .build()
        builder.addAction(noteAction)

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(notificationId, builder.build())
    }
}
