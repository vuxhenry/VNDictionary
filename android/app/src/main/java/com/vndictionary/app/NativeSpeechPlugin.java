package com.vndictionary.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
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
import java.util.ArrayList;

@CapacitorPlugin(
    name = "NativeSpeech",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class NativeSpeechPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        boolean available = getContext().getPackageManager().resolveActivity(intent, 0) != null;
        JSObject ret = new JSObject();
        ret.put("available", available);
        call.resolve(ret);
    }

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphonePermsCallback");
            return;
        }
        launchRecognizer(call);
    }

    @PermissionCallback
    private void microphonePermsCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            launchRecognizer(call);
        } else {
            call.reject("Vui lòng cấp quyền micro trong Cài đặt thiết bị để tra từ bằng giọng nói");
        }
    }

    private void launchRecognizer(PluginCall call) {
        String lang = call.getString("lang", "en-US");
        String prompt = call.getString("prompt", "Nói từ cần tra...");

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);

        try {
            startActivityForResult(call, intent, "handleSpeechResult");
        } catch (ActivityNotFoundException e) {
            call.reject("Thiết bị chưa cài dịch vụ nhận diện giọng nói (Google Speech / Samsung Voice Input)");
        } catch (Exception e) {
            call.reject("Không thể mở nhận diện giọng nói: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void handleSpeechResult(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> matches = result
                .getData()
                .getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            JSObject ret = new JSObject();
            if (matches != null && !matches.isEmpty()) {
                ret.put("text", matches.get(0));
                JSArray arr = new JSArray();
                for (String m : matches) {
                    arr.put(m);
                }
                ret.put("matches", arr);
                ret.put("cancelled", false);
                call.resolve(ret);
                return;
            }
            call.reject("Không nghe rõ từ vừa nói, vui lòng thử lại");
            return;
        }

        JSObject ret = new JSObject();
        ret.put("text", "");
        ret.put("cancelled", true);
        call.resolve(ret);
    }
}
