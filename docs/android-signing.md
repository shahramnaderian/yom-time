# Stable Android APK signing

Android only accepts an APK update when the package name and signing certificate match the installed app. The CI workflow therefore supports a persistent upload keystore and uses it to sign every debug APK published for sideloading.

## Create the upload keystore once

On a trusted computer with Java's `keytool` installed, run:

```sh
keytool -genkeypair -v -keystore yom-time-upload.jks -alias yom-time -keyalg RSA -keysize 2048 -validity 10000
```

Choose strong passwords and keep the keystore and passwords in a secure backup. **Never commit the keystore or share it in chat.** Losing it means future APKs cannot update installations signed with it.

Encode the keystore as one line:

- Linux: `base64 -w 0 yom-time-upload.jks`
- macOS: `base64 yom-time-upload.jks | tr -d '\\n'`

## Add GitHub Actions repository secrets

In the repository, open **Settings → Secrets and variables → Actions → New repository secret** and add:

| Secret name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | The one-line Base64 output above |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | `yom-time` |
| `ANDROID_KEY_PASSWORD` | Password for the `yom-time` key |

After these secrets exist, builds from `main` use the same certificate for each APK. The workflow also assigns an increasing Android `versionCode` to each build.

If these secrets are absent, CI deliberately falls back to Android's temporary debug key so test builds can still run; those fallback APKs are **not suitable for seamless updates**.

## One-time transition

APKs previously signed with ephemeral CI debug keys may have a different certificate from the new persistent key. Android cannot change an installed app's signing identity in place, so an installation signed with a different key may need to be uninstalled once before installing the first APK signed with this persistent keystore. After that transition, later APKs signed with this same keystore can be installed as updates while retaining app data.
