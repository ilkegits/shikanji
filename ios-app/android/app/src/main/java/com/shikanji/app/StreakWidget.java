package com.shikanji.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Log;
import android.widget.RemoteViews;
import java.io.File;
import java.util.Calendar;

/** The two streak widgets for the home screen: Small (two squares by two, like Word of the day: the flame, the day count and Shi Shi) and Wide
    (four by two: also this week, Monday to Sunday). Each shows one picture, which the app drew with its own fonts
    (../widget-art.js, streakArt). They must be right on days the app is not opened: paper again after midnight, and the
    streak gone after a missed day. So the app hands over a picture for today and for each of the next six days
    (WidgetPlugin.setStreak), and the widget shows the one for the day it is. With no picture for today (the app was never
    opened, or not for a week) it shows the empty one kept inside the app: no streak, an empty week. A tap opens the Streak page. */
public abstract class StreakWidget extends AppWidgetProvider {

    static final String OPEN = "com.shikanji.app.STREAK";        // the tap, sent to MainActivity (WidgetPlugin tells the page)
    private static final String MIDNIGHT = "com.shikanji.app.STREAK_MIDNIGHT";
    static final String FILE = "widget-streak-";                  // then "s" or "w", "-", the day, ".webp"

    public static class Small extends StreakWidget {
        @Override char size() { return 's'; }
        @Override int layout() { return R.layout.widget_streak_small; }
        @Override int empty() { return R.drawable.widget_streak_small_empty; }
    }

    public static class Wide extends StreakWidget {
        @Override char size() { return 'w'; }
        @Override int layout() { return R.layout.widget_streak_wide; }
        @Override int empty() { return R.drawable.widget_streak_wide_empty; }
    }

    abstract char size();
    abstract int layout();
    abstract int empty();

    static String file(char size, String day) { return FILE + size + "-" + day + ".webp"; }

    /** draws every streak widget on the home screen again; returns how many there are */
    static int refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int n = 0;
        for (StreakWidget w : new StreakWidget[] { new Small(), new Wide() }) {
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, w.getClass()));
            if (ids.length > 0) w.draw(ctx, m, ids);
            n += ids.length;
        }
        return n;
    }

    private void draw(Context ctx, AppWidgetManager m, int[] ids) {
        Bitmap art = BitmapFactory.decodeFile(new File(ctx.getFilesDir(), file(size(), WordWidget.today())).getPath());   // null when there is none
        RemoteViews v = new RemoteViews(ctx.getPackageName(), layout());
        if (art != null) v.setImageViewBitmap(R.id.widget_art, art);
        else v.setImageViewResource(R.id.widget_art, empty());
        Intent open = new Intent(ctx, MainActivity.class).setAction(OPEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.widget_art, PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        m.updateAppWidget(ids, v);
        atMidnight(ctx, true);
    }

    /** wakes the widgets at midnight, for the new day's picture (WordWidget.armMidnight). The half-hourly update
        (res/xml/streak_*_widget.xml) is there as well, in case the phone skips it. One alarm for both sizes */
    private static void atMidnight(Context ctx, boolean on) { WordWidget.armMidnight(ctx, Small.class, MIDNIGHT, on); }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) { draw(ctx, m, ids); }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        // midnight, or the clock or the time zone was changed: "today" may be another day now
        if (MIDNIGHT.equals(a)) Log.i("ShiWidget", "streak: midnight, drawn again for " + WordWidget.today());   // android.sh waits for this line
        if (MIDNIGHT.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) {
            atMidnight(ctx, false);   // rung, or set for a midnight that has moved: drawing sets the next one
            refresh(ctx);
        }
        else super.onReceive(ctx, intent);
    }

    @Override
    public void onDisabled(Context ctx) {   // the last widget of this size was taken off the home screen: stop the alarm if the other size is gone too
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        if (m.getAppWidgetIds(new ComponentName(ctx, Small.class)).length + m.getAppWidgetIds(new ComponentName(ctx, Wide.class)).length == 0) atMidnight(ctx, false);
    }
}
