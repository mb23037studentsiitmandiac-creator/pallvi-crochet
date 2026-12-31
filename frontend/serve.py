#!/usr/bin/env python3
import http.server
import os

PORT = 8000
ROOT = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def translate_path(self, path):
        # Strip query/hash
        path = path.split('?', 1)[0].split('#', 1)[0]
        rel = path.lstrip('/')
        fpath = os.path.join(ROOT, rel)

        # If the exact file exists → serve it
        if os.path.isfile(fpath):
            return fpath

        # If it's a directory with index.html → serve that
        if os.path.isdir(fpath):
            idx = os.path.join(fpath, 'index.html')
            if os.path.isfile(idx):
                return idx

        # If /admin → admin.html
        if not os.path.isfile(fpath) and os.path.isfile(fpath + '.html'):
            return fpath + '.html'

        return fpath

if __name__ == '__main__':
    with http.server.ThreadingHTTPServer(('0.0.0.0', PORT), Handler) as httpd:
        print(f"✅ Serving {ROOT}")
        print(f"🌐 Open http://localhost:{PORT} in Chrome")
        print("🛑 Press Ctrl+C to stop\n")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")
