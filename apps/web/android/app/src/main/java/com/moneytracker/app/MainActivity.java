package com.moneytracker.app;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsetsController;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean followSystemTheme = true;
    private boolean lastAppliedIsLight = true;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.AppTheme_NoActionBar);
        registerPlugin(MoneyTrackerNativePlugin.class);
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        lastAppliedIsLight = isDeviceLightMode(getResources().getConfiguration());
        applySystemBars(lastAppliedIsLight);

        View rootView = findViewById(android.R.id.content);
        if (rootView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, windowInsets) -> {
                Insets insets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(rootView);
            rootView.post(() -> {
                if (followSystemTheme) {
                    lastAppliedIsLight = isDeviceLightMode(getResources().getConfiguration());
                }
                applySystemBars(lastAppliedIsLight);
            });
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (followSystemTheme) {
            lastAppliedIsLight = isDeviceLightMode(getResources().getConfiguration());
        }
        applySystemBars(lastAppliedIsLight);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applySystemBars(lastAppliedIsLight);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean isLight = isDeviceLightMode(newConfig);
        MoneyTrackerEventBus.emitSystemThemeChanged(isLight ? "light" : "dark");
        if (followSystemTheme) {
            lastAppliedIsLight = isLight;
            applySystemBars(isLight);
        }
    }

    public boolean isDeviceLightMode(Configuration config) {
        int nightFlags = config.uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightFlags != Configuration.UI_MODE_NIGHT_YES;
    }

    public void setSystemBarAppearance(boolean isLight, boolean followSystem) {
        this.followSystemTheme = followSystem;
        this.lastAppliedIsLight = isLight;
        applySystemBars(isLight);
    }

    @SuppressWarnings("deprecation")
    private void applySystemBars(boolean isLight) {
        int bgColor = Color.parseColor(isLight ? "#F5F6F8" : "#090B0E");

        getWindow().setStatusBarColor(bgColor);
        getWindow().setNavigationBarColor(bgColor);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        View rootView = findViewById(android.R.id.content);
        if (rootView != null) {
            rootView.setBackgroundColor(bgColor);
        }
        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(bgColor);

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                getWindow(),
                decorView
        );
        if (controller != null) {
            controller.setAppearanceLightStatusBars(isLight);
            controller.setAppearanceLightNavigationBars(isLight);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController insetsController = getWindow().getInsetsController();
            if (insetsController != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                insetsController.setSystemBarsAppearance(isLight ? mask : 0, mask);
            }
        }
    }
}
