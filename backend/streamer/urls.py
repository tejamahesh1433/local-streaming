from django.urls import path
from .views import (
    stream_video,
    sync_progress,
    list_videos,
    storage_stats,
    video_detail,
    toggle_favorite,
    toggle_watch_later,
    toggle_hidden,
    upload_video,
    delete_video,
    trigger_scan,
    upload_subtitle,
    delete_subtitle,
)

urlpatterns = [
    path('stream/<int:video_id>/', stream_video, name='stream_video'),
    path('progress/<int:video_id>/', sync_progress, name='sync_progress'),
    path('videos/', list_videos, name='list_videos'),
    path('videos/<int:video_id>/', video_detail, name='video_detail'),
    path('videos/<int:video_id>/delete/', delete_video, name='delete_video'),
    path('videos/<int:video_id>/subtitles/', upload_subtitle, name='upload_subtitle'),
    path('subtitles/<int:subtitle_id>/', delete_subtitle, name='delete_subtitle'),
    path('storage/', storage_stats, name='storage_stats'),
    path('favorites/<int:video_id>/', toggle_favorite, name='toggle_favorite'),
    path('watchlist/<int:video_id>/', toggle_watch_later, name='toggle_watch_later'),
    path('upload/', upload_video, name='upload_video'),
    path('scan/', trigger_scan, name='trigger_scan'),
]
