# lifeinthemeadow.com

- `index.html`: the landing page, with a picture and a link for each VR place. Its pictures are in `places/`.
- `toolkit/`: the self-care apps page that used to be the front page, passphrase and all.
- `brewhouse/`: Own Your Media HQ.
- The other places are their own repositories: `runaway-anchor-vr`, `runaway-anchor-bookstore` (The Meadows) and `osso` (Santorini Campus on the page). The Magic House is `dream.html` in `runaway-anchor-vr`. The Village is at stillwater.place/village, from the `stillwater` repository.
- `library/`: the front page as an app for the Quest. `index.html` is the page to send to friends, with the APK and how to install it; `source/` is the app's code, which is not published. **The app reads its tiles from the front page**, so a new name, picture or place there reaches everyone who has the app, with no new APK. For that, keep each tile as it is now: `<a class="place" href="…"><img src="…" style="object-position:…"><div><h2>name</h2><p>words</p></div></a>`. See `library/source/README.md`.
