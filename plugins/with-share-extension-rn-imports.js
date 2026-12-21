const { withMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const addRootView = "      view.addSubview(reactNativeRootView)";
const configureRootView =
  "      configureRootView(reactNativeRootView, withBackgroundColorDict: backgroundFromInfoPlist, withHeight: heightFromInfoPlist)";
const rootViewSetup = `${configureRootView}\n${addRootView}`;

const rootViewLayout =
  /    \/\/ Get the screen bounds\n    let screenBounds = UIScreen\.main\.bounds[\s\S]*?\n    rootView\.frame = frame/;

const hostLayout = `    rootView.translatesAutoresizingMaskIntoConstraints = false
    let bottom = rootView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
    let top = rootView.topAnchor.constraint(greaterThanOrEqualTo: view.topAnchor)
    shareRootBottom = bottom
    shareRootTop = top
    NSLayoutConstraint.activate([
      rootView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      rootView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      bottom,
      top
    ])

    if let withHeight = withHeight {
      let height = rootView.heightAnchor.constraint(equalToConstant: withHeight)
      height.priority = UILayoutPriority(999)
      height.isActive = true
      NotificationCenter.default.addObserver(
        self, selector: #selector(updateShareRootForKeyboard(_:)),
        name: UIResponder.keyboardWillChangeFrameNotification, object: nil
      )
      NotificationCenter.default.addObserver(
        self, selector: #selector(updateShareRootForKeyboard(_:)),
        name: UIResponder.keyboardWillHideNotification, object: nil
      )
    } else {
      rootView.topAnchor.constraint(equalTo: view.topAnchor).isActive = true
    }`;

const configureRootMethod = "  private func configureRootView(";
const keyboardLayout = `  private var shareRootBottom: NSLayoutConstraint?
  private var shareRootTop: NSLayoutConstraint?

  @objc private func updateShareRootForKeyboard(_ notification: Notification) {
    guard let bottom = shareRootBottom, let top = shareRootTop,
          let window = view.window, let info = notification.userInfo else { return }
    let screenFrame = (info[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
    let keyboard = screenFrame.map { view.convert($0, from: window.screen.coordinateSpace) } ?? .null
    let visible = notification.name != UIResponder.keyboardWillHideNotification
      && view.bounds.intersects(keyboard)
    let topInset = visible ? view.safeAreaInsets.top : 0
    let overlap = visible ? min(view.bounds.maxY - keyboard.minY, view.bounds.height - topInset) : 0
    guard bottom.constant != -overlap || top.constant != topInset else { return }

    bottom.constant = -overlap
    top.constant = topInset
    let duration = (info[UIResponder.keyboardAnimationDurationUserInfoKey] as? NSNumber)?.doubleValue ?? 0
    let curve = (info[UIResponder.keyboardAnimationCurveUserInfoKey] as? NSNumber)?.uintValue ?? 0
    UIView.animate(withDuration: duration, delay: 0, options: [
      UIView.AnimationOptions(rawValue: curve << 16), .beginFromCurrentState
    ]) {
      self.view.layoutIfNeeded()
    }
  }

`;

module.exports = function withShareExtensionRnImports(config) {
  return withMod(config, {
    platform: "ios",
    mod: "finalized",
    action: (config) => {
      const iosDir = config.modRequest.platformProjectRoot;
      for (const entry of fs.readdirSync(iosDir)) {
        if (!entry.endsWith("ShareExtension")) continue;
        const swiftPath = path.join(iosDir, entry, "ShareExtensionViewController.swift");
        if (!fs.existsSync(swiftPath)) continue;
        let contents = fs.readFileSync(swiftPath, "utf8");
        if (!contents.includes("#if canImport(React_RCTAppDelegate)")) {
          contents = contents.replace(
            /^import React_RCTAppDelegate$/m,
            "#if canImport(React_RCTAppDelegate)\nimport React_RCTAppDelegate\n#endif",
          );
        }
        if (!contents.includes(hostLayout)) {
          if (
            !contents.includes(rootViewSetup) ||
            !rootViewLayout.test(contents) ||
            !contents.includes(configureRootMethod)
          ) {
            throw new Error(
              `Could not locate the share extension root view layout in ${swiftPath}`,
            );
          }
          contents = contents
            .replace(rootViewSetup, `${addRootView}\n${configureRootView}`)
            .replace(rootViewLayout, hostLayout)
            .replace(configureRootMethod, `${keyboardLayout}${configureRootMethod}`);
        }
        fs.writeFileSync(swiftPath, contents);
      }
      return config;
    },
  });
};
