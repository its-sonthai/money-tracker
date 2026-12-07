package com.moneytracker.app;

import android.Manifest;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONException;

@CapacitorPlugin(
        name = "MoneyTrackerNative",
        permissions = {
                @Permission(
                        alias = "notifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                )
        }
)
public class MoneyTrackerNativePlugin extends Plugin {

    @Override
    public void load() {
        super.load();
        MoneyTrackerNotificationListener.ensureChannel(getContext());
        MoneyTrackerEventBus.setListener(new MoneyTrackerEventBus.Listener() {
            @Override
            public void onDraft(JSObject draft) {
                notifyListeners("bankNotificationDraft", draft, true);
            }

            @Override
            public void onAction(JSObject action) {
                notifyListeners("quickCategorizeAction", action, true);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        MoneyTrackerEventBus.setListener(null);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("notificationAccessGranted", isNotificationListenerEnabled(getContext()));
        ret.put("postNotificationsGranted", isPostNotificationsGranted(getContext()));
        ret.put("androidSdkInt", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void requestPostNotificationsPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void setAllowedPackages(PluginCall call) {
        JSArray arr = call.getArray("packages");
        Set<String> pkgs = new HashSet<>();
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                try {
                    String s = arr.getString(i);
                    if (s != null && !s.trim().isEmpty()) {
                        pkgs.add(s.trim());
                    }
                } catch (JSONException ignored) {
                }
            }
        }
        MoneyTrackerNotificationListener.setAllowedPackages(getContext(), pkgs);
        call.resolve();
    }

    @PluginMethod
    public void fireTestOneTapNotification(PluginCall call) {
        String draftId = call.getString("draftId", "demo_" + System.currentTimeMillis());
        String bankName = call.getString("bankName", "VCB Digibank");
        String merchant = call.getString("merchant", "Grab Food");
        long amount = call.getLong("amount", 185000L);

        boolean posted = MoneyTrackerNotificationListener.postOneTapCategorizeNotification(
                getContext(),
                draftId,
                bankName,
                merchant,
                amount
        );

        JSObject ret = new JSObject();
        ret.put("posted", posted);
        call.resolve(ret);
    }

    @PluginMethod
    public void drainPendingEvents(PluginCall call) {
        List<JSObject> drafts = MoneyTrackerEventBus.drainDrafts();
        List<JSObject> actions = MoneyTrackerEventBus.drainActions();

        JSArray draftArr = new JSArray();
        for (JSObject d : drafts) draftArr.put(d);

        JSArray actionArr = new JSArray();
        for (JSObject a : actions) actionArr.put(a);

        JSObject ret = new JSObject();
        ret.put("drafts", draftArr);
        ret.put("actions", actionArr);
        call.resolve(ret);
    }

    /**
     * Native Android Google Sign-In using Jetpack Credential Manager + GetSignInWithGoogleOption.
     * Resolves Web Client ID from JS parameter -> strings.xml (google_web_client_id) -> google-services.json (default_web_client_id).
     */
    @PluginMethod
    public void signInWithGoogle(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        String clientId = call.getString("webClientId", "");
        if (clientId == null || clientId.trim().isEmpty()) {
            clientId = resolveClientIdFromResources(getContext());
        } else {
            clientId = clientId.trim();
        }

        if (clientId.isEmpty()) {
            call.reject(
                    "Google Web Client ID is not configured. Add google-services.json or set google_web_client_id.",
                    "MISSING_CLIENT_ID"
            );
            return;
        }

        GetSignInWithGoogleOption signInOption = new GetSignInWithGoogleOption.Builder(clientId)
                .build();

        GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(signInOption)
                .build();

        CredentialManager credentialManager = CredentialManager.create(activity);
        credentialManager.getCredentialAsync(
                activity,
                request,
                null,
                ContextCompat.getMainExecutor(activity),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        Credential credential = response.getCredential();
                        if (credential instanceof CustomCredential
                                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                            try {
                                GoogleIdTokenCredential googleCred =
                                        GoogleIdTokenCredential.createFrom(credential.getData());
                                JSObject ret = new JSObject();
                                ret.put("id", googleCred.getId());
                                ret.put("email", googleCred.getId());
                                ret.put(
                                        "name",
                                        googleCred.getDisplayName() != null
                                                ? googleCred.getDisplayName()
                                                : googleCred.getId()
                                );
                                Uri pic = googleCred.getProfilePictureUri();
                                if (pic != null) {
                                    ret.put("avatarUrl", pic.toString());
                                }
                                ret.put("idToken", googleCred.getIdToken());
                                call.resolve(ret);
                            } catch (Exception e) {
                                call.reject("Invalid Google ID token: " + e.getMessage());
                            }
                        } else {
                            call.reject("Unexpected credential type returned from Google.");
                        }
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        call.reject(e.getMessage() != null ? e.getMessage() : "Google Sign-In failed");
                    }
                }
        );
    }

    @PluginMethod
    public void signOutGoogle(PluginCall call) {
        Context context = getContext();
        CredentialManager credentialManager = CredentialManager.create(context);
        credentialManager.clearCredentialStateAsync(
                new ClearCredentialStateRequest(),
                null,
                ContextCompat.getMainExecutor(context),
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override
                    public void onResult(Void unused) {
                        call.resolve();
                    }

                    @Override
                    public void onError(@NonNull ClearCredentialException e) {
                        call.resolve();
                    }
                }
        );
    }

    private String resolveClientIdFromResources(Context context) {
        String custom = context.getString(R.string.google_web_client_id);
        if (custom != null && !custom.trim().isEmpty()) {
            return custom.trim();
        }
        int firebaseDefaultId = context.getResources().getIdentifier(
                "default_web_client_id",
                "string",
                context.getPackageName()
        );
        if (firebaseDefaultId != 0) {
            String fbVal = context.getString(firebaseDefaultId);
            if (fbVal != null && !fbVal.trim().isEmpty()) {
                return fbVal.trim();
            }
        }
        return "";
    }

    private boolean isNotificationListenerEnabled(Context context) {
        String enabledListeners = Settings.Secure.getString(
                context.getContentResolver(),
                "enabled_notification_listeners"
        );
        if (enabledListeners == null || enabledListeners.isEmpty()) return false;
        String flat = new ComponentName(context, MoneyTrackerNotificationListener.class).flattenToString();
        return enabledListeners.contains(flat);
    }

    private boolean isPostNotificationsGranted(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }
}
