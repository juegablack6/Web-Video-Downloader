import json
import queue
import re
import shutil
import struct
import subprocess
import sys
import threading
import time
from pathlib import Path
from urllib.parse import urlparse


MAX_MESSAGE_SIZE = 1024 * 1024


def read_message():
    header = sys.stdin.buffer.read(4)
    if len(header) != 4:
        raise ValueError("No se recibió una solicitud completa.")
    size = struct.unpack("<I", header)[0]
    if size > MAX_MESSAGE_SIZE:
        raise ValueError("La solicitud excede el tamaño permitido.")
    payload = sys.stdin.buffer.read(size)
    if len(payload) != size:
        raise ValueError("La solicitud está incompleta.")
    return json.loads(payload.decode("utf-8"))


def write_message(message):
    payload = json.dumps(message).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("<I", len(payload)))
    sys.stdout.buffer.write(payload)
    sys.stdout.buffer.flush()


def check_installation():
    executable = shutil.which("yt-dlp")
    if not executable:
        return {
            "ok": True,
            "available": False,
            "message": "El auxiliar está conectado, pero yt-dlp no está en PATH.",
        }
    if not shutil.which("ffmpeg"):
        return {"ok": True, "available": False, "message": "Falta FFmpeg en PATH."}
    return {"ok": True, "available": True, "message": "yt-dlp está listo."}


def normalize_subfolder(value):
    if not isinstance(value, str) or len(value) > 240:
        raise ValueError("La subcarpeta no es válida.")
    if re.match(r"^(?:[a-z]:|[\\/])", value, re.IGNORECASE) or re.search(
        r'[\x00-\x1f<>:"|?*]', value
    ):
        raise ValueError("Indica una subcarpeta relativa dentro de Descargas.")
    parts = [part for part in re.split(r"[/\\]+", value.strip()) if part]
    if any(part in (".", "..") for part in parts):
        raise ValueError("La ruta no puede contener segmentos . o ..")
    return parts


def download(url, page_url, user_agent, title, download_subfolder, download_folder=""):
    if not isinstance(url, str) or len(url) > 8192:
        raise ValueError("La URL no es válida o excede el tamaño permitido.")
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Solo se aceptan URLs HTTP o HTTPS.")

    executable = shutil.which("yt-dlp")
    if not executable:
        raise FileNotFoundError("No se encontró yt-dlp en PATH.")

    output_directory = Path.home() / "Downloads"
    output_directory = output_directory.joinpath(*normalize_subfolder(download_subfolder))
    if download_folder:
        output_directory = Path(download_folder)
        if not output_directory.is_absolute() or not output_directory.is_dir():
            raise ValueError("La carpeta elegida ya no existe.")
    safe_title = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", str(title or "video"))
    safe_title = re.sub(r"\s+", " ", safe_title).strip(" .")[:180] or "video"
    arguments = [
        executable,
        "--no-playlist",
        "--newline",
        "--progress",
        "--paths",
        str(output_directory),
        "--output",
        f"{safe_title}.%(ext)s",
        "--merge-output-format",
        "mp4",
        "--remux-video",
        "mp4",
    ]
    if isinstance(page_url, str) and len(page_url) <= 8192:
        page = urlparse(page_url)
        if page.scheme in ("http", "https") and page.netloc:
            arguments.extend(["--referer", page_url])
    if isinstance(user_agent, str) and 1 <= len(user_agent) <= 512 and "\n" not in user_agent:
        arguments.extend(["--user-agent", user_agent])
    arguments.append(url)

    output_directory.mkdir(parents=True, exist_ok=True)
    try:
        process = subprocess.Popen(
            arguments,
            stdout=subprocess.PIPE,
            stdin=subprocess.DEVNULL,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        lines = queue.Queue()

        def read_output():
            try:
                for output_line in process.stdout:
                    lines.put(output_line)
            finally:
                lines.put(None)

        threading.Thread(target=read_output, daemon=True).start()
        deadline = time.monotonic() + 12 * 60 * 60
        last_error = ""
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise subprocess.TimeoutExpired(arguments, 12 * 60 * 60)
            try:
                line = lines.get(timeout=remaining)
            except queue.Empty as error:
                raise subprocess.TimeoutExpired(arguments, 12 * 60 * 60) from error
            if line is None:
                break
            if line.startswith("ERROR"):
                last_error = line.strip()
            match = re.search(r"\[download\]\s+(\d+(?:\.\d+)?)%", line)
            if match:
                write_message({"progress": min(99, int(float(match.group(1))))})
        return_code = process.wait(timeout=max(0, deadline - time.monotonic()))
    except subprocess.TimeoutExpired as error:
        process.kill()
        process.wait()
        raise RuntimeError("La descarga con yt-dlp superó el límite de 12 horas.") from error
    if return_code:
        raise RuntimeError(last_error or f"yt-dlp terminó con código {return_code}.")
    return "Descarga completada en la carpeta Descargas."


def choose_folder():
    import tkinter
    from tkinter import filedialog

    window = tkinter.Tk()
    window.withdraw()
    window.attributes("-topmost", True)
    folder = filedialog.askdirectory(parent=window, title="Carpeta para tus videos")
    window.destroy()
    return folder or ""


def make_preview(url, page_url, user_agent, want):
    import base64

    if not isinstance(url, str) or urlparse(url).scheme not in ("http", "https"):
        raise ValueError("Solo se aceptan URLs HTTP o HTTPS.")
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise FileNotFoundError("No se encontró FFmpeg en PATH.")

    options = ["-protocol_whitelist", "http,https,tcp,tls,crypto",
               "-probesize", "1000000", "-analyzeduration", "1000000"]
    if user_agent and not re.search(r"[\r\n]", user_agent):
        options += ["-user_agent", user_agent]
    if page_url and not re.search(r"[\r\n]", page_url):
        options += ["-headers", f"Referer: {page_url}\r\n"]

    if want == "gif":
        mime = "image/gif"
        output = ["-t", "1.5", "-an", "-vf", "fps=5,scale=140:-2:flags=fast_bilinear", "-f", "gif"]
    else:
        mime = "image/jpeg"
        output = ["-frames:v", "1", "-vf", "scale=240:-2", "-f", "image2pipe", "-c:v", "mjpeg"]

    for start in ("1", "0"):
        command = [ffmpeg, "-v", "error", *options, "-ss", start, "-i", url, *output, "pipe:1"]
        try:
            data = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True,
                                  timeout=20).stdout
        except subprocess.TimeoutExpired:
            break
        if 0 < len(data) < 600_000:
            encoded = base64.b64encode(data).decode("ascii")
            return {"ok": True, "data": f"data:{mime};base64,{encoded}"}
    raise RuntimeError("FFmpeg no pudo generar la vista previa.")


def main():
    try:
        message = read_message()
        if message.get("action") == "check":
            response = check_installation()
        elif message.get("action") == "choose_folder":
            response = {"ok": True, "folder": choose_folder()}
        elif message.get("action") == "preview":
            response = make_preview(message.get("url", ""), message.get("pageUrl", ""),
                                    message.get("userAgent", ""),
                                    message.get("want", "image"))
        elif message.get("action") == "download":
            response = {
                "ok": True,
                "message": download(
                    message.get("url", ""),
                    message.get("pageUrl", ""),
                    message.get("userAgent", ""),
                    message.get("title", ""),
                    message.get("downloadSubfolder", ""),
                    message.get("downloadFolder", ""),
                ),
            }
        else:
            raise ValueError("Acción no compatible.")
    except Exception as error:
        response = {"ok": False, "error": str(error)}
    write_message(response)


if __name__ == "__main__":
    main()
