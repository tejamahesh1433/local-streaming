import os
from django.conf import settings
from django.core.management.base import BaseCommand
from streamer.models import Video
from streamer.media_utils import (
    VIDEO_EXTENSIONS,
    detect_media_type,
    browser_ready_path,
    ensure_browser_ready_copy,
    generate_thumbnail,
    needs_browser_ready_copy,
    parse_title,
    probe_video,
    quality_label,
)


class Command(BaseCommand):
    help = 'Scan LOCAL_MEDIA_DIR for video files, sync metadata, and generate thumbnails.'

    def handle(self, *args, **options):
        media_dir = settings.LOCAL_MEDIA_DIR

        if not os.path.isdir(media_dir):
            self.stderr.write(self.style.ERROR(f'LOCAL_MEDIA_DIR does not exist: {media_dir}'))
            return

        created_count = 0
        removed_count = 0

        for video in Video.objects.all():
            full_path = os.path.join(media_dir, video.file_path)
            if not os.path.exists(full_path):
                self.stdout.write(self.style.WARNING(f'Removed (missing file): {video.file_path}'))
                video.delete()
                removed_count += 1
                continue

            ready_path = ensure_browser_ready_copy(full_path)
            if ready_path != full_path:
                video.file_path = os.path.relpath(ready_path, media_dir)
                video.original_filename = os.path.basename(ready_path)
                video.quality = ''
                video.save(update_fields=['file_path', 'original_filename', 'quality'])
                self.stdout.write(self.style.SUCCESS(f'Prepared browser copy: {video.file_path}'))

        existing_paths = set(Video.objects.values_list('file_path', flat=True))

        thumbnail_dir = os.path.join(settings.MEDIA_ROOT, 'thumbnails')
        os.makedirs(thumbnail_dir, exist_ok=True)

        updated_count = 0
        for video in Video.objects.filter(quality=''):
            full_path = os.path.join(media_dir, video.file_path)
            name_without_ext = os.path.splitext(os.path.basename(video.file_path))[0]
            if name_without_ext.endswith('.browser'):
                name_without_ext = name_without_ext[:-8]
            parsed = parse_title(name_without_ext)
            probe = probe_video(full_path)

            video.title = parsed['title'] or name_without_ext
            video.original_filename = video.original_filename or os.path.basename(video.file_path)
            video.file_size_bytes = os.path.getsize(full_path)
            video.duration_seconds = probe['duration']
            video.width = probe['width']
            video.height = probe['height']
            video.quality = quality_label(probe['width'], probe['height'])
            video.year = parsed['year']
            video.language = parsed['language'] or ''
            video.media_type = detect_media_type(name_without_ext)

            thumbnail_path = os.path.join(thumbnail_dir, f'{video.id}.jpg')
            if generate_thumbnail(full_path, thumbnail_path, probe['duration']):
                video.thumbnail_url = f'{settings.MEDIA_URL}thumbnails/{video.id}.jpg'

            video.save()
            updated_count += 1
            self.stdout.write(self.style.SUCCESS(f'Updated: {video.file_path}'))

        for root, _dirs, files in os.walk(media_dir):
            for filename in files:
                ext = os.path.splitext(filename)[1].lower()
                if ext not in VIDEO_EXTENSIONS:
                    continue

                full_path = os.path.join(root, filename)
                if needs_browser_ready_copy(full_path) and os.path.exists(browser_ready_path(full_path)):
                    continue

                full_path = ensure_browser_ready_copy(full_path)
                filename = os.path.basename(full_path)
                relative_path = os.path.relpath(full_path, media_dir)

                if relative_path in existing_paths:
                    continue

                name_without_ext = os.path.splitext(filename)[0]
                if name_without_ext.endswith('.browser'):
                    name_without_ext = name_without_ext[:-8]
                parsed = parse_title(name_without_ext)
                probe = probe_video(full_path)

                video = Video.objects.create(
                    title=parsed['title'] or name_without_ext,
                    original_filename=filename,
                    file_path=relative_path,
                    file_size_bytes=os.path.getsize(full_path),
                    duration_seconds=probe['duration'],
                    width=probe['width'],
                    height=probe['height'],
                    quality=quality_label(probe['width'], probe['height']),
                    year=parsed['year'],
                    language=parsed['language'] or '',
                    media_type=detect_media_type(name_without_ext),
                )

                thumbnail_path = os.path.join(thumbnail_dir, f'{video.id}.jpg')
                if generate_thumbnail(full_path, thumbnail_path, probe['duration']):
                    video.thumbnail_url = f'{settings.MEDIA_URL}thumbnails/{video.id}.jpg'
                    video.save(update_fields=['thumbnail_url'])

                existing_paths.add(relative_path)
                created_count += 1
                self.stdout.write(self.style.SUCCESS(f'Added: {relative_path}'))

        self.stdout.write(self.style.SUCCESS(
            f'Done. {created_count} new video(s) added, {updated_count} updated, {removed_count} removed.'
        ))
