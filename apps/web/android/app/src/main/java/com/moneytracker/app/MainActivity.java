package com.moneytracker.app;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean followSystemTheme = true;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MoneyTrackerNativePlugin.class);
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        applySystemBars(isDeviceLightMode(getResources().getConfiguration()));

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
                    applySystemBars(isDeviceLightMode(getResources().getConfiguration()));
                }
            });
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean isLight = isDeviceLightMode(newConfig);
        MoneyTrackerEventBus.emitSystemThemeChanged(isLight ? "light" : "dark");
        if (followSystemTheme) {
            applySystemBars(isLight);
        }
    }

    public boolean isDeviceLightMode(Configuration config) {
        int nightFlags = config.uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightFlags != Configuration.UI_MODE_NIGHT_YES;
    }

    public void setSystemBarAppearance(boolean isLight, boolean followSystem) {
        this.followSystemTheme = followSystem;
        applySystemBars(isLight);
    }

    @SuppressWarnings("deprecation")
    private void applySystemBars(boolean isLight) {
        int bgColor = Color.parseColor(isLight ? "#F5F6F8" : "#090B0E");

        getWindow().setStatusBarColor(bgColor);
        getWindow().setNavigationBarColor(bgColor);

        View rootView = findViewById(android.R.id.content);
        if (rootView != null) {
            rootView.setBackgroundColor(bgColor);
        }

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                getWindow(),
                getWindow().getDecorView()
        );
        if (controller != null) {
            controller.setAppearanceLightStatusBars(isLight);
            controller.setAppearanceLightNavigationBars(isLight);
        }
    }
}
