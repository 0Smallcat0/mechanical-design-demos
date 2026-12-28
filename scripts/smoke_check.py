r"""Zero-dependency multi-viewport headless Chrome CDP smoke test for mechanical-design-demos.

Adapted from Moh4696/inkworks-skill smoke.py (MIT) + ZacharyZhang DESIGN.md real-render check.
Serves D:\_ai\demos on localhost, opens every HTML page at Desktop (1280x720) and Mobile (390x844),
captures JS exceptions / console errors / broken images / horizontal overflow, clicks visible buttons,
and always terminates the temporary headless Chrome process tree cleanly.

Usage:
  python -X utf8 D:\_ai\demos\scripts\smoke_check.py [1/2]     (1/2 and 2/2: one half each, to run at the same time)
"""
from __future__ import annotations

import base64
import functools
import http.server
import json
import os
import pathlib
import shutil
import socket
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import urllib.request

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
ROOT = pathlib.Path(r"D:\_ai\demos")
VIEWPORTS = [("desktop", 1280, 720, False), ("mobile", 390, 844, True)]
# Owner took these off the home page and README (2026-11-11, see CLAUDE.md); the folders stay.
UNLISTED = ("robot-arm-planning", "inverted-pendulum-control", "mobile-robot-localization")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class QuietThreadingServer(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        pass


def start_server(root: pathlib.Path):
    handler = functools.partial(QuietHandler, directory=str(root))
    httpd = QuietThreadingServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


class CDPClient:
    def __init__(self, ws_url: str, timeout: float = 15.0):
        u = urllib.parse.urlparse(ws_url)
        host = u.hostname or "127.0.0.1"
        port = u.port or 9222
        path = u.path + (f"?{u.query}" if u.query else "")
        self.sock = socket.create_connection((host, port), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode("ascii"))
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WS closed")
            buf += chunk
        _, rest = buf.split(b"\r\n\r\n", 1)
        self._buf = bytearray(rest)
        self._id = 0
        self.events: list[dict] = []

    def _read_exact(self, n: int) -> bytes:
        while len(self._buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError("WS closed")
            self._buf.extend(chunk)
        out = bytes(self._buf[:n])
        del self._buf[:n]
        return out

    def _send_frame(self, payload: bytes, opcode: int = 1) -> None:
        mask = os.urandom(4)
        header = bytearray([0x80 | opcode])
        n = len(payload)
        if n < 126:
            header.append(0x80 | n)
        elif n < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", n))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", n))
        header.extend(mask)
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + masked)

    def _recv_msg(self) -> str:
        chunks = []
        while True:
            b1, b2 = self._read_exact(2)
            fin = (b1 & 0x80) != 0
            opcode = b1 & 0x0F
            masked = (b2 & 0x80) != 0
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._read_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._read_exact(8))[0]
            mask = self._read_exact(4) if masked else b""
            data = self._read_exact(length)
            if masked:
                data = bytes(b ^ mask[i & 3] for i, b in enumerate(data))
            if opcode == 9:
                self._send_frame(data, opcode=10)
                continue
            if opcode == 8:
                raise RuntimeError("WS closed by server")
            chunks.append(data)
            if fin:
                return b"".join(chunks).decode("utf-8", errors="replace")

    def send(self, method: str, params: dict | None = None) -> dict:
        self._id += 1
        mid = self._id
        self._send_frame(json.dumps({"id": mid, "method": method, "params": params or {}}).encode("utf-8"))
        while True:
            msg = json.loads(self._recv_msg())
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"CDP {method}: {msg['error']}")
                return msg.get("result", {})
            self.events.append(msg)

    def eval_js(self, expr: str):
        res = self.send("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def close(self) -> None:
        try:
            self.sock.close()
        except Exception:
            pass


def find_pages(root: pathlib.Path) -> list[str]:
    out = []
    for p in sorted(root.rglob("*.html")):
        rel = p.relative_to(root).as_posix()
        if rel.startswith("_check") or rel.startswith("_play") or rel.startswith("viewer/"):  # viewer/ holds the sources of the live.html pages
            continue
        out.append(rel)
    return out


def main() -> int:
    pages = find_pages(ROOT)
    if len(sys.argv) > 1:
        part, parts = map(int, sys.argv[1].split("/"))
        pages = pages[part - 1::parts]
    httpd, http_port = start_server(ROOT)
    cdp_port = pick_free_port()
    prof_dir = tempfile.mkdtemp(prefix="demos_smoke_cdp_")
    proc = None
    failures: list[str] = []
    warnings: list[str] = []
    for name in ("index.html", "README.md"):
        text = (ROOT / name).read_text(encoding="utf-8")
        failures += [f"FAIL {name}: links to unlisted {d}" for d in UNLISTED if d in text]
    try:
        proc = subprocess.Popen(
            [
                CHROME_EXE,
                "--headless=new",
                "--disable-gpu-sandbox",
                f"--remote-debugging-port={cdp_port}",
                f"--user-data-dir={prof_dir}",
                "--no-first-run",
                "--no-default-browser-check",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        deadline = time.time() + 15.0
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json/version", timeout=1) as r:
                    if r.status == 200:
                        break
            except Exception:
                time.sleep(0.3)

        req = urllib.request.Request(f"http://127.0.0.1:{cdp_port}/json/new?about:blank", method="PUT")
        with urllib.request.urlopen(req, timeout=5) as r:
            tab = json.loads(r.read().decode("utf-8"))
        cdp = CDPClient(tab["webSocketDebuggerUrl"], timeout=90.0)
        cdp.send("Page.enable")
        cdp.send("Runtime.enable")
        cdp.send("Log.enable")

        for rel in pages:
            url = f"http://127.0.0.1:{http_port}/{rel}"
            for vname, vw, vh, is_mob in VIEWPORTS:
                cdp.events.clear()
                cdp.send(
                    "Emulation.setDeviceMetricsOverride",
                    {"width": vw, "height": vh, "deviceScaleFactor": 1, "mobile": is_mob},
                )
                cdp.send("Page.navigate", {"url": url})
                deadline = time.time() + 60  # wait for this page itself: a busy machine needs longer than a fixed pause
                while time.time() < deadline:
                    time.sleep(0.3)
                    if cdp.eval_js(f"location.href.startsWith({json.dumps(url)}) && document.readyState === 'complete'"):
                        break
                time.sleep(0.6)
                metrics = cdp.eval_js(
                    """(() => {
                      const overflow = document.documentElement.scrollWidth - window.innerWidth;
                      const brokenImgs = Array.from(document.images)
                        .filter(i => i.complete && i.naturalWidth === 0)
                        .map(i => i.getAttribute('src') || 'img');
                      const textLen = (document.body?.innerText || '').trim().length;
                      const canvases = Array.from(document.querySelectorAll('canvas')).length;
                      let clicked = 0;
                      if (window.innerWidth >= 1000) {
                        const btns = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent !== null).slice(0, 4);
                        for (const b of btns) { try { b.click(); clicked++; } catch (e) {} }
                      }
                      return {overflow, brokenImgs, textLen, canvases, clicked};
                    })()"""
                )
                time.sleep(0.25)
                # Flush any pending console/exception events
                cdp.eval_js("1")
                js_errs = []
                for ev in cdp.events:
                    m = ev.get("method")
                    p = ev.get("params") or {}
                    if m == "Runtime.exceptionThrown":
                        det = p.get("exceptionDetails") or {}
                        js_errs.append(det.get("text") or str(det)[:100])
                    elif m == "Runtime.consoleAPICalled" and p.get("type") == "error":
                        args = " ".join(str(a.get("value") or a.get("description") or "") for a in (p.get("args") or []))
                        js_errs.append(f"console.error: {args[:100]}")
                    elif m == "Log.entryAdded" and (p.get("entry") or {}).get("level") == "error":
                        ent = p["entry"]
                        if "favicon.ico" not in str(ent.get("url", "")):
                            js_errs.append(f"log.error: {str(ent.get('text', ''))[:100]}")

                issues = []
                if js_errs:
                    issues.append(f"errors={js_errs[:2]}")
                if metrics["brokenImgs"]:
                    issues.append(f"broken_imgs={metrics['brokenImgs'][:3]}")
                if metrics["textLen"] == 0 and metrics["canvases"] == 0:
                    issues.append("blank_page")

                if issues:
                    failures.append(f"FAIL {rel} [{vname} {vw}x{vh}]: " + " | ".join(issues))
                if metrics["overflow"] > 2:
                    warnings.append(f"OVERFLOW {rel} [{vname} {vw}x{vh}]: +{metrics['overflow']}px")

        cdp.close()
    finally:
        if proc is not None:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        httpd.shutdown()
        shutil.rmtree(prof_dir, ignore_errors=True)

    print(f"SCANNED pages={len(pages)} viewports={len(VIEWPORTS)} total_checks={len(pages)*len(VIEWPORTS)}")
    for f in failures:
        print(" ", f)
    for w in warnings:
        print(" ", w)
    print(f"SUMMARY failures={len(failures)} overflow_warnings={len(warnings)}")
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
