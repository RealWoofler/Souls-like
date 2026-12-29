"""Maly lokalny serwer gry. Uruchom: python server.py [--open]"""
import functools
import hashlib
import http.server
import os
import socket
import sys
import urllib.request
import webbrowser

PORT = 5173
ROOT = os.path.dirname(os.path.abspath(__file__))
# skrot sciezki folderu: po nim drugi serwer poznaje, czy na porcie dziala juz ta sama gra
MARK = hashlib.sha256(os.path.normcase(ROOT).encode()).hexdigest()[:12]


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows potrafi miec w rejestrze zly typ dla .js, a moduly ES tego nie wybaczaja
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Gra", MARK)
        super().end_headers()

    def log_message(self, fmt, *args):
        if len(args) > 1 and str(args[1]).startswith(("4", "5")):
            super().log_message(fmt, *args)


class Server(http.server.ThreadingHTTPServer):
    # Windows pozwala dwom programom zajac ten sam port, jesli poprosza o SO_REUSEADDR (domyslne w Pythonie)
    allow_reuse_address = os.name != "nt"
    request_queue_size = 256  # gra pobiera ponad 150 plikow naraz, a domyslne 5 potrafi odrzucic polaczenia

    def server_bind(self):
        if os.name == "nt":
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def busy(url, port, show):
    """Port jest zajety: mowi, przez co, i otwiera gre, jesli to ona tam dziala. Zwraca kod wyjscia."""
    mark, page = None, b""
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(url, timeout=3) as r:
            mark, page = r.headers.get("X-Gra"), r.read(4000)
    except (OSError, ValueError):
        pass
    if mark == MARK:
        print(f"Gra juz dziala w innym oknie: {url}")
    elif mark is None and any(f"<title>{t}".encode() in page for t in ("CAPITAL SIN", "Siedem Kaźni")):  # druga nazwa jest sprzed 29.12.2026
        print(f"Port {port} jest zajety: dziala na nim gra ze starszego serwera, moze z innego folderu: {url}")
    elif mark:
        print(f"Port {port} jest zajety: dziala na nim gra z INNEGO folderu. Zamknij tamto okno i uruchom jeszcze raz.")
        return 1
    else:
        print(f"Port {port} jest zajety przez inny program. Zamknij go i uruchom jeszcze raz.")
        return 1
    if show:
        webbrowser.open(url)
    return 0


def main(port=PORT, show=False):
    url = f"http://localhost:{port}"
    try:
        srv = Server(("127.0.0.1", port), functools.partial(Handler, directory=ROOT))
    except OSError:
        return busy(url, port, show)
    with srv:
        print(f"Gra dziala: {url}  (Ctrl+C konczy)", flush=True)
        if show:
            webbrowser.open(url)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(main(show="--open" in sys.argv))
