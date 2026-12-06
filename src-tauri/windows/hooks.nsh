; Finance Team Tools: right-click "Open in / Edit in Finance Team Tools" and "Open with" for every file type the tools
; open, per user (HKCU, no admin). Tauri's own fileAssociations is not used on Windows, because it can take over the
; default app for .pdf and .png; these entries leave every default app as it is.
; Windows 11 shows the verb under "Show more options" (Shift+F10); "Open with" is in the short menu.

!define FTT_PROGID "FinanceTeamTools.File"
!define FTT_EXE "$INSTDIR\${MAINBINARYNAME}.exe"

!macro FTT_ADD EXT VERB
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\${EXT}\shell\FinanceTeamTools" "MUIVerb" "${VERB}"
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\${EXT}\shell\FinanceTeamTools" "Icon" '"${FTT_EXE}",0'
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\${EXT}\shell\FinanceTeamTools\command" "" '"${FTT_EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\${EXT}\OpenWithProgids" "${FTT_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" "${EXT}" ""
!macroend

!macro FTT_REMOVE EXT VERB ; VERB unused: same arguments as FTT_ADD, so FTT_ALL can call either
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\${EXT}\shell\FinanceTeamTools"
  DeleteRegValue HKCU "Software\Classes\${EXT}\OpenWithProgids" "${FTT_PROGID}"
!macroend

!macro FTT_ALL ACTION
  !insertmacro FTT_${ACTION} ".md" "Edit in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".markdown" "Edit in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".txt" "Edit in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".pdf" "Open in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".docx" "Open in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".xlsx" "Open in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".xls" "Open in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".csv" "Open in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".png" "Open in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".jpg" "Open in Finance Team Tools"
  !insertmacro FTT_${ACTION} ".jpeg" "Open in Finance Team Tools"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; The ProgID that "Open with" uses, and the app's own entry (name and icon in the Open with list).
  WriteRegStr HKCU "Software\Classes\${FTT_PROGID}" "" "Finance Team Tools file"
  WriteRegStr HKCU "Software\Classes\${FTT_PROGID}\DefaultIcon" "" '"${FTT_EXE}",0'
  WriteRegStr HKCU "Software\Classes\${FTT_PROGID}\shell\open\command" "" '"${FTT_EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "Finance Team Tools"
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\DefaultIcon" "" '"${FTT_EXE}",0'
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"${FTT_EXE}" "%1"'
  !insertmacro FTT_ALL ADD
  ; Tell Explorer that file associations changed (SHCNE_ASSOCCHANGED).
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro FTT_ALL REMOVE
  DeleteRegKey HKCU "Software\Classes\${FTT_PROGID}"
  DeleteRegKey HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
