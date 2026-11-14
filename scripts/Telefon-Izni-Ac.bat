@echo off
rem Telefon kumandasi icin Windows Guvenlik Duvari izni (bir kez, yonetici olarak).
rem Sadece ayni yerel agdaki cihazlara 5050 portunu acar.
net session >nul 2>&1
if errorlevel 1 (
  echo Bu dosyayi sag tiklayip "Yonetici olarak calistir" ile acin.
  pause
  exit /b 1
)
netsh advfirewall firewall delete rule name="Toren Yonetim" >nul 2>&1
netsh advfirewall firewall add rule name="Toren Yonetim" dir=in action=allow protocol=TCP localport=5050 remoteip=localsubnet profile=any
if errorlevel 1 (
  echo Izin eklenemedi.
) else (
  echo Tamam. Telefon artik ayni Wi-Fi agindan baglanabilir.
)
pause
