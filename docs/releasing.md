# Releasing the Android app

## Once: the signing key

Android accepts an update only if it is signed with the same key as the version already on the phone. **If the key is lost, nobody can update any more**: they would have to uninstall first, which deletes the learner's words.

On the owner's own computer, with the [GitHub CLI](https://cli.github.com) signed in:

```bash
bash scripts/setup-android-signing.sh
```

It makes the key in `~/Documents/PictoConnect-signing/` and gives GitHub a copy as two secrets, `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD`. GitHub can use them but never shows them again, so **GitHub is not a backup**. Copy the whole folder to a second place, such as a USB stick or a password manager. Neither file belongs in this repository, in a chat or in an issue.

The key's public fingerprint (SHA-256) is `abee1091 35911a77 a5844f6b 2eac54e5 77bf31cf 5596f0ab 8afcb2ae f2fe9fa1`. Every release build is checked against it.

Running the script again never replaces the key; it only sends the same one to GitHub.

## Every version

1. In `apps/mobile/app.json`, raise `version` (what people see) and `android.versionCode` (a whole number that must go up every time).
2. Add a section for the version to `CHANGELOG.md`. It becomes the release text.
3. Merge to `main`, then run **Actions → Android app → Run workflow**. This builds with the real key and walks through a lesson on an emulator, without publishing anything.
4. Install the APK from that run on a real phone, on top of the previous version, and check that the words are still there.
5. Push the tag: `git tag v1.0.0 && git push origin v1.0.0`. The same build and test run again, and only if they pass is the release published.

The build stops if the tag and the app version differ, if the changelog has no section for it, or if the signing key is missing or a different one.
