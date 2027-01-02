package com.bcgordon.meadow;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** One tile. The tiles are read from the front page itself, so there is only one list of places. */
final class Place {
    final String name, blurb, url, picture;
    /** Which part of the picture to keep when it is cropped, 0 to 1, as the page's object-position. */
    final float x, y;

    Place(String name, String blurb, String url, String picture, float x, float y) {
        this.name = name; this.blurb = blurb; this.url = url; this.picture = picture; this.x = x; this.y = y;
    }

    private static final int FLAGS = Pattern.DOTALL | Pattern.CASE_INSENSITIVE;
    private static final Pattern TILE = Pattern.compile("<a\\b([^>]*\\bclass=\"place\"[^>]*)>(.*?)</a>", FLAGS);
    private static final Pattern IMG = Pattern.compile("<img\\b([^>]*)>", FLAGS);
    private static final Pattern NAME = Pattern.compile("<h2[^>]*>(.*?)</h2>", FLAGS);
    private static final Pattern BLURB = Pattern.compile("<p[^>]*>(.*?)</p>", FLAGS);
    private static final Pattern KEEP = Pattern.compile("object-position:\\s*([\\d.]+)%\\s+([\\d.]+)%", FLAGS);

    /** Every tile on the page that is whole. An empty list means this is not the front page. */
    static List<Place> read(String html, String base) {
        List<Place> places = new ArrayList<Place>();
        Matcher tile = TILE.matcher(html.replaceAll("(?s)<!--.*?-->", ""));
        while (tile.find()) {
            String inside = tile.group(2);
            String img = first(IMG, inside);
            String name = text(first(NAME, inside));
            String url = address(base, attribute(tile.group(1), "href"));
            String picture = address(base, attribute(img, "src"));
            if (name.isEmpty() || url == null || picture == null) continue;
            float x = .5f, y = .5f;
            Matcher keep = KEEP.matcher(img);
            if (keep.find()) {
                x = part(keep.group(1));
                y = part(keep.group(2));
            }
            places.add(new Place(name, text(first(BLURB, inside)), url, picture, x, y));
        }
        return places;
    }

    private static String first(Pattern pattern, String in) {
        Matcher m = pattern.matcher(in);
        return m.find() ? m.group(1) : "";
    }

    private static String attribute(String tag, String name) {
        return first(Pattern.compile("\\b" + name + "=\"([^\"]*)\"", FLAGS), tag);
    }

    private static String text(String html) {
        return android.text.Html.fromHtml(html, android.text.Html.FROM_HTML_MODE_LEGACY).toString().trim();
    }

    private static float part(String percent) {
        try {
            return Math.max(0, Math.min(1, Float.parseFloat(percent) / 100));
        } catch (NumberFormatException e) {
            return .5f;
        }
    }

    /** The whole address, or null unless it is an https one. */
    private static String address(String base, String link) {
        if (link.isEmpty()) return null;
        try {
            URI uri = URI.create(base).resolve(link.replace("&amp;", "&"));
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null ? uri.toString() : null;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
