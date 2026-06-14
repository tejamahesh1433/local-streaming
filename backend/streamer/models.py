from typing import ClassVar
from django.db import models
from django.contrib.auth.models import User

class Video(models.Model):
    objects: ClassVar[models.Manager['Video']]

    title = models.CharField(max_length=255)
    original_filename = models.CharField(max_length=512, blank=True, default='')
    file_path = models.CharField(max_length=1024, default='test.mp4')
    description = models.TextField(blank=True, null=True)
    thumbnail_url = models.URLField(blank=True, null=True)

    file_size_bytes = models.BigIntegerField(default=0)
    duration_seconds = models.FloatField(default=0)
    width = models.IntegerField(null=True, blank=True)
    height = models.IntegerField(null=True, blank=True)
    quality = models.CharField(max_length=16, blank=True, default='')
    year = models.IntegerField(null=True, blank=True)
    language = models.CharField(max_length=32, blank=True, default='')
    media_type = models.CharField(max_length=16, default='movie')
    added_at = models.DateTimeField(auto_now_add=True)
    is_hidden = models.BooleanField(default=False)

    def __str__(self):
        return self.title

class WatchProgress(models.Model):
    objects: ClassVar[models.Manager['WatchProgress']]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='watch_progress')
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name='progress')
    last_position_seconds = models.IntegerField(default=0)
    is_finished = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('user', 'video')

    def __str__(self):
        return f"{self.user.username} - {self.video.title} - {self.last_position_seconds}s"

class Favorite(models.Model):
    objects: ClassVar[models.Manager['Favorite']]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='favorites')
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name='favorited_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'video')

    def __str__(self):
        return f"{self.user.username} - {self.video.title}"

class WatchLater(models.Model):
    objects: ClassVar[models.Manager['WatchLater']]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='watch_later')
    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name='watch_later_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'video')

    def __str__(self):
        return f"{self.user.username} - {self.video.title}"

class Subtitle(models.Model):
    objects: ClassVar[models.Manager['Subtitle']]

    video = models.ForeignKey(Video, on_delete=models.CASCADE, related_name='subtitles')
    language = models.CharField(max_length=32, blank=True, default='')
    file_path = models.CharField(max_length=1024)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.video.title} - {self.language or 'Unknown'}"
