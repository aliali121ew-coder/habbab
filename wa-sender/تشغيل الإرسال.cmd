@echo off
rem Needed once on a new computer; afterwards the app starts and stops the sender itself.
start "" wscript.exe "%~dp0start.vbs"
