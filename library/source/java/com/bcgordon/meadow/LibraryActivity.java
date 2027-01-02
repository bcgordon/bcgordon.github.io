package com.bcgordon.meadow;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The front page of lifeinthemeadow.com as a window in the headset. Each tile opens its place in the browser. */
public class LibraryActivity extends Activity {
    static final String SITE = "https://lifeinthemeadow.com/";
    static final String BROWSER = "com.oculus.browser";
    private static final int PALE = 0xffe8f0f7, SOFT = 0xffa9c6da;

    private final ExecutorService errands = Executors.newSingleThreadExecutor();
    private final Map<String, Bitmap> pictures = new HashMap<String, Bitmap>();
    private List<Place> places = new ArrayList<Place>();
    private List<Tile> tiles = new ArrayList<Tile>();
    private Shelf shelf;
    private Typeface serif, italic, sans;
    private float dp;
    private volatile boolean asking;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        dp = getResources().getDisplayMetrics().density;
        serif = Typeface.createFromAsset(getAssets(), "fonts/garamond-semibold.ttf");
        italic = Typeface.createFromAsset(getAssets(), "fonts/garamond-italic.ttf");
        sans = Typeface.createFromAsset(getAssets(), "fonts/inter.ttf");
        // A new version starts from the copies packed with it, not from ones an older version kept.
        shelf = new Shelf(new File(getFilesDir(), "site-" + version()), getAssets());
        places = onHand();
        lay();
        errands.execute(new Runnable() {
            @Override public void run() {
                for (Place p : onHand()) put(p.picture);
            }
        });
    }

    /** Whenever the window is opened or come back to, see if the front page has changed. */
    @Override protected void onResume() {
        super.onResume();
        if (asking) return;
        asking = true;
        errands.execute(new Runnable() {
            @Override public void run() {
                try {
                    refresh();
                } catch (IOException e) {
                    Log.i("Library", "keeping the tiles on hand: " + e);
                } finally {
                    asking = false;
                }
            }
        });
    }

    @Override protected void onDestroy() {
        errands.shutdownNow();
        super.onDestroy();
    }

    @Override public void onConfigurationChanged(Configuration now) {
        super.onConfigurationChanged(now);
        dp = getResources().getDisplayMetrics().density;
        lay();
    }

    private long version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode();
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return 0;
        }
    }

    private List<Place> onHand() {
        byte[] page = shelf.get(SITE);
        return page == null ? new ArrayList<Place>() : Place.read(new String(page, StandardCharsets.UTF_8), SITE);
    }

    private void refresh() throws IOException {
        Shelf.Fetched page = shelf.fetch(SITE);
        List<Place> now = page == null ? onHand()
                : Place.read(new String(page.bytes, StandardCharsets.UTF_8), SITE);
        if (now.isEmpty()) throw new IOException("no tiles on the page");
        List<String> changed = new ArrayList<String>();
        for (Place p : now) {
            try {
                Shelf.Fetched picture = shelf.fetch(p.picture);
                if (picture != null && decode(picture.bytes) != null) {
                    shelf.keep(picture);
                    changed.add(p.picture);
                }
            } catch (IOException e) {
                Log.i("Library", p.picture + ": " + e); // the tile is still worth showing
            }
        }
        // The page is kept only once its pictures are in.
        if (page != null) {
            shelf.keep(page);
            final List<Place> fresh = now;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    places = fresh;
                    lay();
                }
            });
            for (Place p : now) if (!changed.contains(p.picture)) put(p.picture);
        }
        for (String picture : changed) put(picture);
    }

    /** Decodes a picture, off the main thread, and hangs it on its tile. */
    private void put(final String address) {
        byte[] bytes = shelf.get(address);
        final Bitmap bitmap = bytes == null ? null : decode(bytes);
        if (bitmap == null) return;
        runOnUiThread(new Runnable() {
            @Override public void run() {
                pictures.put(address, bitmap);
                for (Tile t : tiles) if (t.place.picture.equals(address)) t.show(bitmap);
            }
        });
    }

    private static Bitmap decode(byte[] bytes) {
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
    }

    private void lay() {
        int wide = getResources().getConfiguration().screenWidthDp;
        int across = wide >= 960 ? 3 : wide >= 600 ? 2 : 1;

        LinearLayout page = column();
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(across == 3 ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        head.setGravity(across == 3 ? Gravity.CENTER_VERTICAL : Gravity.START);
        head.setPadding(px(26), px(14), px(26), px(16));
        TextView title = words(getString(R.string.app_name), italic, 44, PALE);
        title.setIncludeFontPadding(false);
        head.addView(title, across == 3 ? new LinearLayout.LayoutParams(0, -2, 1) : new LinearLayout.LayoutParams(-1, -2));
        head.addView(words("Pick a place. When it opens in the browser, choose Enter VR.", sans, 17, SOFT));
        page.addView(head);

        tiles = new ArrayList<Tile>();
        LinearLayout row = null;
        int rows = (places.size() + across - 1) / across;
        for (int i = 0; i < rows * across; i++) {
            if (i % across == 0) {
                row = new LinearLayout(this);
                // Rows share the height of the window, and scroll once there are too many to.
                LinearLayout.LayoutParams share = new LinearLayout.LayoutParams(-1, 0, 1);
                if (i > 0) share.topMargin = px(4);
                page.addView(row, share);
            }
            View cell;
            if (i < places.size()) {
                Tile tile = new Tile(this, places.get(i), serif, sans);
                tile.setMinimumHeight(px(270));
                Bitmap picture = pictures.get(tile.place.picture);
                if (picture != null) tile.show(picture);
                tile.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        open(((Tile) v).place);
                    }
                });
                tiles.add(tile);
                cell = tile;
            } else {
                cell = new View(this);
            }
            LinearLayout.LayoutParams share = new LinearLayout.LayoutParams(0, -1, 1);
            if (i % across > 0) share.leftMargin = px(4);
            row.addView(cell, share);
        }

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setFitsSystemWindows(true);
        scroll.addView(page, new ViewGroup.LayoutParams(-1, -2));
        setContentView(scroll);
    }

    /** In the headset's own browser; anything else that opens web pages if that one is missing. */
    void open(Place place) {
        Intent go = new Intent(Intent.ACTION_VIEW, Uri.parse(place.url))
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(new Intent(go).setPackage(BROWSER));
        } catch (ActivityNotFoundException noQuestBrowser) {
            try {
                startActivity(go);
            } catch (ActivityNotFoundException none) {
                Toast.makeText(this, "Open " + place.url + " in a browser", Toast.LENGTH_LONG).show();
            }
        }
    }

    private LinearLayout column() {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        return column;
    }

    private TextView words(String text, Typeface face, float size, int color) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTypeface(face);
        view.setTextSize(size);
        view.setTextColor(color);
        return view;
    }

    private int px(float n) {
        return Math.round(n * dp);
    }
}
