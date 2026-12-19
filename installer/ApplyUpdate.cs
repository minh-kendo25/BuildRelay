using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Threading;

// Runs from the staged directory so the installer can replace every app file.
internal static class ApplyUpdate {
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Result = Path.Combine(Root, "result.txt");
    static readonly string Reopen = Path.Combine(Root, "reopen");

    static void Report(string status) {
        File.WriteAllText(Result, status);
    }

    static bool Installed(string exe, Version wanted) {
        if (!File.Exists(exe)) return false;
        var info = FileVersionInfo.GetVersionInfo(exe);
        return info.FileMajorPart == wanted.Major && info.FileMinorPart == wanted.Minor &&
            info.FileBuildPart == wanted.Build;
    }

    static string Install(int parent, string exe, Version wanted, string digest) {
        try {
            using (var process = Process.GetProcessById(parent)) {
                if (!process.WaitForExit(90000)) return "busy";
            }
        } catch (ArgumentException) { /* Already exited. */ }
        if (Installed(exe, wanted)) return "installed";
        var installer = Path.Combine(Root, "BuildRelay-Windows-x64.exe");
        using (var file = new FileStream(installer, FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var sha = SHA256.Create()) {
            var actual = BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
            if (!String.Equals(actual, digest, StringComparison.OrdinalIgnoreCase)) return "checksum";
            // NSIS requires /D to be the last parameter, without quotes even for spaces.
            var info = new ProcessStartInfo(installer, "/S --updated /D=" + Path.GetDirectoryName(exe));
            info.UseShellExecute = false;
            info.WorkingDirectory = Root;
            using (var setup = Process.Start(info)) {
                setup.WaitForExit();
                if (setup.ExitCode != 0) return "setup:" + setup.ExitCode;
            }
        }
        return Installed(exe, wanted) ? "installed" : "unchanged";
    }

    static int Main(string[] args) {
        try {
            int pid;
            Version wanted;
            if (args.Length != 5 || !Int32.TryParse(args[0], out pid) ||
                !Version.TryParse(args[2], out wanted) || args[3].Length != 64 ||
                !String.Equals(Path.GetFileName(args[1]), "BuildRelay.exe", StringComparison.OrdinalIgnoreCase))
                return 1;
            var exe = Path.GetFullPath(args[1]);
            var status = Install(pid, exe, wanted, args[3]);
            Report(status);
            if (status == "installed" && (args[4] == "restart" || File.Exists(Reopen))) {
                // Allow a second launch that deferred to us to finish closing.
                Thread.Sleep(450);
                var start = new ProcessStartInfo(exe);
                start.WorkingDirectory = Path.GetDirectoryName(exe);
                start.UseShellExecute = false;
                Process.Start(start);
            }
            return status == "installed" ? 0 : 2;
        } catch (Exception error) {
            try { Report("error:" + error.GetType().Name); } catch { }
            return 3;
        }
    }
}
