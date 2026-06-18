import io
import mimetypes
import os
import re
import shutil
import threading
import uuid
from django.conf import settings
from django.db import close_old_connections
from django.core.management import call_command
from django.http import StreamingHttpResponse, HttpResponseNotFound
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from .media_utils import (
    VIDEO_EXTENSIONS,
    browser_ready_path,
    detect_media_type,
    ensure_browser_ready_copy,
    generate_thumbnail,
    needs_browser_ready_copy,
    parse_title,
    probe_video,
    quality_label,
    srt_to_vtt,
)
from .models import Favorite, Subtitle, Video, WatchLater, WatchProgress

CHUNK_SIZE = 65536  # 64KB

SORT_FIELDS = {
    'recent': '-added_at',
    'name': 'title',
    'size': '-file_size_bytes',
    'duration': '-duration_seconds',
}


def _check_browser_ready(video):
    full_path = os.path.join(settings.LOCAL_MEDIA_DIR, video.file_path)
    if not needs_browser_ready_copy(full_path):
        return True
    bp = browser_ready_path(full_path)
    return os.path.exists(bp) and os.path.getsize(bp) > 0


def _serialize_video(video, progress_map, favorite_ids, watch_later_ids=frozenset()):
    progress = progress_map.get(video.id)
    return {
        'id': video.id,
        'title': video.title,
        'original_filename': video.original_filename,
        'description': video.description,
        'thumbnail_url': video.thumbnail_url,
        'file_size_bytes': video.file_size_bytes,
        'duration_seconds': video.duration_seconds,
        'width': video.width,
        'height': video.height,
        'quality': video.quality,
        'year': video.year,
        'language': video.language,
        'media_type': video.media_type,
        'folder': os.path.dirname(video.file_path),
        'added_at': video.added_at.isoformat(),
        'is_favorite': video.id in favorite_ids,
        'is_watch_later': video.id in watch_later_ids,
        'is_hidden': video.is_hidden,
        'is_browser_ready': _check_browser_ready(video),
        'subtitles': [
            {
                'id': subtitle.id,
                'language': subtitle.language,
                'url': f'{settings.MEDIA_URL}subtitles/{subtitle.file_path}',
            }
            for subtitle in video.subtitles.all()
        ],
        'progress_seconds': progress.last_position_seconds if progress else 0,
        'is_finished': progress.is_finished if progress else False,
        'updated_at': progress.updated_at.isoformat() if progress else None,
    }

@api_view(['GET'])
@permission_classes([AllowAny])
def list_videos(request):
    from django.contrib.auth.models import User
    user, _ = User.objects.get_or_create(username='local_dev')
    videos = Video.objects.all()

    search = request.query_params.get('search', '').strip()
    if search:
        videos = videos.filter(title__icontains=search)

    year = request.query_params.get('year', '').strip()
    if year:
        videos = videos.filter(year=year)

    language = request.query_params.get('language', '').strip()
    if language:
        videos = videos.filter(language__iexact=language)

    progress_map = {p.video_id: p for p in WatchProgress.objects.filter(user=user)}
    favorite_ids = set(Favorite.objects.filter(user=user).values_list('video_id', flat=True))
    watch_later_ids = set(WatchLater.objects.filter(user=user).values_list('video_id', flat=True))

    category = request.query_params.get('category', '').strip().lower()
    if category == 'movies':
        videos = videos.filter(media_type='movie')
    elif category == 'series':
        videos = videos.filter(media_type='series')
    elif category == 'telugu':
        videos = videos.filter(language__iexact='Telugu')
    elif category == 'english':
        videos = videos.filter(language__iexact='English')
    elif category == 'favorites':
        videos = videos.filter(id__in=favorite_ids)
    elif category == 'watchlist':
        videos = videos.filter(id__in=watch_later_ids)
    elif category == 'continue':
        continue_ids = [
            video_id for video_id, progress in progress_map.items()
            if progress.last_position_seconds > 0 and not progress.is_finished
        ]
        videos = videos.filter(id__in=continue_ids)

    if category == 'hidden':
        videos = videos.filter(is_hidden=True)
    else:
        videos = videos.filter(is_hidden=False)

    sort = request.query_params.get('sort', 'recent').strip().lower()
    videos = videos.order_by(SORT_FIELDS.get(sort, SORT_FIELDS['recent']))

    return Response([
        _serialize_video(video, progress_map, favorite_ids, watch_later_ids)
        for video in videos
        if os.path.exists(os.path.join(settings.LOCAL_MEDIA_DIR, video.file_path))
    ])

@api_view(['GET'])
@permission_classes([AllowAny])
def video_detail(request, video_id):
    from django.contrib.auth.models import User
    user, _ = User.objects.get_or_create(username='local_dev')
    video = get_object_or_404(Video, id=video_id)
    progress_map = {p.video_id: p for p in WatchProgress.objects.filter(user=user, video=video)}
    favorite_ids = set(Favorite.objects.filter(user=user, video=video).values_list('video_id', flat=True))
    watch_later_ids = set(WatchLater.objects.filter(user=user, video=video).values_list('video_id', flat=True))
    return Response(_serialize_video(video, progress_map, favorite_ids, watch_later_ids))

@api_view(['POST'])
@permission_classes([AllowAny])
def toggle_favorite(request, video_id):
    from django.contrib.auth.models import User
    user, _ = User.objects.get_or_create(username='local_dev')
    video = get_object_or_404(Video, id=video_id)
    favorite = Favorite.objects.filter(user=user, video=video).first()
    if favorite:
        favorite.delete()
        return Response({'is_favorite': False})
    Favorite.objects.create(user=user, video=video)
    return Response({'is_favorite': True})

@api_view(['POST'])
@permission_classes([AllowAny])
def toggle_watch_later(request, video_id):
    from django.contrib.auth.models import User
    user, _ = User.objects.get_or_create(username='local_dev')
    video = get_object_or_404(Video, id=video_id)
    entry = WatchLater.objects.filter(user=user, video=video).first()
    if entry:
        entry.delete()
        return Response({'is_watch_later': False})
    WatchLater.objects.create(user=user, video=video)
    return Response({'is_watch_later': True})

@api_view(['POST'])
@permission_classes([AllowAny])
def toggle_hidden(request, video_id):
    video = get_object_or_404(Video, id=video_id)
    video.is_hidden = not video.is_hidden
    video.save(update_fields=['is_hidden'])
    return Response({'is_hidden': video.is_hidden})

@api_view(['POST'])
@permission_classes([AllowAny])
def upload_subtitle(request, video_id):
    video = get_object_or_404(Video, id=video_id)
    uploaded_file = request.FILES.get('file')
    if not uploaded_file:
        return Response({'error': 'No file provided.'}, status=400)

    ext = os.path.splitext(uploaded_file.name)[1].lower()
    if ext not in ('.srt', '.vtt'):
        return Response({'error': 'Unsupported subtitle format. Use .srt or .vtt.'}, status=400)

    language = request.data.get('language', '').strip() or 'Unknown'

    content = uploaded_file.read().decode('utf-8', errors='ignore')
    if ext == '.srt':
        content = srt_to_vtt(content)

    subtitles_dir = os.path.join(settings.MEDIA_ROOT, 'subtitles')
    os.makedirs(subtitles_dir, exist_ok=True)
    filename = f'{video_id}_{uuid.uuid4().hex[:8]}.vtt'
    with open(os.path.join(subtitles_dir, filename), 'w', encoding='utf-8') as out_file:
        out_file.write(content)

    subtitle = Subtitle.objects.create(video=video, language=language, file_path=filename)
    return Response({
        'id': subtitle.id,
        'language': subtitle.language,
        'url': f'{settings.MEDIA_URL}subtitles/{filename}',
    }, status=201)

@api_view(['DELETE'])
@permission_classes([AllowAny])
def delete_subtitle(request, subtitle_id):
    subtitle = get_object_or_404(Subtitle, id=subtitle_id)
    full_path = os.path.join(settings.MEDIA_ROOT, 'subtitles', subtitle.file_path)
    if os.path.exists(full_path):
        os.remove(full_path)
    subtitle.delete()
    return Response({'status': 'deleted'})

@api_view(['GET'])
@permission_classes([AllowAny])
def storage_stats(request):
    total, used, free = shutil.disk_usage(settings.LOCAL_MEDIA_DIR)
    video_count = Video.objects.count()
    library_bytes = sum(Video.objects.values_list('file_size_bytes', flat=True))
    return Response({
        'disk_total_bytes': total,
        'disk_used_bytes': used,
        'disk_free_bytes': free,
        'library_bytes': library_bytes,
        'video_count': video_count,
    })


def _unique_destination(filename):
    media_dir = settings.LOCAL_MEDIA_DIR
    os.makedirs(media_dir, exist_ok=True)

    base, extension = os.path.splitext(filename)
    destination = os.path.join(media_dir, filename)
    counter = 1
    while os.path.exists(destination):
        filename = f'{base} ({counter}){extension}'
        destination = os.path.join(media_dir, filename)
        counter += 1

    return filename, destination


def _create_video_record(filename, destination, prepare_browser=True):
    if prepare_browser:
        destination = ensure_browser_ready_copy(destination)
        filename = os.path.basename(destination)
    filename = os.path.basename(destination)
    name_without_ext = os.path.splitext(filename)[0]
    if name_without_ext.endswith('.browser'):
        name_without_ext = name_without_ext[:-8]
    parsed = parse_title(name_without_ext)
    probe = probe_video(destination)
    file_size = os.path.getsize(destination)

    duplicates = list(
        Video.objects.filter(file_size_bytes=file_size)
        .exclude(file_path=filename)
        .values('id', 'title', 'file_path')
    )

    video = Video.objects.create(
        title=parsed['title'] or name_without_ext,
        original_filename=filename,
        file_path=filename,
        file_size_bytes=file_size,
        duration_seconds=probe['duration'],
        width=probe['width'],
        height=probe['height'],
        quality=quality_label(probe['width'], probe['height']),
        year=parsed['year'],
        language=parsed['language'] or '',
        media_type=detect_media_type(name_without_ext),
    )

    thumbnail_dir = os.path.join(settings.MEDIA_ROOT, 'thumbnails')
    os.makedirs(thumbnail_dir, exist_ok=True)
    thumbnail_path = os.path.join(thumbnail_dir, f'{video.id}.jpg')
    if generate_thumbnail(destination, thumbnail_path, probe['duration']):
        video.thumbnail_url = f'{settings.MEDIA_URL}thumbnails/{video.id}.jpg'
        video.save(update_fields=['thumbnail_url'])

    return video, duplicates


def _prepare_browser_copy_in_background(video_id, source_path):
    def worker():
        close_old_connections()
        try:
            ready_path = ensure_browser_ready_copy(source_path)
            if ready_path == source_path:
                return

            video = Video.objects.get(id=video_id)
            filename = os.path.basename(ready_path)
            name_without_ext = os.path.splitext(filename)[0]
            if name_without_ext.endswith('.browser'):
                name_without_ext = name_without_ext[:-8]
            parsed = parse_title(name_without_ext)
            probe = probe_video(ready_path)

            video.title = parsed['title'] or name_without_ext
            video.original_filename = filename
            video.file_path = os.path.relpath(ready_path, settings.LOCAL_MEDIA_DIR)
            video.file_size_bytes = os.path.getsize(ready_path)
            video.duration_seconds = probe['duration']
            video.width = probe['width']
            video.height = probe['height']
            video.quality = quality_label(probe['width'], probe['height'])
            video.year = parsed['year']
            video.language = parsed['language'] or ''
            video.media_type = detect_media_type(name_without_ext)

            thumbnail_dir = os.path.join(settings.MEDIA_ROOT, 'thumbnails')
            os.makedirs(thumbnail_dir, exist_ok=True)
            thumbnail_path = os.path.join(thumbnail_dir, f'{video.id}.jpg')
            if generate_thumbnail(ready_path, thumbnail_path, probe['duration']):
                video.thumbnail_url = f'{settings.MEDIA_URL}thumbnails/{video.id}.jpg'

            video.save()
        finally:
            close_old_connections()

    threading.Thread(target=worker, daemon=True).start()


@api_view(['POST'])
@permission_classes([AllowAny])
def upload_video(request):
    uploaded_file = request.FILES.get('file')
    if not uploaded_file:
        return Response({'error': 'No file provided.'}, status=400)

    ext = os.path.splitext(uploaded_file.name)[1].lower()
    if ext not in VIDEO_EXTENSIONS:
        return Response({'error': f'Unsupported file type: {ext}'}, status=400)

    filename, destination = _unique_destination(uploaded_file.name)

    with open(destination, 'wb') as out_file:
        for chunk in uploaded_file.chunks():
            out_file.write(chunk)

    video, duplicates = _create_video_record(filename, destination, prepare_browser=False)
    _prepare_browser_copy_in_background(video.id, destination)

    return Response({
        'video': _serialize_video(video, {}, set()),
        'duplicates': duplicates,
    }, status=201)


@api_view(['POST'])
@permission_classes([AllowAny])
def upload_video_chunk(request):
    uploaded_file = request.FILES.get('file')
    if not uploaded_file:
        return Response({'error': 'No chunk provided.'}, status=400)

    original_name = request.data.get('filename', '').strip()
    upload_id = request.data.get('upload_id', '').strip()
    try:
        chunk_index = int(request.data.get('chunk_index', -1))
        total_chunks = int(request.data.get('total_chunks', 0))
        chunk_start = int(request.data.get('chunk_start', 0))
    except (TypeError, ValueError):
        return Response({'error': 'Invalid chunk metadata.'}, status=400)

    if not original_name or not upload_id or chunk_index < 0 or total_chunks <= 0 or chunk_start < 0:
        return Response({'error': 'Missing chunk metadata.'}, status=400)

    ext = os.path.splitext(original_name)[1].lower()
    if ext not in VIDEO_EXTENSIONS:
        return Response({'error': f'Unsupported file type: {ext}'}, status=400)

    safe_upload_id = re.sub(r'[^a-zA-Z0-9_-]', '', upload_id)
    if not safe_upload_id:
        return Response({'error': 'Invalid upload id.'}, status=400)

    chunks_dir = os.path.join(settings.MEDIA_ROOT, 'upload_chunks', safe_upload_id)
    os.makedirs(chunks_dir, exist_ok=True)
    upload_path = os.path.join(chunks_dir, 'uploading.bin')
    marker_path = os.path.join(chunks_dir, f'{chunk_index:08d}.done')

    mode = 'r+b' if os.path.exists(upload_path) else 'wb'
    with open(upload_path, mode) as out_file:
        out_file.seek(chunk_start)
        for chunk in uploaded_file.chunks():
            out_file.write(chunk)

    with open(marker_path, 'w', encoding='utf-8') as marker_file:
        marker_file.write(str(uploaded_file.size))

    present_chunks = [name for name in os.listdir(chunks_dir) if name.endswith('.done')]
    if len(present_chunks) < total_chunks:
        return Response({'received': chunk_index, 'complete': False})

    filename, destination = _unique_destination(os.path.basename(original_name))
    try:
        for index in range(total_chunks):
            if not os.path.exists(os.path.join(chunks_dir, f'{index:08d}.done')):
                return Response({'error': f'Missing chunk {index}.'}, status=400)
        os.replace(upload_path, destination)
    except Exception:
        if os.path.exists(destination):
            os.remove(destination)
        raise
    finally:
        shutil.rmtree(chunks_dir, ignore_errors=True)

    video, duplicates = _create_video_record(filename, destination, prepare_browser=False)
    _prepare_browser_copy_in_background(video.id, destination)
    return Response({
        'complete': True,
        'video': _serialize_video(video, {}, set()),
        'duplicates': duplicates,
    }, status=201)

@api_view(['DELETE'])
@permission_classes([AllowAny])
def delete_video(request, video_id):
    video = get_object_or_404(Video, id=video_id)

    full_path = os.path.join(settings.LOCAL_MEDIA_DIR, video.file_path)
    if os.path.exists(full_path):
        os.remove(full_path)

    thumbnail_path = os.path.join(settings.MEDIA_ROOT, 'thumbnails', f'{video.id}.jpg')
    if os.path.exists(thumbnail_path):
        os.remove(thumbnail_path)

    video.delete()
    return Response({'status': 'deleted'})

@api_view(['POST'])
@permission_classes([AllowAny])
def trigger_scan(request):
    out = io.StringIO()
    call_command('scan_media', stdout=out)
    return Response({'output': out.getvalue()})

@api_view(['PATCH'])
@permission_classes([AllowAny])
def update_video(request, video_id):
    video = get_object_or_404(Video, id=video_id)
    allowed = {'title', 'description', 'year', 'language', 'media_type'}
    update_fields = []
    for field in allowed:
        if field not in request.data:
            continue
        value = request.data[field]
        if field == 'year':
            if value in (None, '', 'null'):
                value = None
            else:
                try:
                    value = int(value)
                except (ValueError, TypeError):
                    value = None
        setattr(video, field, value)
        update_fields.append(field)
    if update_fields:
        video.save(update_fields=update_fields)
    return Response({'status': 'updated'})

@api_view(['POST'])
@permission_classes([AllowAny])
def reset_progress(request, video_id):
    from django.contrib.auth.models import User
    user, _ = User.objects.get_or_create(username='local_dev')
    video = get_object_or_404(Video, id=video_id)
    WatchProgress.objects.filter(user=user, video=video).delete()
    return Response({'status': 'reset'})

def stream_video(request, video_id):
    video = get_object_or_404(Video, id=video_id)
    path = os.path.join(settings.LOCAL_MEDIA_DIR, video.file_path)

    if not os.path.exists(path):
        return HttpResponseNotFound('Video file not found.')

    browser_path = browser_ready_path(path)
    if path != browser_path and os.path.exists(browser_path) and os.path.getsize(browser_path) > 0:
        path = browser_path

    is_download = request.GET.get('download', 'false').lower() == 'true'
    range_header = request.META.get('HTTP_RANGE', '').strip()
    range_match = re.match(r'bytes=(\d+)-(\d*)', range_header)
    size = os.path.getsize(path)
    if path.endswith('.mp4') or path.endswith('.m4v'):
        content_type = 'video/mp4'
    elif path.endswith('.webm'):
        content_type = 'video/webm'
    else:
        guessed_type, _ = mimetypes.guess_type(path)
        content_type = guessed_type or 'video/mp4'

    if range_match and not is_download:
        first_byte, last_byte = range_match.groups()
        first_byte = int(first_byte) if first_byte else 0
        last_byte = int(last_byte) if last_byte else size - 1
        
        if last_byte >= size:
            last_byte = size - 1
        
        length = last_byte - first_byte + 1

        def file_iterator(file_path, offset=0, chunk_size=CHUNK_SIZE, num_bytes=length):
            with open(file_path, 'rb') as f:
                f.seek(offset)
                bytes_left = num_bytes
                while bytes_left > 0:
                    read_size = min(chunk_size, bytes_left)
                    data = f.read(read_size)
                    if not data:
                        break
                    bytes_left -= len(data)
                    yield data

        resp = StreamingHttpResponse(file_iterator(path, offset=first_byte, num_bytes=length), status=206, content_type=content_type)
        resp['Content-Length'] = str(length)
        resp['Content-Range'] = f'bytes {first_byte}-{last_byte}/{size}'
    else:
        # Full content response
        def file_iterator(file_path, chunk_size=CHUNK_SIZE):
            with open(file_path, 'rb') as f:
                while True:
                    data = f.read(chunk_size)
                    if not data:
                        break
                    yield data
                    
        resp = StreamingHttpResponse(file_iterator(path), content_type=content_type)
        resp['Content-Length'] = str(size)
        if is_download:
            resp['Content-Disposition'] = f'attachment; filename="{video.original_filename}"'

    resp['Accept-Ranges'] = 'bytes'
    return resp

@api_view(['POST', 'PATCH', 'GET'])
@permission_classes([AllowAny]) # Allowing any for simple localhost dev
def sync_progress(request, video_id):
    from django.contrib.auth.models import User
    user, _ = User.objects.get_or_create(username='local_dev')
    video = get_object_or_404(Video, id=video_id)
    
    if request.method == 'GET':
        progress = WatchProgress.objects.filter(user=user, video=video).first()
        return Response({
            'last_position_seconds': progress.last_position_seconds if progress else 0,
            'is_finished': progress.is_finished if progress else False
        })
        
    last_position_seconds = request.data.get('last_position_seconds', 0)
    is_finished = request.data.get('is_finished', False)
    
    progress, created = WatchProgress.objects.update_or_create(
        user=user, 
        video=video,
        defaults={
            'last_position_seconds': int(last_position_seconds),
            'is_finished': is_finished in [True, 'true', 'True', 1]
        }
    )
    
    return Response({'status': 'success', 'last_position_seconds': progress.last_position_seconds})
