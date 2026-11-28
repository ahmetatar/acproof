# Stack contract: iOS app

Applies when the app runs on iOS only. Everything here is settled; do not ask about it.

## Ask

App name, bundle id prefix, minimum iOS version, data store (SwiftData or none).

## Tools

Only what ships with Xcode, plus one MCP server for the evaluator.

| Job | Tool |
|---|---|
| Language, UI | Swift 6, SwiftUI |
| Project | a plain `.xcodeproj` as Xcode's iOS App template makes it: file-system synchronized folders, one shared scheme |
| Build, test | `xcodebuild`, default DerivedData |
| Simulator | `xcrun simctl` |
| Lint | `xcrun swift-format lint --strict` |
| Unit tests | Swift Testing (`import Testing`) |
| UI tests | XCUITest |
| Data | SwiftData, if chosen |
| Evaluator drives the app | XcodeBuildMCP (`.mcp.json`: `{"mcpServers": {"XcodeBuildMCP": {"command": "npx", "args": ["-y", "xcodebuildmcp@latest"]}}}`) |

Never add: wrapper scripts or a `scripts/` folder, a custom DerivedData path, SwiftLint, XcodeGen, Tuist, CocoaPods, Fastlane, or app code that only serves tooling (launch-argument switches, "ready" log lines). Add a Swift package only when a feature needs it.

## Layout

```
<App>.xcodeproj/
<App>/
  <App>App.swift          @main, builds the ModelContainer
  Features/<Feature>/     the feature's views and view models
  Models/                 SwiftData @Model types
  Shared/                 views and helpers used by more than one feature
  Assets.xcassets
<App>Tests/               Swift Testing, mirrors <App>/
<App>UITests/             XCUITest, one file per feature
.swift-format             swift-format configuration
.gitignore                xcuserdata/, *.xcuserstate, .DS_Store
```

Synchronized folders pick up new files, so adding a file needs no project edit. Every element an AC checks gets an `accessibilityIdentifier`.

## Gates

`<sim>` is an installed iPhone simulator (`xcrun simctl list devices available`); write its name into the commands.

```
xcrun swift-format lint --strict --recursive <App> <App>Tests <App>UITests
xcodebuild test -project <App>.xcodeproj -scheme <App> -destination 'platform=iOS Simulator,name=<sim>' -only-testing:<App>Tests -quiet
```

## REFERENCES.md

- Build: `xcodebuild build -project <App>.xcodeproj -scheme <App> -destination 'platform=iOS Simulator,name=<sim>' -quiet`
- Start: XcodeBuildMCP builds, installs and launches the app on `<sim>`; it is ready when the UI hierarchy shows the root screen's identifier.
- Drive: XcodeBuildMCP: read the UI hierarchy, tap and type by accessibility identifier. UI tests: `xcodebuild test ... -only-testing:<App>UITests`.
- Stop: XcodeBuildMCP stops the app, or `xcrun simctl terminate booted <bundle id>`.
- Limits: real-device hardware (camera, push, biometrics, in-app purchase) cannot be checked on the simulator; ACs that need it are Type: manual.
