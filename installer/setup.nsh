!ifndef BUILD_UNINSTALLER
LangString BRText0 1033 "Welcome to BuildRelay"
LangString BRText0 1066 "Chào mừng bạn đến với BuildRelay"
LangString BRText1 1033 "Coordinate AI tasks across Windows and Mac.$\r$\n$\r$\nBefore updating, save your work and close BuildRelay. You can keep Codex open.$\r$\n$\r$\nClick Next to begin."
LangString BRText1 1066 "Quản lý dự án Android, iOS và các phiên AI trên Windows và Mac.$\r$\n$\r$\nNếu đang cập nhật, hãy lưu công việc và đóng cửa sổ BuildRelay. Bạn có thể giữ Codex mở.$\r$\n$\r$\nChọn Tiếp tục để bắt đầu."
!endif
LangString BRText2 1033 "Checking BuildRelay and AI connections…"
LangString BRText2 1066 "Đang kiểm tra BuildRelay và kết nối AI…"
LangString BRText3 1033 "An AI connection is using an older version. Click OK to disconnect BuildRelay in this folder and continue. Codex and your chats will stay open."
LangString BRText3 1066 "Có kết nối AI đang dùng phiên bản cũ. Chọn OK để ngắt kết nối BuildRelay trong thư mục này và tiếp tục. Codex và các cửa sổ chat vẫn mở."
LangString BRText4 1033 "BuildRelay is still running. Save your work and close BuildRelay or wait for the CLI to finish, then click Retry."
LangString BRText4 1066 "BuildRelay vẫn đang mở. Hãy lưu công việc, đóng cửa sổ BuildRelay hoặc chờ lệnh CLI chạy xong, rồi chọn Thử lại."
LangString BRText5 1033 "Could not verify that BuildRelay has closed. Disconnect BuildRelay in your AI assistant, then click Retry."
LangString BRText5 1066 "Chưa thể xác nhận BuildRelay đã đóng. Hãy ngắt kết nối BuildRelay trong trợ lý AI rồi chọn Thử lại."

; Resolve the generated installUtil.nsh first. It restores the template directory.
!macro customInit
  !cd "${PROJECT_DIR}\build\nsis"
!macroend

!macro customInstall
  !ifndef BR_UPGRADE_INCLUDED
    !error "BuildRelay upgrade handler was not included"
  !endif
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "$(BRText0)"
  !define MUI_WELCOMEPAGE_TEXT "$(BRText1)"
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Used by both the installer and the uninstaller. Never use image-name-wide taskkill.
!macro customCheckAppRunning
  InitPluginsDir
  File "/oname=$PLUGINSDIR\CheckBuildRelay.exe" "${PROJECT_DIR}\build\CheckBuildRelay.exe"
  Push $R0
  DetailPrint "$(BRText2)"
  brCheck:
    nsExec::Exec /TIMEOUT=15000 '"$PLUGINSDIR\CheckBuildRelay.exe" "$INSTDIR\BuildRelay.exe" check'
    Pop $R0
    StrCmp $R0 0 brReady
    StrCmp $R0 11 brAsk
    StrCmp $R0 10 brBusy brUnable
  brAsk:
    IfSilent brMcpBlocked
    MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$(BRText3)" /SD IDCANCEL IDCANCEL brCancel
    nsExec::Exec /TIMEOUT=20000 '"$PLUGINSDIR\CheckBuildRelay.exe" "$INSTDIR\BuildRelay.exe" disconnect'
    Pop $R0
    StrCmp $R0 0 brReady
    StrCmp $R0 10 brBusy brUnable
  brBusy:
    IfSilent brAppBlocked
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(BRText4)" /SD IDCANCEL IDRETRY brCheck IDCANCEL brCancel
  brUnable:
    IfSilent brCheckFailed
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(BRText5)" /SD IDCANCEL IDRETRY brCheck IDCANCEL brCancel
  brMcpBlocked:
    Pop $R0
    SetErrorLevel 11
    Quit
  brAppBlocked:
    Pop $R0
    SetErrorLevel 10
    Quit
  brCheckFailed:
    Pop $R0
    SetErrorLevel 12
    Quit
  brCancel:
    Pop $R0
    SetErrorLevel 2
    Quit
  brReady:
    Pop $R0
    ClearErrors
!macroend
