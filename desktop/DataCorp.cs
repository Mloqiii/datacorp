// DataCorp for Windows: one file that holds the whole game. It serves the game to this computer only, and shows it
// in its own window with Microsoft Edge (or Chrome). Closing the window ends the program.
using System; using System.Collections.Generic; using System.Diagnostics; using System.IO; using System.Net; using System.Reflection; using System.Threading; using System.Windows.Forms; using Microsoft.Win32;
[assembly: AssemblyTitle("DataCorp")] [assembly: AssemblyProduct("DataCorp")] [assembly: AssemblyVersion("2.0.0.0")]
static class App {
  // The address must stay the same, because the browser keeps your progress under it
  const string Home = "http://localhost:47811/";
  static readonly Dictionary<string, string> Types = new Dictionary<string, string> { { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".css", "text/css; charset=utf-8" }, { ".wasm", "application/wasm" }, { ".svg", "image/svg+xml" }, { ".png", "image/png" }, { ".woff2", "font/woff2" } };
  static string Browser() {
    foreach (var name in new[] { "msedge.exe", "chrome.exe" }) foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
      using (var k = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + name)) { var p = k == null ? null : k.GetValue("") as string; if (p != null && File.Exists(p.Trim('"'))) return p.Trim('"'); }
    return null;
  }
  static void Serve(HttpListener web) {
    var me = Assembly.GetExecutingAssembly();
    while (web.IsListening) {
      HttpListenerContext c; try { c = web.GetContext(); } catch (HttpListenerException) { return; } catch (ObjectDisposedException) { return; }
      try {
        var path = c.Request.Url.AbsolutePath.TrimStart('/'); if (path == "") path = "index.html"; string type;
        using (var file = me.GetManifestResourceStream(path)) {
          if (file == null || c.Request.HttpMethod != "GET") c.Response.StatusCode = 404;
          else { c.Response.ContentType = Types.TryGetValue(Path.GetExtension(path), out type) ? type : "application/octet-stream"; c.Response.Headers["Cache-Control"] = "no-cache"; c.Response.ContentLength64 = file.Length; file.CopyTo(c.Response.OutputStream); }
        }
        c.Response.Close();
      } catch (Exception) { /* the window closed while a file was on its way */ }
    }
  }
  [STAThread] static int Main(string[] args) {
    bool first; using (var one = new Mutex(true, "DataCorpGame", out first)) {
      var web = new HttpListener(); web.Prefixes.Add(Home);
      if (first) { try { web.Start(); } catch (HttpListenerException) { MessageBox.Show("Another program is using the address that DataCorp needs (" + Home + "). Close it and try again.", "DataCorp"); return 1; } new Thread(() => Serve(web)) { IsBackground = true }.Start(); }
      if (args.Length > 0 && args[0] == "--serve") { Thread.Sleep(Timeout.Infinite); return 0; } // for tests: no window
      var browser = Browser(); if (browser == null) { MessageBox.Show("DataCorp needs Microsoft Edge or Google Chrome to show its window.", "DataCorp"); return 1; }
      var data = args.Length > 1 && args[0] == "--data" ? args[1] : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DataCorp"); // --data keeps the progress in another folder
      using (var p = Process.Start(new ProcessStartInfo(browser, "--app=" + Home + " --user-data-dir=\"" + data + "\" --no-first-run --no-default-browser-check --disable-sync --disable-background-mode --window-size=1380,840") { UseShellExecute = false })) p.WaitForExit();
      if (first) web.Stop(); return 0;
    }
  }
}
