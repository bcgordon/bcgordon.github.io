# Life in the Meadow, the app

A window in the Quest with the front page's tiles. Each one opens its place in the headset's own browser, where Enter VR is. It holds no rooms.

- **The tiles are the front page's.** Every time the window is opened or come back to, it reads https://lifeinthemeadow.com/ and its pictures, and keeps them for when there is no internet. Before the first time, it shows the copies `build.sh` packed in. A page with no tiles on it is not believed, and the last good one stays.
- So the APK only has to be made again when the app itself changes: raise `versionCode` and `versionName` in `AndroidManifest.xml` first.
- **The key** is not in this repository, and must never be. Every later version has to be signed with the same one, or a headset won't install it over the old one.

`build.sh` makes the APK; what it needs is written at the top. Then copy it to `../Life-in-the-Meadow.apk`.

`test/` runs the real code on a simulated Android, and draws what it looks like in `/tmp/library-pictures`: build first, then `cd test && mvn -q test`.

The icon is Queen Anne's lace, BC's pick: `icon.svg`, drawn at 512 by 512 into `res/`. The fonts are Cormorant Garamond and Inter, under the Open Font License in `assets/fonts`.
