#!/bin/sh
# Builds dist/IlhaLivre.apk without Android Studio. On Ubuntu / Debian:
#   apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java
set -e
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
sh vendor.sh
rm -rf dist/tmp && mkdir -p dist/tmp/classes dist/tmp/assets
cp -r web dist/tmp/assets/web
javac -nowarn -source 8 -target 8 -bootclasspath $SDK -d dist/tmp/classes android/src/br/ilhalivre/*.java
dalvik-exchange --dex --min-sdk-version=26 --output=dist/tmp/classes.dex dist/tmp/classes
aapt package -f -M android/AndroidManifest.xml -S android/res -A dist/tmp/assets -I $SDK -0 arsc -F dist/tmp/game.apk
(cd dist/tmp && aapt add game.apk classes.dex > /dev/null)
zipalign -f 4 dist/tmp/game.apk dist/tmp/aligned.apk
# Keep this key: Android only installs an update that is signed with the same one
[ -f android/ilha.keystore ] || keytool -genkeypair -keystore android/ilha.keystore -storepass ilhalivre -alias ilha -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Ilha Livre"
apksigner sign --ks android/ilha.keystore --ks-pass pass:ilhalivre --out dist/IlhaLivre.apk dist/tmp/aligned.apk
rm -rf dist/tmp dist/*.idsig
ls -l dist/IlhaLivre.apk
