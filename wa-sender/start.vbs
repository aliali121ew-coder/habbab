' Starts the sender without a window. Its messages go to data\sender.log.
Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
shell.Run "cmd /c (if not exist data mkdir data) & node server.mjs > data\sender.log 2>&1", 0, False
