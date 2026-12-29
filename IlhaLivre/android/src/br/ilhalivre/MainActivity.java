package br.ilhalivre;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** Full screen host for the game. All files are served from the APK. Only playing online uses the network. */
public class MainActivity extends Activity
{
	private static final String ORIGIN = "https://appassets.androidplatform.net/";
	private WebView mView;

	/** Lets the page know that it runs inside the app */
	public static class Bridge
	{
		@JavascriptInterface public int version() { return 1; }
	}

	@Override protected void onCreate(Bundle inState)
	{
		super.onCreate(inState);
		getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
		useFastestDisplayMode();

		mView = new WebView(this);
		WebSettings settings = mView.getSettings();
		settings.setJavaScriptEnabled(true);
		settings.setDomStorageEnabled(true);
		settings.setMediaPlaybackRequiresUserGesture(false);
		settings.setAllowFileAccess(false);
		settings.setAllowContentAccess(false);
		settings.setTextZoom(100);
		mView.addJavascriptInterface(new Bridge(), "IlhaApp");
		mView.setBackgroundColor(0xff0f7c84);
		mView.setOverScrollMode(View.OVER_SCROLL_NEVER);
		mView.setWebViewClient(new WebViewClient()
		{
			@Override public WebResourceResponse shouldInterceptRequest(WebView inView, WebResourceRequest inRequest) { return serve(inRequest.getUrl().toString()); }
			@Override public boolean shouldOverrideUrlLoading(WebView inView, String inURL) { return !inURL.startsWith(ORIGIN); }
		});
		setContentView(mView);
		getWindow().getDecorView().setOnSystemUiVisibilityChangeListener(new View.OnSystemUiVisibilityChangeListener()
		{
			@Override public void onSystemUiVisibilityChange(int inVisibility) { if ((inVisibility & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) hideBars(); }
		});
		mView.loadUrl(ORIGIN + "index.html");
	}

	/** Picks the display mode with the highest refresh rate at the current resolution (144 Hz on the Edge 70 Fusion) */
	private void useFastestDisplayMode()
	{
		Display display = ((WindowManager)getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay();
		Display.Mode best = display.getMode();
		for (Display.Mode mode : display.getSupportedModes())
			if (mode.getPhysicalWidth() == best.getPhysicalWidth() && mode.getPhysicalHeight() == best.getPhysicalHeight() && mode.getRefreshRate() > best.getRefreshRate())
				best = mode;
		WindowManager.LayoutParams params = getWindow().getAttributes();
		params.preferredDisplayModeId = best.getModeId();
		if (Build.VERSION.SDK_INT >= 28)
		{
			// Draw around the camera hole. The field is newer than the SDK we compile against.
			try { WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(params, Build.VERSION.SDK_INT >= 30 ? 3 : 1); }
			catch (Exception e) { /* keep the default */ }
		}
		getWindow().setAttributes(params);
	}

	private WebResourceResponse serve(String inURL)
	{
		if (inURL.startsWith(ORIGIN))
		{
			String path = inURL.substring(ORIGIN.length()).split("[?#]")[0];
			String type = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
			try { return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, getAssets().open("web/" + path)); }
			catch (IOException e) { /* fall through */ }
		}
		return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
	}

	@Override public void onWindowFocusChanged(boolean inHasFocus)
	{
		super.onWindowFocusChanged(inHasFocus);
		if (inHasFocus)
			hideBars();
	}

	/** Hides the status and navigation bars, again whenever they come back */
	private void hideBars()
	{
		if (Build.VERSION.SDK_INT >= 30)
		{
			// Newer than the SDK we compile against: getInsetsController().setSystemBarsBehavior(show for a moment on a swipe), then hide(systemBars)
			try
			{
				Object controller = android.view.Window.class.getMethod("getInsetsController").invoke(getWindow());
				Class<?> type = Class.forName("android.view.WindowInsetsController");
				type.getMethod("setSystemBarsBehavior", int.class).invoke(controller, 2);
				type.getMethod("hide", int.class).invoke(controller, 1 | 2 | 4);
			}
			catch (Exception e) { /* the flags below still work */ }
		}
		getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
	}

	@Override public void onBackPressed() { mView.evaluateJavascript("window.ilhaBack && ilhaBack()", null); }
	@Override protected void onPause() { super.onPause(); mView.onPause(); }
	@Override protected void onResume() { super.onResume(); mView.onResume(); hideBars(); }
	@Override protected void onDestroy() { mView.destroy(); super.onDestroy(); }
}
