package com.smartledger.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

@CapacitorPlugin(name = "MpesaBridge")
public class MpesaBridgePlugin extends Plugin {
  @PluginMethod
  public void isEnabled(PluginCall call) {
    String flat = Settings.Secure.getString(
      getContext().getContentResolver(),
      "enabled_notification_listeners"
    );
    boolean ok = flat != null && flat.contains(getContext().getPackageName());
    JSObject ret = new JSObject();
    ret.put("enabled", ok);
    call.resolve(ret);
  }

  @PluginMethod
  public void openNotificationAccess(PluginCall call) {
    try {
      Intent intent = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      getContext().startActivity(intent);
      call.resolve();
    } catch (Exception e) {
      call.reject("ERR_OPEN_SETTINGS");
    }
  }

  @PluginMethod
  public void openBatterySettings(PluginCall call) {
    try {
      Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      getContext().startActivity(intent);
      call.resolve();
    } catch (Exception e) {
      call.reject("ERR_OPEN_BATTERY");
    }
  }

  @PluginMethod
  public void drainQueue(PluginCall call) {
    try {
      SharedPreferences prefs = getContext().getSharedPreferences(
        MpesaNotificationListener.PREFS_NAME,
        Context.MODE_PRIVATE
      );
      String raw = prefs.getString(MpesaNotificationListener.KEY_QUEUE, "[]");
      prefs.edit().remove(MpesaNotificationListener.KEY_QUEUE).apply();

      JSONArray src = new JSONArray(raw);
      JSArray out = new JSArray();
      for (int i = 0; i < src.length(); i++) {
        out.put(src.getJSONObject(i));
      }
      JSObject ret = new JSObject();
      ret.put("items", out);
      call.resolve(ret);
    } catch (Exception e) {
      JSObject ret = new JSObject();
      ret.put("items", new JSArray());
      call.resolve(ret);
    }
  }
}
