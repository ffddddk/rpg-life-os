package com.liferpg.console;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import org.json.JSONTokener;

/**
 * Isolated WebView activity for logging into a university academic portal
 * and extracting timetable HTML/JSON via injected JavaScript.
 * Follows WakeUp's import flow while keeping SSL errors user-confirmed
 * and clearing WebView session cookies/cache on exit.
 */
public class EduImportActivity extends AppCompatActivity {
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_SCHOOL_NAME = "schoolName";
    public static final String EXTRA_DESKTOP_MODE = "desktopMode";
    public static final String EXTRA_SCRIPT = "script";
    public static final String EXTRA_RESULT_PAYLOAD = "payload";
    public static final String EXTRA_RESULT_URL = "resultUrl";
    public static final String EXTRA_RESULT_DESKTOP = "resultDesktopMode";
    public static final String EXTRA_RESULT_ERROR = "error";

    private static final String DESKTOP_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

    private WebView webView;
    private EditText urlInput;
    private ProgressBar progressBar;
    private Button desktopBtn;
    private Button extractBtn;
    private String extractScript;
    private String mobileUa;
    private boolean desktopMode;
    private boolean extracting;

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Intent intent = getIntent();
        String initialUrl = intent.getStringExtra(EXTRA_URL);
        if (initialUrl == null || initialUrl.trim().isEmpty()) {
            initialUrl = "https://";
        }
        String schoolName = intent.getStringExtra(EXTRA_SCHOOL_NAME);
        desktopMode = intent.getBooleanExtra(EXTRA_DESKTOP_MODE, false);
        extractScript = intent.getStringExtra(EXTRA_SCRIPT);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#F6F1E7"));
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });

        // Top toolbar
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setBackgroundColor(Color.parseColor("#FFFDF9"));
        toolbar.setPadding(dp(8), dp(10), dp(8), dp(8));

        Button closeBtn = makePillButton("×", Color.parseColor("#EDE6D9"), Color.parseColor("#2B241D"));
        closeBtn.setTextSize(18);
        closeBtn.setMinimumWidth(dp(36));
        closeBtn.setOnClickListener(v -> cancelAndFinish());
        toolbar.addView(closeBtn, marginParams(dp(36), dp(36), 0, 0, dp(6), 0));

        Button backBtn = makePillButton("‹", Color.parseColor("#EDE6D9"), Color.parseColor("#2B241D"));
        backBtn.setTextSize(18);
        backBtn.setMinimumWidth(dp(34));
        backBtn.setOnClickListener(v -> {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
            }
        });
        toolbar.addView(backBtn, marginParams(dp(34), dp(36), 0, 0, dp(6), 0));

        urlInput = new EditText(this);
        urlInput.setSingleLine(true);
        urlInput.setTextSize(13);
        urlInput.setTextColor(Color.parseColor("#2B241D"));
        urlInput.setHintTextColor(Color.parseColor("#8A7E71"));
        urlInput.setHint("输入教务网址 (https://...)");
        urlInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        urlInput.setPadding(dp(10), dp(6), dp(10), dp(6));
        GradientDrawable inputBg = new GradientDrawable();
        inputBg.setColor(Color.parseColor("#F3ECE0"));
        inputBg.setCornerRadius(dp(10));
        urlInput.setBackground(inputBg);
        urlInput.setText(initialUrl);
        urlInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO ||
                (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER && event.getAction() == KeyEvent.ACTION_DOWN)) {
                navigateToInputUrl();
                return true;
            }
            return false;
        });
        LinearLayout.LayoutParams inputParams = new LinearLayout.LayoutParams(0, dp(36), 1f);
        toolbar.addView(urlInput, inputParams);

        desktopBtn = makePillButton(desktopMode ? "PC" : "手机", Color.parseColor("#EDE6D9"), Color.parseColor("#2B241D"));
        desktopBtn.setTextSize(11);
        desktopBtn.setOnClickListener(v -> toggleDesktopMode());
        toolbar.addView(desktopBtn, marginParams(dp(46), dp(36), dp(6), 0, 0, 0));

        Button goBtn = makePillButton("前往", Color.parseColor("#C76D2C"), Color.WHITE);
        goBtn.setTextSize(12);
        goBtn.setOnClickListener(v -> navigateToInputUrl());
        toolbar.addView(goBtn, marginParams(dp(50), dp(36), dp(6), 0, 0, 0));

        root.addView(toolbar, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        // Optional school label banner
        if (schoolName != null && !schoolName.trim().isEmpty()) {
            TextView banner = new TextView(this);
            banner.setText("当前：" + schoolName + " · 登录后请切换到「个人课表」完整页面");
            banner.setTextSize(11);
            banner.setTextColor(Color.parseColor("#6B5D4D"));
            banner.setBackgroundColor(Color.parseColor("#F1E8D8"));
            banner.setPadding(dp(12), dp(5), dp(12), dp(5));
            root.addView(banner, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ));
        }

        // Loading progress bar
        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setVisibility(View.GONE);
        root.addView(progressBar, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            dp(3)
        ));

        // WebView
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        mobileUa = settings.getUserAgentString();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        applyUserAgent();

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress >= 100) {
                    progressBar.setVisibility(View.GONE);
                } else {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                }
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri != null && uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    urlInput.setText(url);
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                if (isFinishing() || isDestroyed()) {
                    handler.cancel();
                    return;
                }
                String host = "";
                try {
                    host = Uri.parse(error.getUrl()).getHost();
                } catch (Exception ignored) {}
                new AlertDialog.Builder(EduImportActivity.this)
                    .setTitle("证书安全提示")
                    .setMessage("网站 " + host + " 的 HTTPS 证书验证未通过（校园内网自签证书可能出现此提示）。是否仅在本次导入中继续访问？")
                    .setNegativeButton("取消（推荐）", (d, w) -> handler.cancel())
                    .setPositiveButton("继续访问", (d, w) -> handler.proceed())
                    .setOnCancelListener(d -> handler.cancel())
                    .show();
            }
        });

        root.addView(webView, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            1f
        ));

        // Bottom extraction bar
        LinearLayout bottomBar = new LinearLayout(this);
        bottomBar.setOrientation(LinearLayout.HORIZONTAL);
        bottomBar.setGravity(Gravity.CENTER_VERTICAL);
        bottomBar.setBackgroundColor(Color.parseColor("#FFFDF9"));
        bottomBar.setPadding(dp(12), dp(10), dp(12), dp(12));

        TextView tip = new TextView(this);
        tip.setText("到达「个人课表」完整页面后点击提取\n退出后自动清理本次登录缓存");
        tip.setTextSize(11);
        tip.setTextColor(Color.parseColor("#6B5D4D"));
        bottomBar.addView(tip, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        extractBtn = makePillButton("提取课表", Color.parseColor("#C76D2C"), Color.WHITE);
        extractBtn.setTextSize(14);
        extractBtn.setPadding(dp(18), dp(10), dp(18), dp(10));
        extractBtn.setOnClickListener(v -> runExtractionScript());
        bottomBar.addView(extractBtn, marginParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(42), dp(10), 0, 0, 0));

        root.addView(bottomBar, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        setContentView(root);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    cancelAndFinish();
                }
            }
        });

        String normalized = normalizeUrl(initialUrl);
        if (normalized != null) {
            urlInput.setText(normalized);
            webView.loadUrl(normalized);
        }
    }

    private Button makePillButton(String text, int bgColor, int textColor) {
        Button btn = new Button(this);
        btn.setAllCaps(false);
        btn.setText(text);
        btn.setTextColor(textColor);
        btn.setPadding(dp(6), dp(2), dp(6), dp(2));
        btn.setMinHeight(0);
        btn.setMinWidth(0);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(bgColor);
        bg.setCornerRadius(dp(10));
        btn.setBackground(bg);
        return btn;
    }

    private LinearLayout.LayoutParams marginParams(int w, int h, int l, int t, int r, int b) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(w, h);
        lp.setMargins(l, t, r, b);
        return lp;
    }

    private String normalizeUrl(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || "https://".equals(trimmed) || "http://".equals(trimmed)) {
            return null;
        }
        if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
            trimmed = "https://" + trimmed;
        }
        return (URLUtil.isHttpUrl(trimmed) || URLUtil.isHttpsUrl(trimmed)) ? trimmed : null;
    }

    private void navigateToInputUrl() {
        String target = normalizeUrl(urlInput.getText().toString());
        if (target == null) {
            Toast.makeText(this, "请输入正确的教务网址", Toast.LENGTH_SHORT).show();
            return;
        }
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (imm != null) {
            imm.hideSoftInputFromWindow(urlInput.getWindowToken(), 0);
        }
        urlInput.clearFocus();
        urlInput.setText(target);
        webView.loadUrl(target);
    }

    private void applyUserAgent() {
        WebSettings settings = webView.getSettings();
        settings.setUserAgentString(desktopMode ? DESKTOP_UA : mobileUa);
        updateDesktopButtonStyle();
    }

    private void updateDesktopButtonStyle() {
        if (desktopBtn == null) return;
        desktopBtn.setText(desktopMode ? "PC" : "手机");
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(desktopMode ? "#2E6F95" : "#EDE6D9"));
        bg.setCornerRadius(dp(10));
        desktopBtn.setBackground(bg);
        desktopBtn.setTextColor(desktopMode ? Color.WHITE : Color.parseColor("#2B241D"));
    }

    private void toggleDesktopMode() {
        desktopMode = !desktopMode;
        applyUserAgent();
        String current = webView.getUrl();
        if (current != null && !current.isEmpty()) {
            webView.reload();
        }
        Toast.makeText(this, desktopMode ? "已切换为电脑版 UA" : "已切换为手机版 UA", Toast.LENGTH_SHORT).show();
    }

    private void runExtractionScript() {
        if (extracting) return;
        if (extractScript == null || extractScript.trim().isEmpty()) {
            finishWithError("提取脚本为空");
            return;
        }
        extracting = true;
        extractBtn.setEnabled(false);
        extractBtn.setText("提取中...");

        webView.evaluateJavascript(extractScript, value -> {
            extracting = false;
            extractBtn.setEnabled(true);
            extractBtn.setText("提取课表");

            String decoded = unwrapJsResult(value);
            if (decoded == null || decoded.trim().isEmpty() || "null".equals(decoded.trim())) {
                Toast.makeText(this, "未提取到数据，请确认已打开个人课表页", Toast.LENGTH_LONG).show();
                return;
            }
            Intent data = new Intent();
            data.putExtra(EXTRA_RESULT_PAYLOAD, decoded);
            data.putExtra(EXTRA_RESULT_URL, webView.getUrl());
            data.putExtra(EXTRA_RESULT_DESKTOP, desktopMode);
            setResult(RESULT_OK, data);
            finish();
        });
    }

    private String unwrapJsResult(String raw) {
        if (raw == null) return null;
        try {
            Object parsed = new JSONTokener(raw).nextValue();
            if (parsed instanceof String) {
                return (String) parsed;
            }
            return parsed != null ? parsed.toString() : null;
        } catch (Exception e) {
            return raw;
        }
    }

    private void cancelAndFinish() {
        Intent data = new Intent();
        data.putExtra(EXTRA_RESULT_URL, webView != null ? webView.getUrl() : null);
        data.putExtra(EXTRA_RESULT_DESKTOP, desktopMode);
        setResult(RESULT_CANCELED, data);
        finish();
    }

    private void finishWithError(String msg) {
        Intent data = new Intent();
        data.putExtra(EXTRA_RESULT_ERROR, msg);
        setResult(RESULT_FIRST_USER, data);
        finish();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            try {
                webView.stopLoading();
                WebStorage.getInstance().deleteAllData();
                CookieManager.getInstance().removeAllCookies(null);
                webView.clearCache(true);
                webView.clearFormData();
                webView.clearHistory();
                webView.destroy();
            } catch (Exception ignored) {}
            webView = null;
        }
        super.onDestroy();
    }
}
