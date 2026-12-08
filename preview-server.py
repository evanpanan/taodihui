"""Local static preview with single-range requests for native video seeking."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import os
from urllib.parse import unquote, urlsplit


class PreviewHandler(SimpleHTTPRequestHandler):
    def list_directory(self, path):
        self.send_error(403, "Directory listing forbidden")
        return None

    def send_head(self):
        self.byte_range = None
        requested = unquote(urlsplit(self.path).path).replace("\\", "/")
        if any(part.startswith(".") for part in requested.split("/") if part):
            self.send_error(403, "Hidden paths forbidden")
            return None
        root = Path(self.directory).resolve()
        try:
            path = Path(self.translate_path(self.path)).resolve()
            path.relative_to(root)
            # Also reject aliases resolving to hidden files/directories.
            if any(part.startswith(".") for part in path.relative_to(root).parts):
                raise ValueError("Hidden target")
            if path.is_dir():
                for name in ("index.html", "index.htm"):
                    entry = path / name
                    if entry.exists():
                        target = entry.resolve()
                        target.relative_to(root)
                        if any(part.startswith(".") for part in target.relative_to(root).parts):
                            raise ValueError("Hidden index target")
                        break
        except (ValueError, OSError, RuntimeError):
            self.send_error(403, "Path forbidden")
            return None
        header = self.headers.get("Range", "")
        if not header or not path.is_file() or self.headers.get("If-Range"):
            return super().send_head()
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", header.strip())
        if not match or not any(match.groups()):
            return super().send_head()
        try:
            source = path.open("rb")
        except OSError:
            self.send_error(404, "File not found")
            return None
        size = path.stat().st_size
        first, last = match.groups()
        if first:
            start = int(first)
            end = min(int(last), size - 1) if last else size - 1
        else:
            start, end = max(0, size - int(last)), size - 1
        if start > end or start >= size:
            source.close()
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        self.byte_range = (start, end)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Last-Modified", self.date_time_string(path.stat().st_mtime))
        self.end_headers()
        source.seek(start)
        return source

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def copyfile(self, source, outputfile):
        if self.byte_range is None:
            return super().copyfile(source, outputfile)
        remaining = self.byte_range[1] - self.byte_range[0] + 1
        while remaining:
            chunk = source.read(min(65536, remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    handler = partial(PreviewHandler, directory=str(root))
    host = os.environ.get("PREVIEW_HOST", "127.0.0.1")
    server = ThreadingHTTPServer((host, 8081), handler)
    print("Preview: http://localhost:8081/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
