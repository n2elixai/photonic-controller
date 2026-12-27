"""Local test server: python3 serve.py 8768. Like http.server, but does not drop requests that arrive together."""
import http.server, os, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.json': 'application/json'}
    def end_headers(self): self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    def log_message(self, *a): pass
class S(http.server.ThreadingHTTPServer): request_queue_size = 256
S(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
