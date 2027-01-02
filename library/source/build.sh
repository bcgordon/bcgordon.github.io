#!/usr/bin/env bash
# Makes the library's APK. Needs, on Ubuntu: apt install aapt dalvik-exchange zipalign apksigner, and a JDK (17 or 21).
#   KEYSTORE=/path/to/library.keystore KEYSTORE_PASSWORD_FILE=/path/to/password.txt ./build.sh
# The front page and its pictures, as they are in this repository, are packed in as the first copies.
set -euo pipefail
cd "$(dirname "$0")"
site=../..
out=${OUT:-/tmp/library-build}
cache=${CACHE:-$HOME/.cache/library-build}
mkdir -p "$cache"; rm -rf "$out"; mkdir -p "$out"/{classes,assets/site,res}

android=$cache/android-14.jar
if [ ! -s "$android" ]; then
  curl -fsSL --retry 5 --retry-delay 5 -o "$android.part" https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
  echo "94b1490a891e9be559aa35c87cd8a0c163f32d83  $android.part" | sha1sum -c -
  mv "$android.part" "$android"
fi

# Named the way Shelf.plain names them.
cp -r assets/fonts "$out/assets/"
cp "$site/index.html" "$out/assets/site/lifeinthemeadow.com_"
for picture in $(grep -o 'src="/places/[^"]*"' "$site/index.html" | cut -d'"' -f2); do
  cp "$site$picture" "$out/assets/site/lifeinthemeadow.com$(echo "$picture" | sed -E 's/[^A-Za-z0-9.]+/_/g')"
done

aapt2 compile --dir res -o "$out/res.zip"
aapt2 link -I "$android" --manifest AndroidManifest.xml -A "$out/assets" --java "$out/gen" \
  --custom-package com.bcgordon.meadow -o "$out/bare.apk" "$out/res.zip"
javac -nowarn -Xlint:-options --release 8 -cp "$android" -d "$out/classes" \
  $(find java "$out/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=29 --output="$out/classes.dex" "$out/classes"
(cd "$out" && zip -q -j bare.apk classes.dex)
zipalign -f -p 4 "$out/bare.apk" "$out/aligned.apk"
apksigner sign --v1-signing-enabled true --v2-signing-enabled true --ks "$KEYSTORE" --ks-key-alias library --ks-pass "file:$KEYSTORE_PASSWORD_FILE" \
  --out "$out/Life-in-the-Meadow.apk" "$out/aligned.apk"
apksigner verify --verbose --min-sdk-version 29 "$out/Life-in-the-Meadow.apk"
echo "$out/Life-in-the-Meadow.apk"
