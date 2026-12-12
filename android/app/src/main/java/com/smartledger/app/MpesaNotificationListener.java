package com.smartledger.app;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public class MpesaNotificationListener extends NotificationListenerService {
  static final String PREFS_NAME = "smart_ledger_mpesa";
  static final String KEY_QUEUE = "queue";
  private static final Pattern MPESA_PATTERN = Pattern.compile(
    "^\\s*([A-Z0-9]{10})\\s+Confirmed\\b.*(?:Ksh|KES)",
    Pattern.CASE_INSENSITIVE | Pattern.DOTALL
  );

  @Override
  public void onNotificationPosted(StatusBarNotification sbn) {
    if (sbn == null || getPackageName().equals(sbn.getPackageName())) return;
    Notification n = sbn.getNotification();
    if (n == null || n.extras == null) return;

    Bundle extras = n.extras;
    CharSequence big = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
    CharSequence normal = extras.getCharSequence(Notification.EXTRA_TEXT);
    String body = big != null ? big.toString() : (normal != null ? normal.toString() : "");
    if (body.length() < 20 || body.length() > 2000) return;

    Matcher m = MPESA_PATTERN.matcher(body);
    if (!m.find()) return;
    String code = m.group(1).toUpperCase();

    try {
      SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
      JSONArray arr = new JSONArray(prefs.getString(KEY_QUEUE, "[]"));
      for (int i = 0; i < arr.length(); i++) {
        if (code.equals(arr.getJSONObject(i).optString("code"))) return;
      }
      JSONObject entry = new JSONObject();
      entry.put("code", code);
      entry.put("raw", body);
      entry.put("t", System.currentTimeMillis() / 1000L);
      arr.put(entry);

      while (arr.length() > 50) arr.remove(0);
      prefs.edit().putString(KEY_QUEUE, arr.toString()).apply();
    } catch (Exception ignored) {
    }
  }
}
