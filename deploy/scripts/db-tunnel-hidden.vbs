' db-tunnel.ps1 을 창 없이 띄운다. 예약 작업이 powershell 을 직접 실행하면 -WindowStyle Hidden 이어도 콘솔 창이 잠깐 떴다 사라지므로
' (그리고 ssh 재접속 때마다 다시 보이므로) wscript 가 대신 실행한다: Run 의 두 번째 인자 0 = 숨김.
' 예약 작업 동작: wscript.exe //B "C:\Users\홍동국\company-cms\deploy\scripts\db-tunnel-hidden.vbs"
Set shell = CreateObject("WScript.Shell")
scriptDir = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))
shell.Run "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File """ & scriptDir & "db-tunnel.ps1""", 0, False
