package com.bcgordon.meadow;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.MotionEvent;
import android.widget.LinearLayout;
import android.widget.TextView;

/** A place's picture with its name over the foot of it, outlined while the pointer is on it. */
final class Tile extends LinearLayout {
    final Place place;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final Paint shade = new Paint(), edge = new Paint();
    private final Matrix fit = new Matrix();
    private final float dp;
    private final TextView name;
    private Bitmap picture;

    Tile(Context context, Place place, Typeface serif, Typeface sans) {
        super(context);
        this.place = place;
        dp = getResources().getDisplayMetrics().density;
        setOrientation(VERTICAL);
        setGravity(Gravity.BOTTOM);
        setPadding(px(26), px(18), px(26), px(18));
        setBackgroundColor(0xff14253f);
        setClickable(true);
        setFocusable(true);
        setDefaultFocusHighlightEnabled(false);
        setContentDescription(place.name + ". " + place.blurb);

        name = new TextView(context);
        name.setText(place.name);
        name.setTypeface(serif);
        name.setTextSize(35);
        name.setTextColor(0xffe8f0f7);
        name.setIncludeFontPadding(false);
        addView(name, LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        TextView blurb = new TextView(context);
        blurb.setText(place.blurb);
        blurb.setTypeface(sans);
        blurb.setTextSize(16);
        blurb.setLineSpacing(0, 1.15f);
        blurb.setTextColor(0xffe8f0f7);
        blurb.setPadding(0, px(5), 0, 0);
        addView(blurb, LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);

        edge.setColor(0xff7eb8d4);
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeWidth(px(10)); // half of it falls outside the tile
    }

    void show(Bitmap bitmap) {
        bitmap.setHasMipMap(true); // the pictures are shown much smaller than they are
        picture = bitmap;
        invalidate();
    }

    @Override public boolean onHoverEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_HOVER_ENTER) setHovered(true);
        if (event.getAction() == MotionEvent.ACTION_HOVER_EXIT) setHovered(false);
        return true;
    }

    @Override protected void drawableStateChanged() {
        super.drawableStateChanged();
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        int w = getWidth(), h = getHeight();
        if (picture != null) {
            float s = Math.max((float) w / picture.getWidth(), (float) h / picture.getHeight());
            fit.setScale(s, s);
            fit.postTranslate((w - picture.getWidth() * s) * place.x, (h - picture.getHeight() * s) * place.y);
            canvas.drawBitmap(picture, fit, paint);
        }
        float top = Math.max(0, name.getTop() - 64 * dp);
        shade.setShader(new LinearGradient(0, top, 0, h, new int[]{0x000a1628, 0xc70a1628, 0xf00a1628},
                new float[]{0, .55f, 1}, Shader.TileMode.CLAMP));
        canvas.drawRect(0, top, w, h, shade);
    }

    @Override public void onDrawForeground(Canvas canvas) {
        super.onDrawForeground(canvas);
        if (isHovered() || isFocused() || isPressed()) canvas.drawRect(0, 0, getWidth(), getHeight(), edge);
    }

    private int px(float n) {
        return Math.round(n * dp);
    }
}
