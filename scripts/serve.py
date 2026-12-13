"""Servidor estático de desenvolvimento (multi-thread, para os testes e capturas)."""
import functools
import http.server
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
DIR = sys.argv[2] if len(sys.argv) > 2 else '.'

Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIR)


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


with Server(('127.0.0.1', PORT), Handler) as httpd:
    print(f'a servir {DIR} em http://127.0.0.1:{PORT}', flush=True)
    httpd.serve_forever()
