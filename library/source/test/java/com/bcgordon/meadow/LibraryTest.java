package com.bcgordon.meadow;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.*;

/** Build the APK first: the tests use the page, pictures and resources that build.sh packed. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, qualifiers = "w1280dp-h800dp-land-mdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@LooperMode(LooperMode.Mode.PAUSED)
public class LibraryTest {
    /** Stands in for the site. What is not here can't be reached. */
    static final Map<String, byte[]> web = new HashMap<>();
    static final List<String> asked = Collections.synchronizedList(new ArrayList<>());

    @BeforeClass public static void standIn() {
        try {
            URL.setURLStreamHandlerFactory(p -> !p.equals("https") ? null : new URLStreamHandler() {
                @Override protected URLConnection openConnection(URL url) { return new Answer(url); }
            });
        } catch (Error alreadySet) { }
    }

    static class Answer extends HttpURLConnection {
        Answer(URL url) { super(url); }
        private byte[] body() { return web.get(url.toString()); }
        private String tag() { return "\"" + Arrays.hashCode(body()) + "\""; }
        @Override public int getResponseCode() throws IOException {
            if (body() == null) throw new IOException("no internet");
            boolean same = tag().equals(getRequestProperty("If-None-Match"));
            asked.add((same ? "304 " : "200 ") + url);
            return same ? 304 : 200;
        }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(body()); }
        @Override public String getHeaderField(String name) { return name.equals("ETag") ? tag() : null; }
        @Override public void disconnect() { }
        @Override public boolean usingProxy() { return false; }
        @Override public void connect() { }
    }

    ActivityController<LibraryActivity> app;

    @Before public void offline() { web.clear(); asked.clear(); }
    @After public void close() { if (app != null) app.close(); }

    void open() throws Exception {
        app = Robolectric.buildActivity(LibraryActivity.class).setup();
        settle();
    }

    void settle() throws Exception {
        for (int i = 0; i < 40; i++) { Thread.sleep(50); shadowOf(android.os.Looper.getMainLooper()).idle(); }
    }

    List<Tile> tiles() {
        List<Tile> found = new ArrayList<>();
        gather(app.get().findViewById(android.R.id.content), found);
        return found;
    }

    static void gather(View v, List<Tile> found) {
        if (v instanceof Tile) found.add((Tile) v);
        else if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) gather(((ViewGroup) v).getChildAt(i), found);
    }

    List<String> names() {
        List<String> names = new ArrayList<>();
        for (Tile t : tiles()) names.add(t.place.name);
        return names;
    }

    void picture(String name) throws Exception {
        View v = app.get().getWindow().getDecorView();
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        Files.createDirectories(Path.of("/tmp/library-pictures"));
        try (OutputStream out = new FileOutputStream("/tmp/library-pictures/" + name + ".png")) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
    }

    static String page() throws IOException {
        return Files.readString(Path.of("../../../index.html"));
    }

    static void online(String html) throws IOException {
        web.put(LibraryActivity.SITE, html.getBytes(StandardCharsets.UTF_8));
        for (Place p : Place.read(html, LibraryActivity.SITE))
            web.put(p.picture, Files.readAllBytes(Path.of("../../.." + URI.create(p.picture).getPath())));
    }

    @Test public void offlineItHasEveryPlaceOnThePage() throws Exception {
        open();
        int onPage = page().split("class=\"place\"", -1).length - 1;
        assertTrue(onPage > 0);
        assertEquals(onPage, tiles().size());
        tiles().get(1).onHoverEvent(MotionEvent.obtain(0, 0, MotionEvent.ACTION_HOVER_ENTER, 9, 9, 0));
        picture("wide");
    }

    @Test public void eachTileOpensItsPlaceInTheQuestBrowser() throws Exception {
        open();
        for (Tile t : tiles()) {
            t.performClick();
            Intent went = shadowOf(app.get()).getNextStartedActivity();
            assertEquals(Intent.ACTION_VIEW, went.getAction());
            assertEquals("com.oculus.browser", went.getPackage());
            assertEquals(t.place.url, went.getDataString());
            assertTrue(t.place.url.startsWith("https://"));
            System.out.println(t.place.name + " -> " + went.getDataString());
        }
    }

    @Test public void aNewNameAndANewPlaceArriveByThemselves() throws Exception {
        String seventh = "<a class=\"place\" href=\"/seventh/\"><img src=\"/places/hq-third-floor.jpg\" alt=\"\"><div><h2>Salt &amp; Pepper</h2><p>New.</p></div></a>\n</main>";
        online(page().replaceFirst("<h2>[^<]*</h2>", "<h2>Renamed</h2>").replace("</main>", seventh));
        open();
        assertEquals("Renamed", names().get(0));
        assertEquals("Salt & Pepper", names().get(names().size() - 1));
        assertEquals("https://lifeinthemeadow.com/seventh/", tiles().get(names().size() - 1).place.url);
        picture("seven");
        // The next time, without the internet, they are still there; and nothing is fetched twice.
        asked.clear();
        app.pause().resume(); settle();
        assertTrue(asked.toString(), !asked.isEmpty() && asked.stream().allMatch(a -> a.startsWith("304 ")));
        web.clear();
        app.close(); open();
        assertEquals("Renamed", names().get(0));
    }

    @Test public void aNewPictureUnderTheOldNameArrives() throws Exception {
        online(page());
        open();
        String first = tiles().get(0).place.picture;
        byte[] other = Files.readAllBytes(Path.of("../../../places/share-micawbers.jpg"));
        web.put(first, other);
        app.pause().resume(); settle();
        assertArrayEquals(other, new Shelf(new File(app.get().getFilesDir(), "site-1"), app.get().getAssets()).get(first));
    }

    @Test public void aPageWithoutTilesIsNotBelieved() throws Exception {
        web.put(LibraryActivity.SITE, "<html>Sign in to this hotel's wifi</html>".getBytes());
        open();
        assertEquals(Place.read(page(), LibraryActivity.SITE).size(), tiles().size());
    }

    @Test public void onlySafeAddressesAreTiles() {
        String html = "<a class=\"place\" href=\"javascript:x\"><img src=\"/a.jpg\"><h2>No</h2></a>"
                + "<a class=\"place\" href=\"http://x.com/\"><img src=\"/a.jpg\"><h2>No</h2></a>"
                + "<!-- <a class=\"place\" href=\"/y/\"><img src=\"/a.jpg\"><h2>No</h2></a> -->"
                + "<a class=\"place\" href=\"/z/\"><img src=\"/a.jpg\"><h2>Yes</h2></a>";
        List<Place> read = Place.read(html, LibraryActivity.SITE);
        assertEquals(1, read.size());
        assertEquals("Yes", read.get(0).name);
    }

    @Test @Config(qualifiers = "w700dp-h900dp-port-mdpi") public void aNarrowWindowStillWorks() throws Exception {
        open();
        picture("narrow");
    }
}
