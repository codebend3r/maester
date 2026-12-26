import XCTest

/// Signing in on the Apple TV by the code its sign-in screen shows, against `@raven/server`'s
/// `serve:fixture` on the loopback. The fixture and the build are accountless until the fixture's
/// stand-in Supabase project is asked to offer its account (`e2e/fixtureAccounts.ts`): the build
/// then still opens on Home, so sign-in is opened by its link, and the test approves the code
/// the screen shows as a signed-in phone would, through the stand-in's own route.
final class SignInByCodeTests: AccountTestCase {
  private enum Links {
    static let signIn = "raven://sign-in"
  }

  private enum Copy {
    /// The hero's Play says the title it plays: "Play Kestrel Point".
    static let heroPlay = "Play "
    static let signInTitle = "Sign in to continue"
    static let scanTitle = "Scan to sign in"
    static let qrCode = "QR code that opens the approve page on your phone"
    /// The address to type instead: "Or open 127.0.0.1:8490/link and enter".
    static let orOpen = "Or open "
    static let andEnter = "/link and enter"
  }

  /// The letters a code is made of, and how many: eight consonants.
  private enum Code {
    static let letters = Set("BCDFGHJKLMNPQRSTVWXZ")
    static let length = 8
  }

  override func setUp() {
    continueAfterFailure = false
    post(AccountFixture.offer)
  }

  /// The sign-in screen shows a code as a QR code and in letters, waits while nobody approves
  /// it, and once a phone does, lands on Home signed in as that phone's account.
  func testACodeApprovedOnAPhoneSignsTheTVIn() throws {
    app.terminate()
    app.launch()
    XCTAssertTrue(
      waitForFocus(timeout: 60) { $0.hasPrefix(Copy.heroPlay) },
      "The accountless build opens on Home"
    )

    open(Links.signIn)
    XCTAssertTrue(shows(Copy.scanTitle), "Sign-in offers a code to scan")
    XCTAssertTrue(shows(Copy.signInTitle), "The form stands beside the code")
    XCTAssertTrue(shows(Copy.qrCode), "The code is drawn as a QR code")
    let address = element(
      matching: "label BEGINSWITH %@ AND label ENDSWITH %@", Copy.orOpen, Copy.andEnter)
    XCTAssertTrue(address.exists, "The approve page's address is written out")

    let code = shownCode()
    XCTAssertEqual(code.count, Code.length, "The code has eight letters; the screen said \(code)")
    XCTAssertTrue(code.allSatisfy(Code.letters.contains), "The code is all consonants: \(code)")
    attachScreenshot(named: "code")

    // Nobody has approved the code, so the TV stays on its sign-in screen past an ask or two.
    sleep(5)
    XCTAssertTrue(shows(Copy.scanTitle, timeout: 1), "An unapproved code signs nobody in")

    // A phone approves the very code the screen shows, as the fixture's account.
    approve(code)

    // The TV's next ask is handed the account's session, and it lands on Home with nothing typed.
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Copy.heroPlay) },
      "The approved TV lands on Home"
    )
    XCTAssertFalse(app.staticTexts[Copy.scanTitle].exists, "Sign-in has gone")

    // Settings' Account names who the TV signed in as, and Sign out leaves it as it was found.
    XCTAssertTrue(openAccountSettings(), "Settings opens on Account")
    XCTAssertTrue(shows(AccountFixture.email), "The TV is signed in as the account that approved it")
    attachScreenshot(named: "signed-in")
    XCTAssertTrue(signOut(), "Sign out takes the account off the TV")
  }
}
