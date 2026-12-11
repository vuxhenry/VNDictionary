package com.vndictionary.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeSpeechPlugin.class);
        super.onCreate(savedInstanceState);
        handleLookupIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleLookupIntent(intent);
    }

    private void handleLookupIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        CharSequence rawText = null;

        if (Intent.ACTION_PROCESS_TEXT.equals(action)) {
            rawText = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
        } else if (Intent.ACTION_SEND.equals(action) && "text/plain".equals(intent.getType())) {
            rawText = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        }

        if (rawText == null) return;
        String cleaned = rawText.toString().trim();
        if (cleaned.isEmpty()) return;

        // Keep reasonable max length in case user selected a paragraph
        if (cleaned.length() > 80) {
            cleaned = cleaned.substring(0, 80).trim();
        }

        final String quoted = JSONObject.quote(cleaned);
        final String js =
            "window.__VNDICT_PENDING_WORD__ = " + quoted + ";" +
            "window.dispatchEvent(new CustomEvent('vndict:lookup', { detail: " + quoted + " }));";

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript(js, null)
            );
        }
    }
}
