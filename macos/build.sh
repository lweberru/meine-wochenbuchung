#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
BUILD="${WEEKBOOK_BUILD_DIR:-$PWD/build}"
APP="$BUILD/Meine Wochenbuchung.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$BUILD/ModuleCache"
python3 generate.py "$APP/Contents/Resources"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Meine Wochenbuchung</string>
<key>CFBundleDisplayName</key><string>Meine Wochenbuchung</string>
<key>CFBundleIdentifier</key><string>de.lweberru.meine-wochenbuchung</string>
<key>CFBundleVersion</key><string>200</string>
<key>CFBundleShortVersionString</key><string>0.2.0</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundleExecutable</key><string>Wochenbuchung</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppleEventsUsageDescription</key><string>Die App steuert Google Chrome, um deine Wochenzeiten im bereits angemeldeten Zeitportal zu prüfen und auf deinen Auftrag zu buchen.</string>
</dict></plist>
PLIST
ARCHS="${WEEKBOOK_ARCHS:-$(uname -m)}"
BINARIES=()
for ARCH in $ARCHS; do
  xcrun swiftc App.swift -O -target "$ARCH-apple-macosx12.0" -framework AppKit -framework WebKit -module-cache-path "$BUILD/ModuleCache" -o "$BUILD/Wochenbuchung-$ARCH"
  BINARIES+=("$BUILD/Wochenbuchung-$ARCH")
done
if [ "${#BINARIES[@]}" -gt 1 ]; then
  lipo -create "${BINARIES[@]}" -output "$APP/Contents/MacOS/Wochenbuchung"
else
  cp "${BINARIES[0]}" "$APP/Contents/MacOS/Wochenbuchung"
fi
xcrun swiftc Icon.swift -framework AppKit -module-cache-path "$BUILD/ModuleCache" -o "$BUILD/MakeIcon"
"$BUILD/MakeIcon" "$BUILD/AppIcon.iconset"
python3 package_icon.py "$BUILD/AppIcon.iconset" "$APP/Contents/Resources/AppIcon.icns"
codesign --force --sign - "$APP"
"$APP/Contents/MacOS/Wochenbuchung" --self-test
/usr/bin/ditto -c -k --sequesterRsrc --keepParent "$APP" "$BUILD/Meine-Wochenbuchung-macOS-0.2.0.zip"
printf 'Fertig: %s\n' "$APP"
