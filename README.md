# lifeinthemeadow.com

- `index.html`: the landing page, with a picture and a link for each VR place. Its pictures are in `places/`.
- `toolkit/`: the self-care apps page that used to be the front page, passphrase and all.
- `brewhouse/`: Own Your Media HQ.
- The other places are their own repositories: `runaway-anchor-vr`, `runaway-anchor-bookstore` (Micawber’s) and `osso` (Santorini Campus on the page). The Magic House is `dream.html` in `runaway-anchor-vr`. 
- `village/`: The Village. Only a small page, which fetches the real one from stillwater.place/village (the `stillwater` repository, where it is changed) and shows it at this address. A browser keeps friends, names and looks for one address only, so a place has to open at lifeinthemeadow.com to share them with the others.
- **Friends** are one list for all six places: `runaway-anchor-friends` in the browser's storage. The Runaway Anchor, The Magic House and Micawber’s keep it with `src/mates.js`; Own Your Media HQ, Santorini Campus and The Village with `friends/friends.js` and `friends/board.js`. Those two files are the same in all three: change them in `brewhouse/friends/`, and copy them to `osso/site/friends/` and `stillwater/village/friends/`.
- `tests/`: `node tests/friends.js` has two people make friends in one place and find each other in the others. How to run it is at the top of the file.
- `library/`: the front page as an app for the Quest. `index.html` is the page to send to friends, with the APK and how to install it; `source/` is the app's code, which is not published. **The app reads its tiles from the front page**, so a new name, picture or place there reaches everyone who has the app, with no new APK. For that, keep each tile as it is now: `<a class="place" href="…"><img src="…" style="object-position:…"><div><h2>name</h2><p>words</p></div></a>`. See `library/source/README.md`.
