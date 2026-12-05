#include "flutter_window.h"

#include <flutter/encodable_value.h>
#include <flutter/method_channel.h>
#include <flutter/standard_method_codec.h>

#include <optional>

#include "flutter/generated_plugin_registrant.h"

namespace {

constexpr int kCompactWidthDip = 420;
constexpr int kCompactHeightDip = 700;

bool g_saved_frame = false;
RECT g_saved_frame_rect{};

int ScaleDip(HWND hwnd, int dip) {
  using GetDpiForWindowFn = UINT __stdcall(HWND);
  const auto get_dpi = reinterpret_cast<GetDpiForWindowFn*>(
      ::GetProcAddress(::GetModuleHandleW(L"user32.dll"), "GetDpiForWindow"));
  const UINT dpi = get_dpi == nullptr ? 96 : get_dpi(hwnd);
  const int effective = dpi == 0 ? 96 : static_cast<int>(dpi);
  return ::MulDiv(dip, effective, 96);
}

bool ActiveFromArgs(const flutter::EncodableValue* arguments) {
  const auto* map = std::get_if<flutter::EncodableMap>(arguments);
  if (map == nullptr) {
    return false;
  }
  const auto found = map->find(flutter::EncodableValue("active"));
  if (found == map->end()) {
    return false;
  }
  const auto* active = std::get_if<bool>(&found->second);
  return active != nullptr && *active;
}

void EnterCallWindow(HWND hwnd) {
  if (!g_saved_frame) {
    ::GetWindowRect(hwnd, &g_saved_frame_rect);
    g_saved_frame = true;
  }
  RECT current{};
  ::GetWindowRect(hwnd, &current);
  const int width = ScaleDip(hwnd, kCompactWidthDip);
  const int height = ScaleDip(hwnd, kCompactHeightDip);
  ::SetWindowPos(hwnd, HWND_TOPMOST, current.left, current.top, width, height,
                 SWP_NOACTIVATE | SWP_SHOWWINDOW);
}

void LeaveCallWindow(HWND hwnd) {
  if (g_saved_frame) {
    const int width = g_saved_frame_rect.right - g_saved_frame_rect.left;
    const int height = g_saved_frame_rect.bottom - g_saved_frame_rect.top;
    ::SetWindowPos(hwnd, HWND_NOTOPMOST, g_saved_frame_rect.left,
                   g_saved_frame_rect.top, width, height, SWP_NOACTIVATE);
    g_saved_frame = false;
    return;
  }
  ::SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0,
                 SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

std::unique_ptr<flutter::MethodChannel<flutter::EncodableValue>> g_session_channel;

}  // namespace

FlutterWindow::FlutterWindow(const flutter::DartProject& project)
    : project_(project) {}

FlutterWindow::~FlutterWindow() {}

bool FlutterWindow::OnCreate() {
  if (!Win32Window::OnCreate()) {
    return false;
  }

  RECT frame = GetClientArea();

  // The size here must match the window dimensions to avoid unnecessary surface
  // creation / destruction in the startup path.
  flutter_controller_ = std::make_unique<flutter::FlutterViewController>(
      frame.right - frame.left, frame.bottom - frame.top, project_);
  // Ensure that basic setup of the controller was successful.
  if (!flutter_controller_->engine() || !flutter_controller_->view()) {
    return false;
  }
  RegisterPlugins(flutter_controller_->engine());
  g_session_channel =
      std::make_unique<flutter::MethodChannel<flutter::EncodableValue>>(
          flutter_controller_->engine()->messenger(), "vestra_call/session",
          &flutter::StandardMethodCodec::GetInstance());
  g_session_channel->SetMethodCallHandler(
      [this](const flutter::MethodCall<flutter::EncodableValue>& call,
             std::unique_ptr<flutter::MethodResult<flutter::EncodableValue>>
                 result) {
        if (call.method_name() == "setInCall") {
          const HWND hwnd = GetHandle();
          if (hwnd != nullptr) {
            if (ActiveFromArgs(call.arguments())) {
              EnterCallWindow(hwnd);
            } else {
              LeaveCallWindow(hwnd);
            }
          }
          result->Success();
          return;
        }
        result->NotImplemented();
      });
  SetChildContent(flutter_controller_->view()->GetNativeWindow());

  flutter_controller_->engine()->SetNextFrameCallback([&]() {
    this->Show();
  });

  // Flutter can complete the first frame before the "show window" callback is
  // registered. The following call ensures a frame is pending to ensure the
  // window is shown. It is a no-op if the first frame hasn't completed yet.
  flutter_controller_->ForceRedraw();

  return true;
}

void FlutterWindow::OnDestroy() {
  if (g_session_channel) {
    g_session_channel->SetMethodCallHandler(nullptr);
    g_session_channel = nullptr;
  }
  if (flutter_controller_) {
    flutter_controller_ = nullptr;
  }

  Win32Window::OnDestroy();
}

LRESULT
FlutterWindow::MessageHandler(HWND hwnd, UINT const message,
                              WPARAM const wparam,
                              LPARAM const lparam) noexcept {
  // Give Flutter, including plugins, an opportunity to handle window messages.
  if (flutter_controller_) {
    std::optional<LRESULT> result =
        flutter_controller_->HandleTopLevelWindowProc(hwnd, message, wparam,
                                                      lparam);
    if (result) {
      return *result;
    }
  }

  switch (message) {
    case WM_FONTCHANGE:
      flutter_controller_->engine()->ReloadSystemFonts();
      break;
  }

  return Win32Window::MessageHandler(hwnd, message, wparam, lparam);
}
