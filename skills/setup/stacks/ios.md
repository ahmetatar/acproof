# Stack contract: iOS app

Applies when the app runs on iOS only. Everything here is settled; ask only the Ask list.

## Ask

App name, bundle id prefix, minimum iOS version, data store (SwiftData or none), and how the evaluator drives the UI:
- Native only (recommended): every e2e AC is an XCUITest; the evaluator runs it and looks at screenshots.
- Native plus XcodeBuildMCP: the evaluator can also read the screen and tap and type through the app without a test. A third-party npm package, simulator only.

## Tools

Only what ships with Xcode; the evaluator uses the same tools, plus XcodeBuildMCP if the human chose it.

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
| Evaluator drives the app | `xcodebuild test` runs the XCUITest of an AC; `xcrun simctl` launches, screenshots, opens deep links, reads logs |
| UI exploration, if chosen | XcodeBuildMCP, for the evaluator only (`.mcp.json`: `{"mcpServers": {"XcodeBuildMCP": {"command": "npx", "args": ["-y", "xcodebuildmcp@latest"]}}}`). Gates, build and tests stay on `xcodebuild` |

Never add: other MCP servers or drivers (Maestro, Appium), wrapper scripts or a `scripts/` folder, a custom DerivedData path, SwiftLint, XcodeGen, Tuist, CocoaPods, Fastlane, or app code that only serves tooling (launch-argument switches, "ready" log lines). Add a Swift package only when a feature needs it.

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

```
# Build
xcodebuild build -project <App>.xcodeproj -scheme <App> -destination 'platform=iOS Simulator,name=<sim>' -quiet

# Start: ready when launch prints "<bundle id>: <pid>"
xcrun simctl boot '<sim>' 2>/dev/null; xcrun simctl bootstatus '<sim>' -b
APP="$(xcodebuild -project <App>.xcodeproj -scheme <App> -destination 'platform=iOS Simulator,name=<sim>' -showBuildSettings \
  | awk -F' = ' '/ BUILT_PRODUCTS_DIR /{d=$2} / FULL_PRODUCT_NAME /{n=$2} END{print d"/"n}')"
xcrun simctl install '<sim>' "$APP" && xcrun simctl launch --terminate-running-process '<sim>' <bundle id>

# Drive
xcodebuild test -project <App>.xcodeproj -scheme <App> -destination 'platform=iOS Simulator,name=<sim>' -only-testing:<App>UITests/<TestClass>/<testMethod>
xcrun simctl io '<sim>' screenshot <file>.png
xcrun simctl openurl '<sim>' '<scheme>://<path>'
xcrun simctl spawn '<sim>' log show --last 5m --predicate 'subsystem == "<bundle id>"'

# Stop
xcrun simctl terminate '<sim>' <bundle id>
```

With XcodeBuildMCP, add to Drive: read the UI hierarchy, tap and type by accessibility identifier, on `<sim>`.

Limits: every e2e AC is an XCUITest (its Test line names it), with or without XcodeBuildMCP: the locked test is the repeatable proof, XcodeBuildMCP only lets the evaluator look further. Without it the evaluator cannot tap or read the screen outside a test. Real-device hardware (camera, push, biometrics, in-app purchase) cannot be checked on the simulator; ACs that need it are Type: manual.
