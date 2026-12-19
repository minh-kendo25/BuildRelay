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
  !define MUI_WELCOMEPAGE_TITLE "Chào mừng bạn đến với BuildRelay"
  !define MUI_WELCOMEPAGE_TEXT "Quản lý dự án Android, iOS và các phiên AI trên Windows và Mac.$\r$\n$\r$\nNếu đang cập nhật, hãy lưu công việc và đóng cửa sổ BuildRelay. Bạn có thể giữ Codex mở.$\r$\n$\r$\nChọn Tiếp tục để bắt đầu."
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Used by both the installer and the uninstaller. Never use image-name-wide taskkill.
!macro customCheckAppRunning
  InitPluginsDir
  File "/oname=$PLUGINSDIR\CheckBuildRelay.exe" "${PROJECT_DIR}\build\CheckBuildRelay.exe"
  Push $R0
  DetailPrint "Đang kiểm tra BuildRelay và kết nối AI…"
  brCheck:
    nsExec::Exec /TIMEOUT=15000 '"$PLUGINSDIR\CheckBuildRelay.exe" "$INSTDIR\BuildRelay.exe" check'
    Pop $R0
    StrCmp $R0 0 brReady
    StrCmp $R0 11 brAsk
    StrCmp $R0 10 brBusy brUnable
  brAsk:
    IfSilent brMcpBlocked
    MessageBox MB_OKCANCEL|MB_ICONINFORMATION "Có kết nối AI đang dùng phiên bản cũ. Chọn OK để ngắt kết nối BuildRelay trong thư mục này và tiếp tục. Codex và các cửa sổ chat vẫn mở." /SD IDCANCEL IDCANCEL brCancel
    nsExec::Exec /TIMEOUT=20000 '"$PLUGINSDIR\CheckBuildRelay.exe" "$INSTDIR\BuildRelay.exe" disconnect'
    Pop $R0
    StrCmp $R0 0 brReady
    StrCmp $R0 10 brBusy brUnable
  brBusy:
    IfSilent brAppBlocked
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "BuildRelay vẫn đang mở. Hãy lưu công việc, đóng cửa sổ BuildRelay hoặc chờ lệnh CLI chạy xong, rồi chọn Thử lại." /SD IDCANCEL IDRETRY brCheck IDCANCEL brCancel
  brUnable:
    IfSilent brCheckFailed
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Chưa thể xác nhận BuildRelay đã đóng. Hãy ngắt kết nối BuildRelay trong trợ lý AI rồi chọn Thử lại." /SD IDCANCEL IDRETRY brCheck IDCANCEL brCancel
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
