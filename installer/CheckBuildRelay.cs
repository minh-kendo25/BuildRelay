using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Runtime.InteropServices;
using System.Threading;
using System.Text;

// Installer exit codes: 0 ready, 10 app/CLI busy, 11 legacy MCP only,
// 12 no access or unable to check. Never terminate the desktop application.
internal static class CheckBuildRelay {
    const int Busy = 10, Legacy = 11, Unknown = 12;

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CommandLineToArgvW(string command, out int count);
    [DllImport("kernel32.dll")]
    static extern IntPtr LocalFree(IntPtr memory);

    // Reading MainModule requires more rights than querying the image path.
    // A Codex bridge can be in another app container, from another installation.
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(uint access, bool inherit, int id);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool QueryFullProcessImageName(IntPtr process, int flags, StringBuilder name, ref int length);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr handle);

    static string ImagePath(Process process) {
        IntPtr handle = OpenProcess(0x1000, false, process.Id);
        if (handle == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        try {
            int size = 32768;
            var path = new StringBuilder(size);
            if (!QueryFullProcessImageName(handle, 0, path, ref size))
                throw new Win32Exception(Marshal.GetLastWin32Error());
            return path.ToString();
        } finally { CloseHandle(handle); }
    }

    static bool SamePath(string a, string b) {
        return String.Equals(Path.GetFullPath(a), Path.GetFullPath(b), StringComparison.OrdinalIgnoreCase);
    }

    static bool IsBridge(Process process, string exe) {
        if (process.MainWindowHandle != IntPtr.Zero ||
            process.SessionId != Process.GetCurrentProcess().SessionId) return false;
        string command;
        using (var info = new ManagementObject("Win32_Process.Handle='" + process.Id + "'")) {
            command = info["CommandLine"] as string;
        }
        if (String.IsNullOrEmpty(command)) return false;
        int count;
        IntPtr ptr = CommandLineToArgvW(command, out count);
        if (ptr == IntPtr.Zero) return false;
        try {
            if (count != 3 && count != 4) return false;
            var args = new string[count];
            for (int i = 0; i < count; i++)
                args[i] = Marshal.PtrToStringUni(Marshal.ReadIntPtr(ptr, i * IntPtr.Size));
            Guid project;
            return SamePath(args[0], exe) &&
                SamePath(args[1], Path.Combine(Path.GetDirectoryName(exe), @"resources\app.asar\dist\bridge.cjs")) &&
                String.Equals(Path.GetFileName(args[2]), "shared.json", StringComparison.OrdinalIgnoreCase) &&
                (count == 3 || Guid.TryParseExact(args[3], "D", out project));
        } finally {
            LocalFree(ptr);
        }
    }

    static int Check(string exe, bool disconnect) {
        int result = 0;
        foreach (var process in Process.GetProcessesByName("BuildRelay")) {
            using (process) {
                try {
                    if (!SamePath(ImagePath(process), exe)) continue;
                    if (!IsBridge(process, exe)) return Busy;
                    if (!disconnect) {
                        result = Legacy;
                        continue;
                    }
                    // Hold the original process handle while checking it again.
                    IntPtr handle = process.Handle;
                    if (!process.HasExited && SamePath(process.MainModule.FileName, exe) && IsBridge(process, exe)) {
                        process.Kill();
                        if (!process.WaitForExit(4000)) return Unknown;
                    }
                } catch (ManagementException) {
                    if (!process.HasExited) return Unknown;
                } catch (InvalidOperationException) {
                    if (!process.HasExited) return Unknown;
                } catch (Win32Exception e) {
                    // ERROR_INVALID_PARAMETER when a PID disappeared after enumeration.
                    if (e.NativeErrorCode == 87 && process.HasExited) continue;
                    return Unknown;
                }
            }
        }
        return result;
    }

    // Electron children can outlive the desktop for a moment. Only wait
    // for busy processes in this installation. Never disconnect a bridge here.
    static int WaitForExit(string exe) {
        var watch = Stopwatch.StartNew();
        while (true) {
            int state = Check(exe, false);
            if ((state != Busy && state != Unknown) || watch.ElapsedMilliseconds >= 4000) return state;
            Thread.Sleep(200);
        }
    }

    static int Main(string[] args) {
        try {
            if (args.Length != 2 || !String.Equals(Path.GetFileName(args[0]), "BuildRelay.exe", StringComparison.OrdinalIgnoreCase))
                return Unknown;
            if (args[1] == "check") return WaitForExit(args[0]);
            if (args[1] != "disconnect") return Unknown;
            int result = Check(args[0], true);
            if (result != 0) return result;
            Thread.Sleep(400);
            return Check(args[0], false);
        } catch {
            return Unknown;
        }
    }
}
