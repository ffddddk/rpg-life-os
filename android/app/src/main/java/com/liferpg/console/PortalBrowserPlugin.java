package com.liferpg.console;

import static androidx.browser.customtabs.CustomTabsIntent.COLOR_SCHEME_DARK;
import static androidx.browser.customtabs.CustomTabsIntent.COLOR_SCHEME_LIGHT;
import static androidx.browser.customtabs.CustomTabsIntent.SHARE_STATE_ON;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;

import androidx.annotation.Nullable;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Arrays;
import java.util.List;

/**
 * Direct Chrome Custom Tabs launcher for Antigravity Web App and portal bookmarks.
 *
 * Unlike @capacitor/browser (which injects a singleTask translucent BrowserControllerActivity
 * that calls finish() on resume and causes background-switch kickbacks/reloads), this plugin
 * launches CustomTabsIntent directly from MainActivity (singleTop + alwaysRetainTaskState=true)
 * and prefers Chrome when installed so the web app stays alive across background/foreground switches.
 */
@CapacitorPlugin(name = "PortalBrowser")
public class PortalBrowserPlugin extends Plugin {
    private static final List<String> PREFERRED_CHROME_PACKAGES = Arrays.asList(
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.chrome.canary"
    );

    @PluginMethod
    public void open(PluginCall call) {
        String urlString = call.getString("url");
        if (urlString == null || urlString.trim().isEmpty()) {
            call.reject("URL must not be empty");
            return;
        }

        Uri uri;
        try {
            uri = Uri.parse(urlString.trim());
        } catch (Exception ex) {
            call.reject("Invalid URL: " + ex.getLocalizedMessage());
            return;
        }

        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            call.reject("Only http/https URLs are supported");
            return;
        }

        Integer toolbarColor = parseColorOrNull(call.getString("toolbarColor"));
        boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", false));

        Activity activity = getActivity();
        Context launchContext = activity != null ? activity : getContext();
        String providerPackage = resolveCustomTabsProvider(launchContext);

        try {
            if (providerPackage != null) {
                CustomTabsIntent.Builder builder = new CustomTabsIntent.Builder();
                builder.setShowTitle(true);
                builder.setUrlBarHidingEnabled(true);
                builder.setShareState(SHARE_STATE_ON);
                builder.setInstantAppsEnabled(false);
                builder.setColorScheme(isDark ? COLOR_SCHEME_DARK : COLOR_SCHEME_LIGHT);

                if (toolbarColor != null) {
                    CustomTabColorSchemeParams colorParams = new CustomTabColorSchemeParams.Builder()
                        .setToolbarColor(toolbarColor)
                        .setNavigationBarColor(toolbarColor)
                        .build();
                    builder.setDefaultColorSchemeParams(colorParams);
                }

                CustomTabsIntent tabsIntent = builder.build();
                tabsIntent.intent.setPackage(providerPackage);
                tabsIntent.intent.putExtra(
                    Intent.EXTRA_REFERRER,
                    Uri.parse(Intent.URI_ANDROID_APP_SCHEME + "//" + launchContext.getPackageName())
                );
                if (activity == null) {
                    tabsIntent.intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                }
                tabsIntent.launchUrl(launchContext, uri);
            } else {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW, uri);
                viewIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                if (activity == null) {
                    viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                }
                launchContext.startActivity(viewIntent);
            }
            call.resolve();
        } catch (ActivityNotFoundException ex) {
            call.reject("No browser available to open URL");
        } catch (Exception ex) {
            call.reject("Failed to launch browser: " + ex.getLocalizedMessage());
        }
    }

    @Nullable
    private String resolveCustomTabsProvider(Context context) {
        // Prefer Chrome first (full Google Account session & rock-solid Custom Tabs retention)
        String chromePkg = CustomTabsClient.getPackageName(context, PREFERRED_CHROME_PACKAGES, true);
        if (chromePkg != null) {
            return chromePkg;
        }
        // Fallback to any installed Custom Tabs provider
        return CustomTabsClient.getPackageName(context, null);
    }

    @Nullable
    private Integer parseColorOrNull(@Nullable String raw) {
        if (raw == null || raw.trim().isEmpty()) return null;
        try {
            return Color.parseColor(raw.trim());
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }
}
