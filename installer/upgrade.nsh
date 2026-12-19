  ; Only a registered in-place upgrade. Keep the original flow for
  ; moved installs, other products, and cross-user cleanup.
  ${if} $installationDir == $INSTDIR
  ${andIf} $uninstallerFileName == "$INSTDIR\${UNINSTALL_FILENAME}"
  ${andIf} ${FileExists} "$INSTDIR\BuildRelay.exe"
  ${andIf} ${FileExists} "$INSTDIR\resources\app.asar"
  ${andIf} ${FileExists} "$uninstallerFileName"
  ${andIf} $rootKey == "SHELL_CONTEXT"
    ClearErrors
    File "/oname=$PLUGINSDIR\old-uninstaller.exe" "${UNINSTALLER_OUT_FILE}"
    IfErrors 0 +3
    SetErrorLevel 12
    Quit
  ${else}
    !insertmacro copyFile "$uninstallerFileName" "$uninstallerFileNameTemp"
  ${endIf}
