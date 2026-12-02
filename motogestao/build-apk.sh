#!/usr/bin/env bash
# Gera o APK do MotoGestão PRO: monta www/index.html a partir de src/ e compila o app Android.
# Requisitos: Python 3, JDK 17+ e Android SDK (platform 35, build-tools 35) com ANDROID_HOME definido.
set -euo pipefail
cd "$(dirname "$0")"
python3 tools/build_html.py
cd android
: "${ANDROID_HOME:?Defina ANDROID_HOME com o caminho do Android SDK}"
echo "sdk.dir=$ANDROID_HOME" > local.properties
./gradlew assembleRelease --no-daemon
VERSION=$(grep -oP "versionName '\K[^']+" app/build.gradle)
mkdir -p ../dist
cp app/build/outputs/apk/release/app-release.apk "../dist/MotoGestaoPRO-v${VERSION}.apk"
echo "APK gerado: dist/MotoGestaoPRO-v${VERSION}.apk"
[ -f keystore.properties ] || echo "Aviso: sem keystore.properties o APK foi assinado com a chave de DEBUG."
