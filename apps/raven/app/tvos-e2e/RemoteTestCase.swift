import XCTest

/// What every Apple TV test of raven shares: the installed app by its bundle id, the Siri Remote,
/// links opened as the system opens them, what is on screen and where the focus is.
class RemoteTestCase: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "tv.maester.raven")
  let remote = XCUIRemote.shared

  // MARK: - Links

  func open(_ link: String) {
    guard let url = URL(string: link) else { return XCTFail("\(link) is no link") }
    // The system opens the link as one from outside the app would; the app's own `open` waits on accessibility it never reports.
    XCUIDevice.shared.system.open(url)
    XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30), "raven opens \(link)")
  }

  // MARK: - What is on screen

  func element(matching format: String, _ values: String...) -> XCUIElement {
    app.descendants(matching: .any)
      .matching(NSPredicate(format: format, argumentArray: values)).firstMatch
  }

  /// Whether anything on screen is called exactly `label`, waiting for it to be drawn.
  func shows(_ label: String, timeout: TimeInterval = 30) -> Bool {
    element(matching: "label == %@", label).waitForExistence(timeout: timeout)
  }

  /// Whether anything on screen is called by a name starting with `prefix`.
  func shows(startingWith prefix: String, timeout: TimeInterval = 30) -> Bool {
    element(matching: "label BEGINSWITH %@", prefix).waitForExistence(timeout: timeout)
  }

  func attachScreenshot(named name: String) {
    let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    attachment.name = name
    attachment.lifetime = .keepAlways
    add(attachment)
  }

  // MARK: - The remote and the focus

  func press(_ button: XCUIRemote.Button) {
    remote.press(button)
    usleep(800_000)
  }

  func focusedElement() -> XCUIElement {
    app.descendants(matching: .any).element(matching: NSPredicate(format: "hasFocus == true"))
  }

  /// The focused element's label, or nothing while nothing in the app has the focus.
  func focusedLabel() -> String? {
    let element = focusedElement()
    return element.exists ? element.label : nil
  }

  /// Waits until the focused element's label passes `check`.
  func waitForFocus(timeout: TimeInterval, _ check: @escaping (String) -> Bool) -> Bool {
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
      if let label = focusedLabel(), check(label) { return true }
      usleep(500_000)
    }
    print("Focus was on \(focusedLabel() ?? "nothing")")
    return false
  }

  /// Presses `button` until the focused element's label passes `check`, at most `tries` times.
  func waitForFocus(
    pressing button: XCUIRemote.Button,
    tries: Int,
    _ check: @escaping (String) -> Bool
  ) -> Bool {
    (0...tries).contains { attempt in
      if let label = focusedLabel(), check(label) { return true }
      if attempt < tries { press(button) }
      return false
    }
  }
}
