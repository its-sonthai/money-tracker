package com.moneytracker.app;

import android.Manifest;
import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.view.View;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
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
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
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

    private static final String DRIVE_APPDATA_SCOPE = "https://www.googleapis.com/auth/drive.appdata";

    private ActivityResultLauncher<IntentSenderRequest> driveAuthLauncher;
    private PluginCall pendingDriveAuthCall;
    private long driveConsentLaunchedAtMs = 0L;
    private WebView activePrintWebView;

    @Override
    public void load() {
        super.load();
        MoneyTrackerNotificationListener.ensureChannel(getContext());

        driveAuthLauncher = getBridge().registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(),
                result -> handleDriveAuthActivityResult(result)
        );

        MoneyTrackerEventBus.setListener(new MoneyTrackerEventBus.Listener() {
            @Override
            public void onDraft(JSObject draft) {
                notifyListeners("bankNotificationDraft", draft, true);
            }

            @Override
            public void onAction(JSObject action) {
                notifyListeners("quickCategorizeAction", action, true);
            }

            @Override
            public void onSystemThemeChanged(JSObject themePayload) {
                notifyListeners("systemThemeChanged", themePayload, true);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        MoneyTrackerEventBus.setListener(null);
        pendingDriveAuthCall = null;
        if (activePrintWebView != null) {
            activePrintWebView.destroy();
            activePrintWebView = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getAppSigningInfo(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        String sha1 = computeSigningSha1(ctx, pkg);
        JSObject ret = new JSObject();
        ret.put("packageName", pkg);
        ret.put("sha1", sha1);
        call.resolve(ret);
    }

    @PluginMethod
    public void getSystemTheme(PluginCall call) {
        int nightFlags = getContext().getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK;
        String theme = (nightFlags == Configuration.UI_MODE_NIGHT_YES) ? "dark" : "light";
        JSObject ret = new JSObject();
        ret.put("theme", theme);
        call.resolve(ret);
    }

    @SuppressWarnings("deprecation")
    @PluginMethod
    public void setSystemBarTheme(PluginCall call) {
        String theme = call.getString("theme", "dark");
        boolean followSystem = Boolean.TRUE.equals(call.getBoolean("followSystem", false));
        boolean isLight = "light".equalsIgnoreCase(theme);
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            if (activity instanceof MainActivity) {
                ((MainActivity) activity).setSystemBarAppearance(isLight, followSystem);
            } else {
                int bgColor = Color.parseColor(isLight ? "#F5F6F8" : "#090B0E");
                activity.getWindow().setStatusBarColor(bgColor);
                activity.getWindow().setNavigationBarColor(bgColor);

                View rootView = activity.findViewById(android.R.id.content);
                if (rootView != null) {
                    rootView.setBackgroundColor(bgColor);
                }

                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                        activity.getWindow(),
                        activity.getWindow().getDecorView()
                );
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(isLight);
                    controller.setAppearanceLightNavigationBars(isLight);
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("notificationAccessGranted", isNotificationListenerEnabled(getContext()));
        ret.put("postNotificationsGranted", isPostNotificationsGranted(getContext()));
        ret.put("androidSdkInt", Build.VERSION.SDK_INT);
        ret.put("isDebugBuild", BuildConfig.DEBUG);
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
     * Native Android Google Sign-In:
     * 1. With Web Client ID / google-services.json -> Jetpack Credential Manager (OAuth 2.0 ID token + avatar).
     * 2. Without Client ID -> Permissionless Android system Google Account Picker (`AccountManager`).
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
            launchSystemGoogleAccountPicker(call);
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
                                                : formatNameFromEmail(googleCred.getId())
                                );
                                Uri pic = googleCred.getProfilePictureUri();
                                if (pic != null) {
                                    ret.put("avatarUrl", pic.toString());
                                }
                                ret.put("idToken", googleCred.getIdToken());
                                ret.put("authMode", "oauth_credential_manager");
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
                        String msg = e.getMessage() != null ? e.getMessage() : "Google Sign-In failed";
                        call.reject(msg);
                    }
                }
        );
    }

    /**
     * Authorizes the `https://www.googleapis.com/auth/drive.appdata` scope using Play Services
     * Identity.getAuthorizationClient so the app can sync `money-tracker-vault.json` directly
     * to the user's hidden Google Drive AppData folder without a backend server.
     */
    @PluginMethod
    public void authorizeGoogleDrive(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            resolveDriveAuthFailure(call, "OAUTH_ERROR", "Activity unavailable");
            return;
        }

        String accountEmail = call.getString("accountEmail", "");
        AuthorizationRequest.Builder reqBuilder = AuthorizationRequest.builder()
                .setRequestedScopes(Collections.singletonList(new Scope(DRIVE_APPDATA_SCOPE)));

        if (accountEmail != null && !accountEmail.trim().isEmpty()) {
            reqBuilder.setAccount(new Account(accountEmail.trim(), "com.google"));
        }

        Identity.getAuthorizationClient(activity)
                .authorize(reqBuilder.build())
                .addOnSuccessListener(authResult -> {
                    if (authResult.hasResolution()) {
                        PendingIntent pendingIntent = authResult.getPendingIntent();
                        if (pendingIntent != null && driveAuthLauncher != null) {
                            pendingDriveAuthCall = call;
                            driveConsentLaunchedAtMs = SystemClock.elapsedRealtime();
                            try {
                                IntentSenderRequest senderReq = new IntentSenderRequest.Builder(
                                        pendingIntent.getIntentSender()
                                ).build();
                                driveAuthLauncher.launch(senderReq);
                            } catch (Exception e) {
                                pendingDriveAuthCall = null;
                                resolveDriveAuthFailure(
                                        call,
                                        "OAUTH_ERROR",
                                        "Could not launch Google Drive consent dialog: " + e.getMessage()
                                );
                            }
                        } else {
                            resolveDriveAuthFailure(call, "OAUTH_ERROR", "Google Drive consent intent unavailable.");
                        }
                    } else {
                        String token = authResult.getAccessToken();
                        if (token != null && !token.isEmpty()) {
                            JSObject ret = new JSObject();
                            ret.put("granted", true);
                            ret.put("accessToken", token);
                            call.resolve(ret);
                        } else {
                            resolveDriveAuthFailure(call, "OAUTH_ERROR", "Google Drive did not return an access token.");
                        }
                    }
                })
                .addOnFailureListener(e -> {
                    String msg = e.getMessage() != null ? e.getMessage() : "Google Drive authorization failed.";
                    String errCode = (msg.contains("10:") || msg.contains("DEVELOPER_ERROR") || msg.contains("not registered"))
                            ? "UNREGISTERED_ANDROID_OAUTH"
                            : "OAUTH_ERROR";
                    resolveDriveAuthFailure(call, errCode, msg);
                });
    }

    private void handleDriveAuthActivityResult(ActivityResult result) {
        PluginCall call = pendingDriveAuthCall;
        pendingDriveAuthCall = null;
        if (call == null) return;

        long elapsedMs = SystemClock.elapsedRealtime() - driveConsentLaunchedAtMs;
        Activity activity = getActivity();
        if (activity == null) {
            resolveDriveAuthFailure(call, "OAUTH_ERROR", "Activity unavailable.");
            return;
        }

        // Always try parsing Play Services result first so real ApiException status codes are surfaced
        if (result.getData() != null) {
            try {
                AuthorizationResult authResult = Identity.getAuthorizationClient(activity)
                        .getAuthorizationResultFromIntent(result.getData());
                String token = authResult.getAccessToken();
                if (token != null && !token.isEmpty()) {
                    JSObject ret = new JSObject();
                    ret.put("granted", true);
                    ret.put("accessToken", token);
                    call.resolve(ret);
                    return;
                }
            } catch (ApiException e) {
                int statusCode = e.getStatusCode();
                String apiMsg = e.getMessage() != null ? e.getMessage() : "";
                if (statusCode == 10
                        || statusCode == 12500
                        || apiMsg.contains("UNREGISTERED_ON_API_CONSOLE")
                        || apiMsg.contains("not registered")) {
                    resolveDriveAuthFailure(
                            call,
                            "UNREGISTERED_ANDROID_OAUTH",
                            "Android OAuth Client (Package + SHA-1) is not registered in Google Cloud Console (code " + statusCode + ")."
                    );
                    return;
                }
                if (statusCode == 16 || statusCode == 12501) {
                    if (elapsedMs < 1200L) {
                        resolveDriveAuthFailure(
                                call,
                                "UNREGISTERED_ANDROID_OAUTH",
                                "Google Play Services closed authorization immediately — register Package name + SHA-1 in Google Cloud Console."
                        );
                        return;
                    }
                    resolveDriveAuthFailure(call, "CANCELLED", "Google Drive authorization was cancelled.");
                    return;
                }
                resolveDriveAuthFailure(
                        call,
                        "OAUTH_ERROR",
                        "Google Drive OAuth error (" + statusCode + "): " + e.getMessage()
                );
                return;
            }
        }

        if (result.getResultCode() != Activity.RESULT_OK) {
            if (elapsedMs < 1200L) {
                resolveDriveAuthFailure(
                        call,
                        "UNREGISTERED_ANDROID_OAUTH",
                        "Google Play Services rejected OAuth immediately — register Package name + SHA-1 in Google Cloud Console."
                );
            } else {
                resolveDriveAuthFailure(call, "CANCELLED", "Google Drive authorization was cancelled.");
            }
            return;
        }

        resolveDriveAuthFailure(call, "OAUTH_ERROR", "No Google Drive access token received.");
    }

    private void resolveDriveAuthFailure(PluginCall call, String errorCode, String errorMsg) {
        JSObject ret = new JSObject();
        ret.put("granted", false);
        ret.put("errorCode", errorCode);
        ret.put("error", errorMsg);
        call.resolve(ret);
    }

    @SuppressWarnings("deprecation")
    private String computeSigningSha1(Context ctx, String packageName) {
        try {
            Signature[] signatures = null;
            PackageManager pm = ctx.getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES);
                SigningInfo signingInfo = info.signingInfo;
                if (signingInfo != null) {
                    signatures = signingInfo.hasMultipleSigners()
                            ? signingInfo.getApkContentsSigners()
                            : signingInfo.getSigningCertificateHistory();
                }
            } else {
                PackageInfo info = pm.getPackageInfo(packageName, PackageManager.GET_SIGNATURES);
                signatures = info.signatures;
            }
            if (signatures == null || signatures.length == 0) return "";
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(signatures[0].toByteArray());
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < digest.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format(Locale.US, "%02X", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private void launchSystemGoogleAccountPicker(PluginCall call) {
        try {
            Intent pickerIntent = AccountManager.newChooseAccountIntent(
                    null,
                    null,
                    new String[] { "com.google" },
                    null,
                    null,
                    null,
                    null
            );
            startActivityForResult(call, pickerIntent, "handleGoogleAccountPickerResult");
        } catch (Exception e) {
            call.reject("Unable to open Android Google account picker: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void handleGoogleAccountPickerResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Google sign-in cancelled", "CANCELLED");
            return;
        }
        String accountEmail = result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
        if (accountEmail == null || accountEmail.trim().isEmpty()) {
            call.reject("No Google account selected", "CANCELLED");
            return;
        }
        String cleanEmail = accountEmail.trim();
        JSObject ret = new JSObject();
        ret.put("id", cleanEmail);
        ret.put("email", cleanEmail);
        ret.put("name", formatNameFromEmail(cleanEmail));
        ret.put("authMode", "android_account_picker");
        call.resolve(ret);
    }

    private String formatNameFromEmail(String email) {
        if (email == null || email.isEmpty()) return "Google User";
        int at = email.indexOf('@');
        String local = at > 0 ? email.substring(0, at) : email;
        String[] parts = local.replace('.', ' ').replace('_', ' ').replace('-', ' ').trim().split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (String p : parts) {
            if (p.isEmpty()) continue;
            if (sb.length() > 0) sb.append(' ');
            sb.append(Character.toUpperCase(p.charAt(0)));
            if (p.length() > 1) sb.append(p.substring(1));
        }
        return sb.length() > 0 ? sb.toString() : local;
    }

    @PluginMethod
    public void shareTextFile(PluginCall call) {
        String rawFileName = call.getString("fileName", "money-tracker-export.txt");
        String mimeType = call.getString("mimeType", "text/plain");
        String content = call.getString("content", "");
        String dialogTitle = call.getString("dialogTitle", "Export File");

        String safeName = (rawFileName == null ? "money-tracker-export.txt" : rawFileName)
                .replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeName.isEmpty() || safeName.startsWith(".")) {
            safeName = "money-tracker-export.txt";
        }
        String safeMime = (mimeType == null || mimeType.trim().isEmpty()) ? "text/plain" : mimeType.trim();

        Context ctx = getContext();
        try {
            File exportDir = new File(ctx.getCacheDir(), "exports");
            if (!exportDir.exists() && !exportDir.mkdirs()) {
                call.reject("Could not create export directory.");
                return;
            }
            File outFile = new File(exportDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write((content != null ? content : "").getBytes(StandardCharsets.UTF_8));
                fos.flush();
            }

            Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", outFile);
            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.setType(safeMime);
            sendIntent.putExtra(Intent.EXTRA_STREAM, uri);
            sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
            sendIntent.setClipData(ClipData.newRawUri(safeName, uri));
            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(sendIntent, dialogTitle);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Activity activity = getActivity();
            if (activity != null) {
                activity.startActivity(chooser);
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(chooser);
            }

            JSObject ret = new JSObject();
            ret.put("shared", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to share file: " + e.getMessage());
        }
    }

    @PluginMethod
    public void printHtmlDocument(PluginCall call) {
        String jobName = call.getString("jobName", "Money Tracker Report");
        String html = call.getString("html", "");
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable for printing.");
            return;
        }
        if (html == null || html.isEmpty()) {
            call.reject("Empty HTML report content.");
            return;
        }

        final String safeJobName = (jobName == null || jobName.trim().isEmpty())
                ? "Money Tracker Report"
                : jobName.trim();
        final AtomicBoolean completed = new AtomicBoolean(false);

        activity.runOnUiThread(() -> {
            try {
                if (activePrintWebView != null) {
                    activePrintWebView.destroy();
                    activePrintWebView = null;
                }
                WebView printWebView = new WebView(activity);
                printWebView.getSettings().setJavaScriptEnabled(false);
                printWebView.getSettings().setAllowFileAccess(false);
                printWebView.getSettings().setAllowContentAccess(false);
                activePrintWebView = printWebView;

                printWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (!completed.compareAndSet(false, true)) return;
                        try {
                            PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                            if (printManager == null) {
                                call.reject("Android PrintManager unavailable.");
                                return;
                            }
                            PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJobName);
                            printManager.print(safeJobName, adapter, new PrintAttributes.Builder().build());
                            JSObject ret = new JSObject();
                            ret.put("printed", true);
                            call.resolve(ret);
                        } catch (Exception e) {
                            call.reject("Failed to open print dialog: " + e.getMessage());
                        }
                    }
                });

                printWebView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            } catch (Exception e) {
                if (completed.compareAndSet(false, true)) {
                    call.reject("Failed to prepare printable report: " + e.getMessage());
                }
            }
        });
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
