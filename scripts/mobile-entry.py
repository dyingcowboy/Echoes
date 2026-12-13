"""Keep the Mac trial's LAN bookmark and private HTTPS origin in sync."""

import argparse
import fcntl
import http.client
import ipaddress
import os
import re
import subprocess
import tempfile
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread


STATE = Path.home() / ".config/echoes/mobile"
ASSIGNMENT = re.compile(
    r"^([a-z0-9-]+\.app\.lhr\.life) tunneled with tls termination, https://\1\r?$",
    re.MULTILINE,
)
PORT = 18766


def assigned_host(log):
    hosts = ASSIGNMENT.findall(log)
    return hosts[-1] if hosts else None


def private_write(path, value):
    fd, name = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, "w") as output:
            output.write(value)
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


def publish(state, host):
    origin = "https://" + host
    files = {
        "allowed-origin.map": origin + " allowed\n",
        "url": origin + "\n",
    }
    card = state / "手机登录.txt"
    original = card.read_text()
    label = "手机入口："
    lines = [line for line in original.splitlines() if not line.startswith(label)]
    files[card.name] = "\n".join(lines) + "\n" + label + origin + "/#/study\n"
    for name, value in files.items():
        path = state / name
        if not path.exists() or path.read_text() != value:
            private_write(path, value)


def login_available(host):
    connection = http.client.HTTPSConnection(host, timeout=5)
    try:
        connection.request("GET", "/api/library")
        response = connection.getresponse()
        return (response.status == 401 and response.getheader("WWW-Authenticate")
                == 'Basic realm="Echoes - Private Study"')
    except (OSError, http.client.HTTPException):
        return False
    finally:
        connection.close()


class Bookmark(BaseHTTPRequestHandler):
    timeout = 4

    def do_GET(self):
        if self.path.partition("?")[0] != "/":
            self.send_error(404)
            return
        target = self.server.target
        self.send_response(302 if target else 503)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Length", "0")
        if target:
            self.send_header("Location", "https://" + target + "/#/study")
        else:
            self.send_header("Retry-After", "5")
        self.end_headers()

    do_HEAD = do_GET

    def log_message(self, *args):
        pass


def wifi_address(interface):
    result = subprocess.run(["/usr/sbin/ipconfig", "getifaddr", interface],
                            capture_output=True, text=True)
    if result.returncode == 0:
        return str(ipaddress.IPv4Address(result.stdout.strip()))
    return None


def tunnel_running():
    pid_file = STATE / "ssh.pid"
    pid = pid_file.read_text().strip() if pid_file.exists() else ""
    if not pid.isdecimal():
        return False
    command = subprocess.run(["/bin/ps", "-p", pid, "-o", "command="],
                             capture_output=True, text=True).stdout
    return (command.startswith("/usr/bin/ssh ") and "nokey@localhost.run" in command
            and "80:127.0.0.1:18765" in command)


def reconnect():
    command = ["/usr/bin/ssh", "-F", "/dev/null", "-T"]
    options = ["BatchMode=yes", "IdentitiesOnly=yes", "IdentityAgent=none",
               "IdentityFile=none", "ForwardAgent=no", "StrictHostKeyChecking=yes",
               "HostKeyAlgorithms=ssh-ed25519", "UserKnownHostsFile=" + str(STATE / "known_hosts"),
               "ServerAliveInterval=30", "ServerAliveCountMax=3", "ExitOnForwardFailure=yes"]
    for option in options:
        command.extend(["-o", option])
    command.extend(["-R", "80:127.0.0.1:18765", "nokey@localhost.run", "--",
                    "--inject-http-proxy-headers"])
    with (STATE / "ssh-headers.log").open("wb") as log:
        proc = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=log,
                                stderr=subprocess.STDOUT, start_new_session=True)
    private_write(STATE / "ssh.pid", str(proc.pid) + "\n")
    return proc


def monitor(interface):
    server = address = host = verified = None
    child = None
    check_after = reconnect_after = 0
    while True:
        now = time.monotonic()
        if child:
            child.poll()
        if now >= reconnect_after:
            if not tunnel_running():
                child = reconnect()
            reconnect_after = now + 15
        candidate = assigned_host((STATE / "ssh-headers.log").read_text(errors="replace"))
        if candidate != host or now >= check_after:
            host = candidate
            verified = None
            if server:
                server.target = None
            if host and login_available(host):
                publish(STATE, host)
                verified = host
            check_after = now + (60 if verified else 5)
        current = wifi_address(interface)
        if current != address:
            if server:
                server.shutdown()
                server.server_close()
                server = None
            address = None
            if current:
                try:
                    server = ThreadingHTTPServer((current, PORT), Bookmark)
                except OSError as exc:
                    print(f"Wi-Fi bookmark unavailable: {exc}", flush=True)
                else:
                    server.target = verified
                    Thread(target=server.serve_forever, daemon=True).start()
                    address = current
        if server:
            server.target = verified
        time.sleep(2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--interface", required=True, help="Mac Wi-Fi interface, e.g. en0")
    args = parser.parse_args()
    with (STATE / "bookmark.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        monitor(args.interface)
