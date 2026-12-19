using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;

// Run outside the app directory. Keep the window responsive while NSIS
// replaces the application, including when Electron has already quit.
internal sealed class ApplyUpdate : Form {
    private static string L(string vi, string en)
    {
        return Environment.GetEnvironmentVariable("BUILDRELAY_UPDATE_LANGUAGE") == "en" ? en : vi;
    }
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Result = Path.Combine(Root, "result.txt");
    static readonly string Reopen = Path.Combine(Root, "reopen");
    static readonly Color Muted = Color.FromArgb(170, 180, 202);
    static readonly Color Accent = Color.FromArgb(127, 151, 255);
    static readonly Color Green = Color.FromArgb(88, 221, 179);
    static readonly Color Red = Color.FromArgb(255, 145, 151);
    readonly Label heading, detail, stage;
    readonly Panel[] bars = new Panel[4];
    readonly Button done;
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    readonly int parent;
    readonly Version wanted;
    readonly string exe, digest;
    readonly bool restart;
    bool complete, openOnClick;
    int step;
    long since;

    Label Caption(string text, int y, int height, float size, Color color, bool bold) {
        var label = new Label {
            Text = text, ForeColor = color, UseMnemonic = false,
            Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular, GraphicsUnit.Pixel),
            Bounds = new Rectangle(26, y, 428, height),
            TextAlign = ContentAlignment.MiddleLeft
        };
        Controls.Add(label);
        return label;
    }

    ApplyUpdate(int pid, string path, Version version, string hash, bool launch) {
        parent = pid;
        exe = path;
        wanted = version;
        digest = hash;
        restart = launch;
        Text = L("Cập nhật BuildRelay", "Update BuildRelay");
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(22, 24, 31);
        ClientSize = new Size(480, 250);
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        try { Icon = Icon.ExtractAssociatedIcon(exe); } catch {}
        Caption("BuildRelay   /   v" + wanted, 20, 24, 14, Accent, true);
        heading = Caption("", 54, 34, 21, Color.White, true);
        detail = Caption("", 91, 50, 14, Muted, false);
        for (int i = 0; i < bars.Length; i++) {
            bars[i] = new Panel { Bounds = new Rectangle(28 + 108 * i, 155, 100, 5) };
            Controls.Add(bars[i]);
        }
        stage = Caption("", 183, 40, 13, Muted, false);
        stage.Width = 254;
        done = new Button {
            Text = L("Đóng", "Close"), Visible = false, FlatStyle = FlatStyle.Flat,
            Font = new Font("Segoe UI", 14, FontStyle.Bold, GraphicsUnit.Pixel),
            BackColor = Color.FromArgb(72, 94, 202), ForeColor = Color.White,
            Bounds = new Rectangle(302, 186, 150, 36)
        };
        done.FlatAppearance.BorderSize = 0;
        Controls.Add(done);
        done.Click += delegate {
            if (openOnClick) {
                timer.Stop();
                try { Launch(); }
                catch { Finish("installed", true, true); return; }
            }
            Close();
        };
        timer.Tick += delegate {
            if (complete) Close();
            else stage.Text = L("Bước ", "Step ") + step + " / 4    ·    " +
                TimeSpan.FromTicks(DateTime.UtcNow.Ticks - since).ToString(@"mm\:ss");
        };
        timer.Interval = 1000;
        FormClosing += delegate(object sender, FormClosingEventArgs e) {
            if (!complete && e.CloseReason == CloseReason.UserClosing) {
                e.Cancel = true;
                WindowState = FormWindowState.Minimized;
            }
        };
        since = DateTime.UtcNow.Ticks;
        ShowStep(1, L("Đang chờ BuildRelay đóng", "Waiting for BuildRelay to close"));
        Shown += delegate {
            timer.Start();
            ThreadPool.QueueUserWorkItem(delegate { RunInstaller(); });
        };
    }

    void ShowStep(int number, string title) {
        step = number;
        heading.Text = title;
        detail.Text = restart ? L("Cài xong, BuildRelay sẽ tự mở lại.", "BuildRelay will reopen after installation.")
            : L("Cài xong, BuildRelay sẽ vẫn đóng.", "BuildRelay will stay closed after installation.");
        stage.Text = L("Bước ", "Step ") + step + " / 4";
        for (int i = 0; i < bars.Length; i++)
            bars[i].BackColor = i < step - 1 ? Green : i == step - 1 ? Accent : Color.FromArgb(53, 58, 73);
    }

    void Step(int number, string title) {
        Invoke(new Action(delegate { ShowStep(number, title); }));
    }

    static int CompareInstalled(string exe, Version wanted) {
        if (!File.Exists(exe)) return -1;
        var info = FileVersionInfo.GetVersionInfo(exe);
        var found = new Version(info.FileMajorPart, info.FileMinorPart, info.FileBuildPart);
        return found.CompareTo(new Version(wanted.Major, wanted.Minor, wanted.Build));
    }

    string Install() {
        try {
            using (var process = Process.GetProcessById(parent)) {
                if (!process.WaitForExit(90000)) return "busy";
            }
        } catch (ArgumentException) { /* Already exited. */ }
        int comparison = CompareInstalled(exe, wanted);
        if (comparison > 0) return "newer";
        if (comparison == 0) return "installed";
        Step(2, L("Đang kiểm tra bộ cài", "Checking the installer"));
        var installer = Path.Combine(Root, "BuildRelay-Windows-x64.exe");
        using (var file = new FileStream(installer, FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var sha = SHA256.Create()) {
            var actual = BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
            if (!String.Equals(actual, digest, StringComparison.OrdinalIgnoreCase)) return "checksum";
            Step(3, L("Đang cài BuildRelay", "Installing BuildRelay"));
            // NSIS requires /D last, without quotes even for paths with spaces.
            var info = new ProcessStartInfo(installer, "/S --updated /D=" + Path.GetDirectoryName(exe));
            info.UseShellExecute = false;
            info.WorkingDirectory = Root;
            comparison = CompareInstalled(exe, wanted);
            if (comparison > 0) return "newer";
            if (comparison == 0) return "installed";
            using (var setup = Process.Start(info)) {
                setup.WaitForExit();
                if (setup.ExitCode != 0) return "setup:" + setup.ExitCode;
            }
        }
        Step(4, L("Đang xác nhận phiên bản", "Checking the version"));
        return CompareInstalled(exe, wanted) == 0 ? "installed" : "unchanged";
    }

    static string Explain(string code) {
        switch (code) {
            case "busy":
            case "newer": return L("Máy đã có phiên bản mới hơn. Đã dừng để giữ nguyên bản đang cài.", "A newer version is already installed. Update stopped.");
            case "setup:10": return L("BuildRelay hoặc lệnh CLI vẫn đang chạy. Chờ lệnh hoàn tất rồi thử lại.", "BuildRelay or its CLI is still running. Wait for it to finish and try again.");
            case "setup:11": return L("Kết nối AI đang giữ tệp ứng dụng. Mở bộ cài thủ công để chọn ngắt kết nối.", "An AI connection is using the app files. Open the installer manually to disconnect it.");
            case "setup:12": return L("Không kiểm tra được ứng dụng đang chạy. Hãy mở bộ cài thủ công để thử lại.", "Could not check for running apps. Open the installer manually and try again.");
            case "setup:2": return L("Bộ cài đã dừng. Kiểm tra kết nối AI hoặc mở bộ cài thủ công.", "Setup stopped. Check AI connections or run the installer manually.");
            case "unchanged": return L("Bộ cài đã chạy nhưng phiên bản chưa đổi. Hãy tải bộ cài thủ công.", "The installer finished but the version did not change. Download the installer manually.");
            case "checksum": return L("Tệp cài không khớp mã SHA-256. Vui lòng tải lại bộ cài.", "The installer failed SHA-256 verification. Download it again.");
            default: return L("Hãy mở lại BuildRelay và thử cập nhật từ Cài đặt.", "Reopen BuildRelay and try updating from Settings.");
        }
    }

    void Finish(string status, bool launch, bool launchFailed) {
        timer.Stop();
        complete = true;
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        bool ok = status == "installed";
        heading.Text = ok ? L("Đã cập nhật BuildRelay", "BuildRelay updated") : L("Cập nhật chưa hoàn tất", "Update incomplete");
        heading.ForeColor = ok ? Green : Red;
        detail.Text = !ok ? Explain(status) : launchFailed ?
            L("Đã cài xong nhưng không tự mở được. Hãy mở BuildRelay từ menu Start.", "Installation finished. Open BuildRelay from the Start menu.") :
            launch ? L("Đang mở lại BuildRelay v", "Reopening BuildRelay v") + wanted + "…" : L("Bạn có thể mở BuildRelay bất cứ lúc nào.", "You can open BuildRelay at any time.");
        stage.Text = ok ? L("Đã cài v", "Installed v") + wanted : L("Mã lỗi  ·  ", "Error code  ·  ") + status;
        foreach (var bar in bars) bar.BackColor = ok ? Green : Red;
        done.Visible = true;
        openOnClick = ok && !launch;
        done.Text = openOnClick ? L("Mở BuildRelay", "Open BuildRelay") : L("Đóng", "Close");
        if (ok && !launchFailed) {
            timer.Interval = launch ? 1800 : 12000;
            timer.Start();
        }
#if UPDATE_TEST
        timer.Stop();
        using (var bmp = new Bitmap(Width, Height)) {
            DrawToBitmap(bmp, new Rectangle(0, 0, Width, Height));
            bmp.Save(Path.Combine(Root, "preview.png"), System.Drawing.Imaging.ImageFormat.Png);
        }
        Close();
#endif
    }

    void Launch() {
        var start = new ProcessStartInfo(exe);
        start.WorkingDirectory = Path.GetDirectoryName(exe);
        start.UseShellExecute = false;
        using (var started = Process.Start(start)) {
            if (started == null) throw new InvalidOperationException();
        }
    }

    void RunInstaller() {
        string status;
        try { status = Install(); }
        catch (Exception error) { status = "error:" + error.GetType().Name; }
        // Publish before restarting, so a new instance never waits for itself.
        try { File.WriteAllText(Result, status); } catch {}
        bool launch = status == "installed" && (restart || File.Exists(Reopen));
        bool failed = false;
        if (launch) {
            Thread.Sleep(450);
            try { Launch(); } catch { failed = true; }
        }
        Environment.ExitCode = status == "installed" ? 0 : 2;
        BeginInvoke(new Action(delegate { Finish(status, launch, failed); }));
    }

    [STAThread]
    static void Main(string[] args) {
        int pid;
        Version wanted;
        Environment.ExitCode = 1;
        if (args.Length != 5 || !Int32.TryParse(args[0], out pid) ||
            !Version.TryParse(args[2], out wanted) || args[3].Length != 64 ||
            (args[4] != "quit" && args[4] != "restart") ||
            !String.Equals(Path.GetFileName(args[1]), "BuildRelay.exe", StringComparison.OrdinalIgnoreCase))
            return;
        try {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var window = new ApplyUpdate(pid, Path.GetFullPath(args[1]), wanted, args[3], args[4] == "restart"))
                Application.Run(window);
        } catch (Exception error) {
            try { if (!File.Exists(Result)) File.WriteAllText(Result, "error:" + error.GetType().Name); } catch {}
            MessageBox.Show(L("Không thể hiển thị tiến trình. Hãy mở BuildRelay để kiểm tra phiên bản.", "Could not display progress. Open BuildRelay to check the version."), "BuildRelay");
        }
    }
}
