package com.shikanji.app;

import android.animation.Keyframe;
import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import java.io.File;
import org.json.JSONObject;

/** Scratching the Word of the day widget on the home screen (3.45.206; ilkem: "when it's a new one you should be able to
    scratch it, the thumb's scratch not as thick, the widget is small, a light pop when the hanzi is revealed").
    A widget only hears taps, never a finger moving over it, so a tap on the gold opens this: a see-through window with
    the same gold card laid exactly over the widget (the home screen says where it is: getSourceBounds), and today's word
    under it. Rubbing takes the gold off along the thumb, in a line a bit over a tenth of the card wide (the app's own
    scratch card uses a sixth). Once about half is off the gold falls away, the card gives a light pop and a light tap is
    felt, as in the app (index.html, hdxReveal); the widget under it is already showing the word, and the window goes.
    A home screen may draw its widgets smaller than it says they are (Samsung's does, about 83%): the card then lay too low
    and too far right (2026-12-25, ilkem's phone). It now sits on the widget's true middle and covers it on every side,
    growing from the widget's size and going back to it.
    A tap beside the card, or Back, closes it with the gold still on. */
public class ScratchActivity extends Activity {

    static final String MIDDLE = "middle";   // MIDDLE: the tap came from a quarter (widget_word.xml), whose first corner is the widget's middle

    private FrameLayout root;
    private Card card;
    private boolean leaving;
    private float drawn = 1f;   // how big the home screen draws the widget, next to the size it says it has

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        quiet(true);
        String day = WordWidget.today();
        JSONObject word = WordWidget.entry(this, day);
        File f = WordWidget.art(this, day);
        Bitmap under = word != null && f.exists() ? BitmapFactory.decodeFile(f.getPath()) : null;
        if (under == null || WordWidget.uncovered(this, day, word)) {   // nothing to scratch (any more): the app, on today's word
            startActivity(new Intent(this, MainActivity.class).setAction(WordWidget.OPEN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
            return;
        }
        Window w = getWindow();
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) { w.setStatusBarContrastEnforced(false); w.setNavigationBarContrastEnforced(false); }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) w.setDecorFitsSystemWindows(false);
        else w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        // the window stops above the button bar; no widget sits down there. (The grey band behind the three buttons in
        // 3.45.209 was the bar's contrast backing: only turning it off in the theme, style Scratch, took it away)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            android.view.WindowMetrics m = getWindowManager().getCurrentWindowMetrics();
            android.graphics.Insets nav = m.getWindowInsets().getInsetsIgnoringVisibility(android.view.WindowInsets.Type.navigationBars());
            if (nav.bottom > 0) {
                android.view.WindowManager.LayoutParams lp = w.getAttributes();
                lp.gravity = android.view.Gravity.TOP;
                lp.width = android.view.WindowManager.LayoutParams.MATCH_PARENT;
                lp.height = m.getBounds().height() - nav.bottom;
                w.setAttributes(lp);
                Log.i("ShiWidget", "word: scratch window " + lp.height + " high, above a bar of " + nav.bottom);
            }
        }

        root = new FrameLayout(this);
        card = new Card(this, under, BitmapFactory.decodeResource(getResources(), R.drawable.widget_before), () -> {
            WordWidget.markSeen(this, day, word);
            int n = WordWidget.refresh(this);   // under the card the widget turns to the word now, so nothing jumps when the window goes
            Log.i("ShiWidget", "word: scratched off " + word.optString("h") + " (" + n + " widgets)");
            root.postDelayed(this::leave, 820);
        });
        card.setVisibility(View.INVISIBLE);   // until it is in place
        root.addView(card, new FrameLayout.LayoutParams(0, 0));
        root.setOnClickListener(v -> leave());
        setContentView(root);
        root.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> place());
    }

    /** the card where the widget's picture is: a square, as big as the widget's shorter side, in its middle. On a home screen
        that draws the widget smaller than it says, the card is that much bigger, by the same on every side */
    private void place() {
        Rect b = getIntent().getSourceBounds();
        int[] at = new int[2];
        root.getLocationOnScreen(at);
        int side, x, y;
        if (b != null && b.width() > 0 && b.height() > 0 && getIntent().getBooleanExtra(MIDDLE, false)) {
            side = 2 * Math.min(b.width(), b.height());   // of a quarter
            x = b.left - side / 2 - at[0];
            y = b.top - side / 2 - at[1];
            drawn = drawnSize(2 * b.width());
        } else if (b != null && b.width() > 0 && b.height() > 0) {
            side = Math.min(b.width(), b.height());
            x = b.left + (b.width() - side) / 2 - at[0];
            y = b.top + (b.height() - side) / 2 - at[1];
        } else {   // the home screen didn't say where: in the middle of the screen
            side = Math.round(Math.min(root.getWidth(), root.getHeight()) * .62f);
            x = (root.getWidth() - side) / 2;
            y = (root.getHeight() - side) / 2;
        }
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) card.getLayoutParams();
        if (lp.width != side || lp.leftMargin != x || lp.topMargin != y) {
            lp.width = lp.height = side; lp.leftMargin = x; lp.topMargin = y;
            card.setLayoutParams(lp);
            if (card.getVisibility() != View.VISIBLE) Log.i("ShiWidget", "word: scratch card at " + x + "," + y + " size " + side + (b == null ? " (no widget bounds)" : ""));
        }
        if (card.getVisibility() == View.VISIBLE) return;
        card.setVisibility(View.VISIBLE);
        if (drawn < 1f) {   // up from the widget, evenly to all sides
            card.setScaleX(drawn); card.setScaleY(drawn);
            card.animate().scaleX(1f).scaleY(1f).setDuration(180).setInterpolator(new DecelerateInterpolator()).start();
        }
    }

    /** the width the home screen gives the widget, over the width it says the widget has: under 1 when it draws it smaller.
        1 when they are about the same, or when the home screen does not say */
    private float drawnSize(int says) {
        AppWidgetManager m = AppWidgetManager.getInstance(this);
        float px = 0f;
        for (int id : m.getAppWidgetIds(new ComponentName(this, WordWidget.class))) {   // more than one on the home screen: the one nearest in size
            float p = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) * getResources().getDisplayMetrics().density;
            if (p > 0f && (px == 0f || Math.abs(p - says) < Math.abs(px - says))) px = p;
        }
        float s = px / says;
        Log.i("ShiWidget", "word: the widget is given " + Math.round(px) + " px and says " + says);
        return s > .6f && s < .95f ? s : 1f;
    }

    private void leave() {
        if (leaving) return;
        leaving = true;
        if (drawn < 1f && card != null) card.animate().scaleX(drawn).scaleY(drawn).setDuration(140).start();   // back down onto the widget
        root.animate().alpha(0f).setDuration(140).withEndAction(() -> { finish(); quiet(false); }).start();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { leave(); }

    @Override
    protected void onPause() {
        super.onPause();
        if (!isFinishing() && card != null && !card.done) finish();   // the home button, or the screen went off: not left over the home screen
    }

    @SuppressWarnings("deprecation")
    private void quiet(boolean opening) {   // no window animation: the card must simply be there, over the widget
        if (Build.VERSION.SDK_INT >= 34) overrideActivityTransition(opening ? OVERRIDE_TRANSITION_OPEN : OVERRIDE_TRANSITION_CLOSE, 0, 0);
        else overridePendingTransition(0, 0);
    }

    /** the card: today's word, and the gold over it, which the thumb rubs away */
    static class Card extends View {
        private final Bitmap word, foilArt;
        private final Runnable onReveal;
        private final Paint pic = new Paint(Paint.FILTER_BITMAP_FLAG), rub = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path clip = new Path();
        private final RectF box = new RectF();
        private Bitmap foil;
        private Canvas foilCanvas;
        private int[] spots;   // where the gold was at the start, sampled: how much of it is gone
        private float lastX, lastY, moved, foilAlpha = 1f, foilScale = 1f;
        private boolean down;
        private long checked;
        boolean done;

        Card(Context ctx, Bitmap word, Bitmap foilArt, Runnable onReveal) {
            super(ctx);
            this.word = word; this.foilArt = foilArt; this.onReveal = onReveal;
            rub.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
            rub.setStyle(Paint.Style.STROKE);
            rub.setStrokeCap(Paint.Cap.ROUND);
            rub.setStrokeJoin(Paint.Join.ROUND);
            setClickable(true);   // a touch on the card is not a tap beside it
        }

        @Override
        protected void onSizeChanged(int w, int h, int ow, int oh) {
            if (w <= 0 || h <= 0 || done) return;
            box.set(0, 0, w, h);
            clip.reset();
            float r = w * 26f / 200f;   // the pictures' own round corners (widget-art.js)
            clip.addRoundRect(box, r, r, Path.Direction.CW);
            foil = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            foilCanvas = new Canvas(foil);
            foilCanvas.drawBitmap(foilArt, null, box, pic);
            rub.setStrokeWidth(w * .115f);
            int step = Math.max(2, w / 70), n = 0;
            int[] all = new int[(w / step + 1) * (h / step + 1)];
            for (int y = step / 2; y < h; y += step) for (int x = step / 2; x < w; x += step)
                if (Color.alpha(foil.getPixel(x, y)) > 200) all[n++] = y * w + x;
            spots = java.util.Arrays.copyOf(all, n);
        }

        @Override
        protected void onDraw(Canvas c) {
            c.drawBitmap(word, null, box, pic);
            if (foil == null || foilAlpha <= 0f) return;
            c.save();
            c.clipPath(clip);
            c.scale(foilScale, foilScale, box.centerX(), box.centerY());
            pic.setAlpha(Math.round(255 * foilAlpha));
            c.drawBitmap(foil, 0, 0, pic);
            pic.setAlpha(255);
            c.restore();
        }

        private void rubTo(float x, float y) {
            foilCanvas.drawLine(lastX, lastY, x + .01f, y, rub);
            moved += (float) Math.hypot(x - lastX, y - lastY);
            lastX = x; lastY = y;
        }

        private float cleared() {
            if (spots.length == 0) return 1f;
            int w = foil.getWidth(), gone = 0;
            int[] px = new int[w * foil.getHeight()];
            foil.getPixels(px, 0, w, 0, 0, w, foil.getHeight());
            for (int i : spots) if ((px[i] >>> 24) < 50) gone++;
            return gone / (float) spots.length;
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            if (done || foil == null) return true;
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    down = true; lastX = e.getX(); lastY = e.getY();
                    getParent().requestDisallowInterceptTouchEvent(true);
                    rubTo(lastX, lastY);
                    invalidate();
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (!down) return true;
                    for (int i = 0; i < e.getHistorySize(); i++) rubTo(e.getHistoricalX(i), e.getHistoricalY(i));
                    rubTo(e.getX(), e.getY());
                    invalidate();
                    long now = System.currentTimeMillis();
                    if (moved > getWidth() * .8f && now - checked > 150) { checked = now; if (cleared() > .5f) reveal("rub"); }
                    return true;
                case MotionEvent.ACTION_UP:
                    if (down) { down = false; if (cleared() > .4f) reveal("lift"); }
                    return true;
                case MotionEvent.ACTION_CANCEL:
                    down = false;
                    return true;
            }
            return true;
        }

        /** the gold falls away (fades as it grows, as the app's does) and the card pops: a little bigger, then back */
        private void reveal(String how) {
            if (done) return;
            done = true;
            Log.i("ShiWidget", "word: revealed by " + how + ", " + Math.round(cleared() * 100) + "% of the gold off");
            performHapticFeedback(Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.KEYBOARD_TAP);
            ValueAnimator fall = ValueAnimator.ofFloat(0f, 1f).setDuration(380);
            fall.setInterpolator(new DecelerateInterpolator());
            fall.addUpdateListener(a -> { float t = (float) a.getAnimatedValue(); foilAlpha = 1f - t; foilScale = 1f + .25f * t; invalidate(); });
            fall.start();
            ObjectAnimator pop = ObjectAnimator.ofPropertyValuesHolder(this, PropertyValuesHolder.ofKeyframe(View.SCALE_X, popKeys()), PropertyValuesHolder.ofKeyframe(View.SCALE_Y, popKeys()));
            pop.setDuration(420);
            pop.setInterpolator(new PathInterpolator(.3f, .6f, .4f, 1f));
            pop.start();
            onReveal.run();
        }

        private static Keyframe[] popKeys() { return new Keyframe[] { Keyframe.ofFloat(0f, 1f), Keyframe.ofFloat(.45f, 1.07f), Keyframe.ofFloat(1f, 1f) }; }
    }
}
