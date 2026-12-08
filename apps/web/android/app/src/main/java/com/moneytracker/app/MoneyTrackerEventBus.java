package com.moneytracker.app;

import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.List;

/**
 * Thread-safe event queue + live dispatcher bridging background Android Services / Receivers
 * and the Capacitor WebView plugin so no bank draft or one-tap action is ever lost.
 */
public final class MoneyTrackerEventBus {

    public interface Listener {
        void onDraft(JSObject draft);
        void onAction(JSObject action);
        void onSystemThemeChanged(JSObject themePayload);
    }

    private static final Object LOCK = new Object();
    private static final List<JSObject> pendingDrafts = new ArrayList<>();
    private static final List<JSObject> pendingActions = new ArrayList<>();
    private static Listener activeListener = null;

    private MoneyTrackerEventBus() {}

    public static void setListener(Listener listener) {
        synchronized (LOCK) {
            activeListener = listener;
        }
    }

    public static void emitDraft(
            String draftId,
            String packageName,
            String title,
            String body,
            long receivedAtMs
    ) {
        JSObject obj = new JSObject();
        obj.put("draftId", draftId);
        obj.put("packageName", packageName);
        obj.put("title", title);
        obj.put("body", body);
        obj.put("receivedAtMs", receivedAtMs);

        Listener listener;
        synchronized (LOCK) {
            listener = activeListener;
            if (listener == null) {
                pendingDrafts.add(obj);
            }
        }
        if (listener != null) {
            listener.onDraft(obj);
        }
    }

    public static void emitAction(String draftId, String categoryId, String note) {
        JSObject obj = new JSObject();
        obj.put("draftId", draftId);
        if (categoryId != null) {
            obj.put("categoryId", categoryId);
        }
        if (note != null) {
            obj.put("note", note);
        }

        Listener listener;
        synchronized (LOCK) {
            listener = activeListener;
            if (listener == null) {
                pendingActions.add(obj);
            }
        }
        if (listener != null) {
            listener.onAction(obj);
        }
    }

    public static void emitSystemThemeChanged(String theme) {
        JSObject obj = new JSObject();
        obj.put("theme", theme);
        Listener listener;
        synchronized (LOCK) {
            listener = activeListener;
        }
        if (listener != null) {
            listener.onSystemThemeChanged(obj);
        }
    }

    public static List<JSObject> drainDrafts() {
        synchronized (LOCK) {
            List<JSObject> copy = new ArrayList<>(pendingDrafts);
            pendingDrafts.clear();
            return copy;
        }
    }

    public static List<JSObject> drainActions() {
        synchronized (LOCK) {
            List<JSObject> copy = new ArrayList<>(pendingActions);
            pendingActions.clear();
            return copy;
        }
    }
}
