// Skerries and Los Angeles clocks as a Windows screensaver.
// Covers every screen, opens the clocks in Edge on the main one, and closes on any key, click or mouse movement.
// install.cmd compiles this with the C# 5 compiler that comes with Windows, so keep to that version of the language.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Clocks
{
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);
    static readonly IntPtr Topmost = new IntPtr(-1);
    const uint ShowWindow = 0x0040;

    [STAThread]
    static void Main(string[] args)
    {
        // Windows passes /s to run, /p to draw the tiny preview and /c for settings, sometimes as /c:12345.
        string mode = args.Length > 0 ? args[0].ToLowerInvariant() : "/c";
        if (mode.StartsWith("/s") || mode.StartsWith("-s")) Run();
        else if (mode.StartsWith("/c") || mode.StartsWith("-c"))
            MessageBox.Show("Clocks for Skerries and Los Angeles.\n\nThere are no settings to change.", "Skerries and LA clocks");
    }

    static void Run()
    {
        bool first;
        using (new Mutex(true, "SkerriesLaClocks", out first))
        {
            if (!first) return;
            SetProcessDPIAware();
            Application.EnableVisualStyles();
            Application.Run(new Saver());
        }
    }

    class Saver : ApplicationContext
    {
        readonly List<Form> covers = new List<Form>();
        readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
        readonly DateTime started = DateTime.UtcNow;
        readonly Rectangle main = Screen.PrimaryScreen.Bounds;
        Process browser;
        Point mouse;
        bool watching, raised;

        public Saver()
        {
            foreach (Screen screen in Screen.AllScreens)
            {
                Form cover = new Form();
                cover.FormBorderStyle = FormBorderStyle.None;
                cover.StartPosition = FormStartPosition.Manual;
                cover.Bounds = screen.Bounds;
                cover.BackColor = Color.Black;
                cover.ShowInTaskbar = false;
                cover.TopMost = true;
                cover.Show();
                covers.Add(cover);
            }
            Cursor.Hide();
            string problem = StartBrowser();
            if (problem != null) Say(problem);
            timer.Interval = 50;
            timer.Tick += Tick;
            timer.Start();
        }

        string StartBrowser()
        {
            string page = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "clocks", "index.html");
            if (!File.Exists(page)) return "The clocks are missing. Please run install.cmd again.";
            string exe = FindBrowser();
            if (exe == null) return "This screensaver needs Microsoft Edge or Google Chrome.";
            // Its own profile, so it never touches the browser you use, and it remembers the last readings.
            string profile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "profile");
            ProcessStartInfo info = new ProcessStartInfo(exe,
                "--app=\"" + new Uri(page).AbsoluteUri + "?screensaver\" --user-data-dir=\"" + profile + "\""
                + " --start-fullscreen --window-position=" + main.X + "," + main.Y + " --window-size=" + main.Width + "," + main.Height
                + " --no-first-run --no-default-browser-check --hide-crash-restore-bubble --disable-extensions --disable-sync --disable-background-mode");
            info.UseShellExecute = false;
            try { browser = Process.Start(info); }
            catch (Exception e) { return "Couldn't open the browser: " + e.Message; }
            return null;
        }

        static string FindBrowser()
        {
            foreach (string name in new[] { "msedge.exe", "chrome.exe" })
                foreach (RegistryKey root in new[] { Registry.CurrentUser, Registry.LocalMachine })
                    using (RegistryKey key = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + name))
                    {
                        string path = key == null ? null : key.GetValue(null) as string;
                        if (path != null && File.Exists(path.Trim('"'))) return path.Trim('"');
                    }
            return null;
        }

        void Say(string text)
        {
            Label label = new Label();
            label.Text = text;
            label.ForeColor = Color.Gainsboro;
            label.Font = new Font("Segoe UI", 16);
            label.TextAlign = ContentAlignment.MiddleCenter;
            label.Dock = DockStyle.Fill;
            foreach (Form cover in covers)
                if (cover.Bounds.Contains(main.Location)) cover.Controls.Add(label);
        }

        void Tick(object sender, EventArgs e)
        {
            // Lift the browser above the cover once its window exists.
            if (!raised && browser != null && !browser.HasExited)
            {
                browser.Refresh();
                IntPtr window = browser.MainWindowHandle;
                if (window != IntPtr.Zero)
                {
                    SetWindowPos(window, Topmost, main.X, main.Y, main.Width, main.Height, ShowWindow);
                    SetForegroundWindow(window);
                    raised = true;
                }
            }

            bool pressed = false;
            for (int key = 1; key < 255; key++) if (GetAsyncKeyState(key) != 0) pressed = true;
            if (!watching)
            {
                // Ignore whatever started the screensaver, such as the click on Preview.
                if ((DateTime.UtcNow - started).TotalSeconds < 1) return;
                mouse = Cursor.Position;
                watching = true;
                return;
            }
            Point now = Cursor.Position;
            if (pressed || Math.Abs(now.X - mouse.X) > 10 || Math.Abs(now.Y - mouse.Y) > 10) Stop();
        }

        void Stop()
        {
            timer.Stop();
            try
            {
                if (browser != null && !browser.HasExited)
                {
                    // Ask first, so the browser saves the last readings.
                    browser.CloseMainWindow();
                    if (!browser.WaitForExit(1500)) browser.Kill();
                }
            }
            catch (Exception) { }    // it closed by itself in the meantime
            foreach (Form cover in covers) cover.Close();
            ExitThread();
        }
    }
}
