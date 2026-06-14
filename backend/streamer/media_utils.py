import json
import os
import re
import subprocess

VIDEO_EXTENSIONS = {'.mp4', '.mkv', '.mov', '.avi', '.webm', '.m4v'}

LANGUAGES = [
    'Telugu', 'Hindi', 'Tamil', 'Kannada', 'Malayalam', 'English',
    'Bengali', 'Punjabi', 'Marathi', 'Gujarati', 'Urdu', 'Korean', 'Japanese',
]

# Tokens that indicate "junk" release metadata rather than the movie title.
JUNK_KEYWORDS = [
    'HDRip', 'WEBRip', 'WEB-DL', 'WEBDL', 'BluRay', 'BRRip', 'BDRip', 'DVDRip',
    'HDTV', 'CAMRip', 'PreDVD', 'PDVD', 'HQ', 'HC',
    'x264', 'x265', 'H264', 'H265', 'HEVC', 'AVC', 'XviD',
    'AAC', 'AC3', 'DDP5\\.1', 'DD5\\.1', '10bit', '7\\.1',
    'ESub', 'ESubs', 'MSub', 'MSubs', 'Subs',
    '\\d{3,4}p', '4K', '2160p',
    '\\d+(\\.\\d+)?(MB|GB)',
] + LANGUAGES

_JUNK_PATTERN = re.compile(r'\b(' + '|'.join(JUNK_KEYWORDS) + r')\b', re.IGNORECASE)
_YEAR_PATTERN = re.compile(r'(19|20)\d{2}')
_LANGUAGE_PATTERN = re.compile(r'\b(' + '|'.join(LANGUAGES) + r')\b', re.IGNORECASE)
_SERIES_PATTERN = re.compile(r'\bS\d{1,2}E\d{1,2}\b|\bSeason\s*\d+\b|\bEpisode\s*\d+\b', re.IGNORECASE)


def detect_media_type(filename: str) -> str:
    """Classify a filename as 'series' if it looks like a TV episode, else 'movie'."""
    return 'series' if _SERIES_PATTERN.search(filename) else 'movie'


def srt_to_vtt(srt_content: str) -> str:
    """Convert SRT subtitle text to WebVTT by fixing the timestamp separator and header."""
    body = re.sub(r'(\d{2}:\d{2}:\d{2}),(\d{3})', r'\1.\2', srt_content)
    return 'WEBVTT\n\n' + body.strip() + '\n'


def parse_title(filename: str) -> dict:
    """Derive a clean display title, release year, and language from a raw filename."""
    name = filename

    year_match = _YEAR_PATTERN.search(name)
    year = int(year_match.group(0)) if year_match else None

    lang_match = _LANGUAGE_PATTERN.search(name)
    language = lang_match.group(0).title() if lang_match else None

    # Normalize separators to spaces for easier tokenizing.
    normalized = re.sub(r'[._]', ' ', name)

    # The clean title is everything before the first junk token, year, or
    # bracket/parenthesis marker.
    cutoff = len(normalized)

    junk_match = _JUNK_PATTERN.search(normalized)
    if junk_match:
        cutoff = min(cutoff, junk_match.start())

    if year_match:
        year_in_normalized = _YEAR_PATTERN.search(normalized)
        if year_in_normalized:
            cutoff = min(cutoff, year_in_normalized.start())

    bracket_match = re.search(r'[\[\(]', normalized)
    if bracket_match:
        cutoff = min(cutoff, bracket_match.start())

    clean = normalized[:cutoff]
    # Strip leftover separators/whitespace.
    clean = re.sub(r'[-_.\s]+$', '', clean).strip(' -_.')
    clean = re.sub(r'\s+', ' ', clean)

    if not clean:
        clean = normalized.strip()

    return {'title': clean, 'year': year, 'language': language}


def quality_label(width: int | None, height: int | None) -> str:
    if not height:
        return 'SD'
    if height >= 2000:
        return '4K'
    if height >= 1000:
        return '1080p'
    if height >= 700:
        return '720p'
    if height >= 460:
        return '480p'
    return 'SD'


def probe_video(path: str) -> dict:
    """Run ffprobe and return duration (seconds) and resolution, or zeros on failure."""
    try:
        result = subprocess.run(
            [
                'ffprobe', '-v', 'error',
                '-select_streams', 'v:0',
                '-show_entries', 'stream=width,height',
                '-show_entries', 'format=duration',
                '-of', 'json',
                path,
            ],
            capture_output=True, text=True, timeout=30, check=True,
        )
        data = json.loads(result.stdout)
        streams = data.get('streams', [])
        fmt = data.get('format', {})
        width = streams[0].get('width') if streams else None
        height = streams[0].get('height') if streams else None
        duration = float(fmt.get('duration', 0) or 0)
        return {'duration': duration, 'width': width, 'height': height}
    except (subprocess.SubprocessError, json.JSONDecodeError, ValueError, OSError):
        return {'duration': 0, 'width': None, 'height': None}


def _capture_frame(video_path: str, output_path: str, timestamp: float) -> bool:
    try:
        subprocess.run(
            [
                'ffmpeg', '-y',
                '-ss', str(timestamp),
                '-i', video_path,
                '-frames:v', '1',
                '-vf', 'scale=480:-1',
                output_path,
            ],
            capture_output=True, timeout=60, check=True,
        )
        return os.path.exists(output_path)
    except (subprocess.SubprocessError, OSError):
        return False


def _frame_score(image_path: str) -> float:
    """Higher is better: favors frames with more visual detail (avoids near-black/blank frames)."""
    try:
        from PIL import Image, ImageStat
        with Image.open(image_path) as img:
            stat = ImageStat.Stat(img.convert('L'))
            return stat.stddev[0]
    except Exception:
        return 0.0


def generate_thumbnail(video_path: str, output_path: str, duration: float) -> bool:
    """Capture frames at 10/50/90% of the duration and keep the most detailed one as the thumbnail."""
    if not duration:
        return _capture_frame(video_path, output_path, 1)

    candidates = [duration * 0.1, duration * 0.5, duration * 0.9]
    best_path = None
    best_score = -1.0

    for index, timestamp in enumerate(candidates):
        candidate_path = f'{output_path}.candidate{index}.jpg'
        if _capture_frame(video_path, candidate_path, timestamp):
            score = _frame_score(candidate_path)
            if score > best_score:
                if best_path and os.path.exists(best_path):
                    os.remove(best_path)
                best_score = score
                best_path = candidate_path
            else:
                os.remove(candidate_path)

    if not best_path:
        return False

    os.replace(best_path, output_path)
    return True
