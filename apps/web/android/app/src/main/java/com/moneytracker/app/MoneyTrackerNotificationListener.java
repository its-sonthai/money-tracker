package com.moneytracker.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;
import java.text.NumberFormat;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Privacy-First Android NotificationListenerService for Money Tracker.
 * - Immediately drops notifications from packages not in the user's banking allowlist.
 * - Hard-blocks OTP, SmartOTP, PIN, password, and verification alerts locally.
 * - Never sends raw banking notification payloads over the network.
 * - Posts local One-Tap Categorization notifications with inline RemoteInput note reply.
 */
public class MoneyTrackerNotificationListener extends NotificationListenerService {

    public static final String CHANNEL_ID = "money_tracker_one_tap_v1";
    public static final String PREFS_NAME = "money_tracker_listener_prefs";
    public static final String KEY_ALLOWED_PACKAGES = "allowed_packages";

    public static final String ACTION_QUICK_CATEGORIZE = "com.moneytracker.app.ACTION_QUICK_CATEGORIZE";
    public static final String ACTION_ADD_NOTE = "com.moneytracker.app.ACTION_ADD_NOTE";
    public static final String EXTRA_TX_DRAFT_ID = "extra_tx_draft_id";
    public static final String EXTRA_CATEGORY_ID = "extra_category_id";
    public static final String EXTRA_NOTIFICATION_ID = "extra_notification_id";
    public static final String REMOTE_INPUT_NOTE_KEY = "key_inline_note";

    private static final Set<String> DEFAULT_ALLOWED = new HashSet<>(Arrays.asList(
            "com.VCB",
            "com.mbmobile",
            "vn.com.techcombank.mobile"
    ));

    private static final Pattern SENSITIVE_PATTERN = Pattern.compile(
            "(smart\\s*otp|m-?otp|\\botp\\b|ma\\s*xac\\s*thuc|ma\\s*xac\\s*nhan|verification\\s*code|mat\\s*khau|password|\\bpin\\b|cvv|khong\\s*chia\\s*se)",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern SIGNED_AMOUNT_PATTERN = Pattern.compile(
            "(?:\\(([+-])\\)_?|([+-]))\\s*([0-9][0-9.,]*)\\s*(?:vnd|đ|d\\b)?",
            Pattern.CASE_INSENSITIVE
    );

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel(this);
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (pkg == null) return;

        // 1. Strict allowlist enforcement
        Set<String> allowed = getAllowedPackages(this);
        if (!allowed.contains(pkg)) {
            return;
        }

        Notification notif = sbn.getNotification();
        if (notif == null || notif.extras == null) return;

        Bundle extras = notif.extras;
        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence bigTextCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_TEXT);

        String title = titleCs != null ? titleCs.toString().trim() : "";
        String body = (bigTextCs != null && bigTextCs.length() > 0)
                ? bigTextCs.toString().trim()
                : (textCs != null ? textCs.toString().trim() : "");

        if (body.isEmpty()) return;

        String combined = title + " " + body;

        // 2. Hard OTP / Credential Blocker (always runs before extraction)
        if (SENSITIVE_PATTERN.matcher(combined).find()) {
            return;
        }

        // 3. Extract signed VND amount locally
        Matcher m = SIGNED_AMOUNT_PATTERN.matcher(combined);
        if (!m.find()) return;

        String sign = (m.group(1) != null && !m.group(1).isEmpty()) ? m.group(1) : m.group(2);
        String digits = m.group(3) != null ? m.group(3).replaceAll("[^0-9]", "") : "";
        long amount;
        try {
            amount = Long.parseLong(digits);
        } catch (NumberFormatException e) {
            return;
        }
        if (amount <= 0) return;

        String draftId = "and_" + sbn.getPostTime() + "_" + Math.abs(pkg.hashCode());

        // 4. Emit draft to local Money Tracker WebView/EventBus for full @money-tracker/core parsing
        MoneyTrackerEventBus.emitDraft(draftId, pkg, title, body, sbn.getPostTime());

        // 5. Post local one-tap categorization prompt for outflows
        if ("-".equals(sign)) {
            postOneTapCategorizeNotification(
                    this,
                    draftId,
                    title.isEmpty() ? "Bank Alert" : title,
                    body.length() > 48 ? body.substring(0, 48) + "…" : body,
                    amount
            );
        }
    }

    public static Set<String> getAllowedPackages(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> stored = prefs.getStringSet(KEY_ALLOWED_PACKAGES, null);
        if (stored == null) {
            return new HashSet<>(DEFAULT_ALLOWED);
        }
        return new HashSet<>(stored);
    }

    public static void setAllowedPackages(Context context, Set<String> packages) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putStringSet(KEY_ALLOWED_PACKAGES, new HashSet<>(packages)).apply();
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "One-Tap Categorization",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Instant one-tap categorization for detected bank transactions");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    public static boolean postOneTapCategorizeNotification(
            Context context,
            String draftId,
            String bankName,
            String merchant,
            long amountVnd
    ) {
        ensureChannel(context);
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;

        int notificationId = Math.abs(draftId.hashCode());
        String formatted = NumberFormat.getNumberInstance(Locale.US).format(amountVnd) + " VND";

        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                context,
                notificationId,
                openAppIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification publicNotification = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Money Tracker")
                .setContentText("New bank transaction detected — unlock to view")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("You spent " + formatted)
                .setContentText(merchant + " (" + bankName + ") — What was this for?")
                .setStyle(new NotificationCompat.BigTextStyle().bigText(
                        merchant + " via " + bankName + "\nTap a category below or add a quick note. Dismissing keeps it in Pending Inbox."
                ))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPublicVersion(publicNotification)
                .setContentIntent(contentIntent)
                .setAutoCancel(true);

        // Action 1: Food & Drinks
        builder.addAction(buildCategoryAction(context, notificationId, 1, draftId, "Food & Drinks", "exp_food"));
        // Action 2: Shopping
        builder.addAction(buildCategoryAction(context, notificationId, 2, draftId, "Shopping", "exp_shopping"));

        // Action 3: Inline RemoteInput ("Add Note") directly from notification shade
        RemoteInput remoteInput = new RemoteInput.Builder(REMOTE_INPUT_NOTE_KEY)
                .setLabel("Add note (e.g., Lunch with colleagues)")
                .build();
        Intent noteIntent = new Intent(context, TransactionActionReceiver.class);
        noteIntent.setAction(ACTION_ADD_NOTE);
        noteIntent.putExtra(EXTRA_TX_DRAFT_ID, draftId);
        noteIntent.putExtra(EXTRA_NOTIFICATION_ID, notificationId);
        int noteFlags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
        PendingIntent notePending = PendingIntent.getBroadcast(
                context,
                notificationId + 99,
                noteIntent,
                noteFlags
        );
        NotificationCompat.Action noteAction = new NotificationCompat.Action.Builder(
                0,
                "Add Note",
                notePending
        ).addRemoteInput(remoteInput).build();
        builder.addAction(noteAction);

        try {
            nm.notify(notificationId, builder.build());
            return true;
        } catch (SecurityException se) {
            return false;
        }
    }

    private static NotificationCompat.Action buildCategoryAction(
            Context context,
            int notificationId,
            int offset,
            String draftId,
            String label,
            String categoryId
    ) {
        Intent intent = new Intent(context, TransactionActionReceiver.class);
        intent.setAction(ACTION_QUICK_CATEGORIZE);
        intent.putExtra(EXTRA_TX_DRAFT_ID, draftId);
        intent.putExtra(EXTRA_CATEGORY_ID, categoryId);
        intent.putExtra(EXTRA_NOTIFICATION_ID, notificationId);

        PendingIntent pending = PendingIntent.getBroadcast(
                context,
                notificationId + offset,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        return new NotificationCompat.Action.Builder(0, label, pending).build();
    }
}
