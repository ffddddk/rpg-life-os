package com.liferpg.console;

import android.app.Activity;
import android.content.Intent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor plugin exposing EduImportActivity for in-app university portal login
 * and JavaScript-based timetable extraction.
 */
@CapacitorPlugin(name = "EduWebView")
public class EduWebViewPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url", "");
        String schoolName = call.getString("schoolName", "");
        Boolean desktopMode = call.getBoolean("desktopMode", false);
        String script = call.getString("extractScript", "");

        if (script == null || script.trim().isEmpty()) {
            call.reject("Missing extractScript");
            return;
        }

        Intent intent = new Intent(getContext(), EduImportActivity.class);
        intent.putExtra(EduImportActivity.EXTRA_URL, url);
        intent.putExtra(EduImportActivity.EXTRA_SCHOOL_NAME, schoolName);
        intent.putExtra(EduImportActivity.EXTRA_DESKTOP_MODE, Boolean.TRUE.equals(desktopMode));
        intent.putExtra(EduImportActivity.EXTRA_SCRIPT, script);

        startActivityForResult(call, intent, "handleEduImportResult");
    }

    @ActivityCallback
    private void handleEduImportResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        JSObject ret = new JSObject();
        if (data != null) {
            ret.put("url", data.getStringExtra(EduImportActivity.EXTRA_RESULT_URL));
            ret.put("desktopMode", data.getBooleanExtra(EduImportActivity.EXTRA_RESULT_DESKTOP, false));
        }

        if (result.getResultCode() == Activity.RESULT_OK && data != null) {
            ret.put("status", "ok");
            ret.put("payload", data.getStringExtra(EduImportActivity.EXTRA_RESULT_PAYLOAD));
            call.resolve(ret);
        } else if (result.getResultCode() == Activity.RESULT_FIRST_USER && data != null) {
            ret.put("status", "error");
            ret.put("error", data.getStringExtra(EduImportActivity.EXTRA_RESULT_ERROR));
            call.resolve(ret);
        } else {
            ret.put("status", "cancelled");
            call.resolve(ret);
        }
    }
}
