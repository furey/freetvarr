import SwiftUI

@MainActor
struct SetupView: View {
  enum Mode {
    case firstRun, settings
  }

  let mode: Mode

  @Environment(ServerConnection.self) private var connection
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var address = ""
  @State private var apiKey = ""
  @State private var check: ConnectionCheck?
  @State private var isChecking = false
  @State private var isConfirmingForget = false
  @FocusState private var focusedField: Field?

  private enum Field {
    case address, apiKey
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Spacing.large) {
      heading
      fields
      actions
      checkResult
      Spacer(minLength: 0)
      if mode == .settings { about }
    }
    .frame(maxWidth: 1100, alignment: .leading)
    .padding(.top, mode == .firstRun ? Spacing.section : Spacing.medium)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .screenBackground()
    .animation(reduceMotion ? nil : Motion.contentFade, value: check)
    .defaultFocus($focusedField, mode == .firstRun ? .address : nil)
    .onAppear {
      address = connection.address
      apiKey = connection.apiKey
    }
  }

  private var heading: some View {
    VStack(alignment: .leading, spacing: Spacing.small) {
      if mode == .firstRun {
        BrandChips().padding(.bottom, Spacing.large)
      }
      Text(mode == .firstRun ? "Connect to your server" : "Server")
        .font(mode == .firstRun ? .title2 : .title3)
        .accessibilityAddTraits(.isHeader)
      Text("Make the API key in Freetvarr under Settings → SYSTEM → Sign-in → API KEY. Freetvarr shows it once. Leave the API key empty if sign-in is off.")
        .font(.body)
        .foregroundStyle(.secondary)
    }
  }

  private var fields: some View {
    VStack(alignment: .leading, spacing: Spacing.small) {
      Text(verbatim: "Server address, for example https://tv.example.com")
        .font(.caption)
        .foregroundStyle(.secondary)
      TextField("Server address", text: $address, prompt: Text(verbatim: ""))
        .keyboardType(.URL)
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .focused($focusedField, equals: .address)
      Text("API key, empty if sign-in is off")
        .font(.caption)
        .foregroundStyle(.secondary)
        .padding(.top, Spacing.medium)
      TextField("API key", text: $apiKey, prompt: Text(verbatim: ""))
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .focused($focusedField, equals: .apiKey)
    }
  }

  private var actions: some View {
    HStack(spacing: Spacing.large) {
      Button { Task { await test() } } label: {
        HStack(spacing: Spacing.small) {
          if isChecking { ProgressView() }
          Text(isChecking ? "Testing" : "Test")
        }
      }
      .disabled(isChecking || address.isEmpty)
      Button("Save") { connection.save(address: address, apiKey: apiKey) }
        .disabled(address.isEmpty || !hasChanges)
      if mode == .settings {
        Button("Forget this server", role: .destructive) { isConfirmingForget = true }
          .confirmationDialog("Forget this server?", isPresented: $isConfirmingForget, titleVisibility: .visible) {
            Button("Forget this server", role: .destructive) { connection.forget() }
            Button("Cancel", role: .cancel) {}
          } message: {
            Text("The app removes the server address and the API key from this Apple TV.")
          }
      }
    }
    .focusSection()
  }

  @ViewBuilder
  private var checkResult: some View {
    switch check {
    case .connected(let message):
      Label(message, systemImage: "checkmark.circle.fill")
        .font(.body)
        .foregroundStyle(Palette.success)
        .transition(.opacity)
    case .failed(let message):
      Label(message, systemImage: "exclamationmark.triangle.fill")
        .font(.body)
        .foregroundStyle(Palette.warning)
        .transition(.opacity)
    case nil:
      EmptyView()
    }
  }

  private var about: some View {
    Text("Freetvarr for Apple TV \(appVersion)")
      .font(.caption2)
      .foregroundStyle(.tertiary)
  }

  private var appVersion: String {
    Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
  }

  private var hasChanges: Bool { address != connection.address || apiKey != connection.apiKey }

  private func test() async {
    isChecking = true
    check = nil
    async let minimumBusy: Void? = try? Task.sleep(for: Motion.minimumBusy)
    let result = await ServerConnection.check(address: address, apiKey: apiKey)
    _ = await minimumBusy
    check = result
    isChecking = false
  }
}
