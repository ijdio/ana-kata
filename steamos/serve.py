#!/usr/bin/env python3
"""Tiny localhost server for the Ana Kata build: static files, plus POST /report (optional),
which appends the JSON body as one line to the file given as the second argument.
Prints the chosen port on the first line of stdout. usage: serve.py <web dir> [report file]"""
import http.server, socketserver, sys, functools

web = sys.argv[1]
report_path = sys.argv[2] if len(sys.argv) > 2 else None

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def do_POST(self):
        if self.path.split('?')[0].endswith('/report') and report_path:
            n = min(int(self.headers.get('content-length', 0)), 1 << 20)
            body = self.rfile.read(n).decode('utf-8', 'replace').replace('\n', ' ')
            with open(report_path, 'a') as f:
                f.write(body + '\n')
            self.send_response(204)
        else:
            self.send_response(404)
        self.end_headers()

Handler.extensions_map['.js'] = 'text/javascript'
socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Handler, directory=web)) as srv:
    print(srv.server_address[1], flush=True)
    srv.serve_forever()
