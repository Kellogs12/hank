package com.notdxbi.dxbi.tv

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * Remind me with Hank closed: the plugin's phone.reminders.upcoming, handed to Android's alarms. Each
 * says its episode at the air time; they're set again after a restart or an update (Android forgets them).
 */
object Reminders {
    const val CHANNEL = "reminders"
    private const val PREFS = "reminders"

    /** [list]: [{ id, t, title, body }], replacing whatever was set before */
    fun schedule(context: Context, list: JSONArray) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("list", list.toString()).apply()
        arm(context, list)
    }

    fun rearm(context: Context) {
        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("list", null) ?: return
        arm(context, runCatching { JSONArray(saved) }.getOrElse { JSONArray() })
    }

    private fun arm(context: Context, list: JSONArray) {
        val alarms = context.getSystemService(AlarmManager::class.java) ?: return
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        for (i in 0 until prefs.getInt("count", 0)) alarms.cancel(pending(context, i, null))
        val now = System.currentTimeMillis()
        var n = 0
        for (i in 0 until list.length()) {
            val o = list.optJSONObject(i) ?: continue
            val t = o.optLong("t")
            if (t <= now) continue
            // (inexact is fine for "it's out": no exact-alarm permission to ask for)
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pending(context, n++, o))
        }
        prefs.edit().putInt("count", n).apply()
    }

    // (one slot per alarm: cancelling matches the action and request code, not the extras)
    private fun pending(context: Context, slot: Int, o: JSONObject?): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).setAction("com.notdxbi.dxbi.REMINDER.$slot")
        o?.let { intent.putExtra("id", it.optString("id")).putExtra("title", it.optString("title")).putExtra("body", it.optString("body")) }
        return PendingIntent.getBroadcast(context, slot, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun show(context: Context, id: String, title: String, body: String) {
        val manager = NotificationManagerCompat.from(context)
        if (!manager.areNotificationsEnabled()) return
        if (Build.VERSION.SDK_INT >= 26) {
            context.getSystemService(NotificationManager::class.java)?.createNotificationChannel(NotificationChannel(CHANNEL, context.getString(R.string.reminders_channel), NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
            PendingIntent.getActivity(context, id.hashCode(), it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_play)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        try { manager.notify("remind:$id", 0, notification) } catch (_: SecurityException) { /* notifications turned off meanwhile */ }
    }
}

/** An alarm Reminders set going off, or the phone restarting or Hank updating (the alarms are set again) */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> Reminders.rearm(context)
            else -> Reminders.show(context, intent.getStringExtra("id").orEmpty(), intent.getStringExtra("title").orEmpty(), intent.getStringExtra("body").orEmpty())
        }
    }
}
