# Platform runbook

## Linux and Windows

Run npm run package -w desktop -- --linux on Linux. The package script disables publishing. Outputs in apps/desktop/release include x86_64 AppImage and amd64 deb. Start the separate backend with make pack first. The unsigned artifacts use the default Electron icon. The Debian package requires review before installation, particularly the generic package name desktop. No system install was performed.

The development Electron runtime requires a functional Chromium sandbox. This Ubuntu host blocked unprivileged namespaces. The local node_modules sandbox helper was linked to an existing root-owned, byte-identical helper after comparison. The symlink is outside Git and outside the packaged artifacts. A clean npm install can replace it. Use the distribution-supported sandbox or a properly installed package. Never disable the sandbox. If npm skipped downloading the development binary, run node node_modules/electron/install.js.

The manual package workflow targets Linux and Windows NSIS. Windows and macOS builds were not run. No signing identities were configured. Review, sign and test on target hardware before distribution.

## Expo development and preview

Use a native development build with SQLCipher, SecureStore and the audio, location and image picker plugins. SDK 55 exports a JS bundle independently of native compilation. Set EXPO_PUBLIC_API_URL to an HTTPS endpoint that securely forwards to the same test API. Development defaults to the Android emulator host alias on port 8741. The Compose listener stays on loopback. Do not expose it over public plaintext HTTP.

```sh
cd apps/mobile
npx expo export --platform android --platform ios --max-workers 2
npx expo prebuild --platform android --no-install
npx expo run:android
```

The manual Android workflow needs the EXPO_PUBLIC_API_URL repository variable. It uses a Java 17 runner, prebuild and Gradle assembleRelease for an internal preview APK. No workflow was dispatched. The generated native project is ignored. Local Android compilation needs an installed Android SDK. iOS requires Xcode on macOS, Apple signing and a suitable device or simulator. Native speech, camera denial paths, encrypted persistence, haptics and accessibility should be checked on devices. Recording cancellation deletes the temporary file on normal completion. An abrupt device crash or OS-managed picker cache can leave temporary data. Use only synthetic samples.
