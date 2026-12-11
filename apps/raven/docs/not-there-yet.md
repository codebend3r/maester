# Not there yet

Part of [Raven's README](../README.md).

- Library view settings (sort, view, grouping, Home pin) are one set for everyone; per-account library preferences are a later change.
- Picture subtitles (PGS, VobSub) would need burning in or OCR.
- On VAAPI, HDR is converted to BT.709 on the GPU rather than tone mapped. That suits HLG; HDR10 (PQ) comes out flat.
- No QSV; Intel GPUs go through VAAPI.
- Raven plays from one server, the one it was built for: there is no way to add another, and no embedded server or local library.
- Raven keeps its downloads in its own data folder, with no way to pick another.
- Raven runs only on Apple Silicon Macs and 64-bit Windows: no Intel Macs or Linux yet.
- Raven cannot update itself: each release is downloaded and installed over the old one.
- Raven app has no App Store build: Apple devices install it through TestFlight, or from Xcode and reinstall it weekly; its Google Play App Bundles are uploaded by hand in Play Console, and an Android TV can sideload the APK.
- Raven app's other known gaps are in its [device notes](../app/docs/device-checklist.md#known-gaps).
