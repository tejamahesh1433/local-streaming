# StreamHub 🎬

![Next.js](https://img.shields.io/badge/Next.js-15.0-black?style=flat&logo=next.js)
![React](https://img.shields.io/badge/React-19.0-blue?style=flat&logo=react)
![Django](https://img.shields.io/badge/Django-5.1-0C4B33?style=flat&logo=django)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=flat&logo=typescript)

A beautiful, high-performance local streaming server for your personal video library. StreamHub scans a local media folder, serves video using byte-range streaming for instant seeking, and provides a modern Netflix-style web UI to browse, search, and play your collection.

---

## ✨ Features

- 🍿 **Netflix-Style UI**: A premium, dynamic dashboard built with Next.js, Framer Motion, and Tailwind CSS.
- 🚀 **Instant Playback**: Byte-range requests in Django ensure videos start instantly and seeking is seamless, with zero buffering on large files.
- 📁 **Automated Scanning**: Python management commands use `ffmpeg`/`ffprobe` to automatically generate thumbnails, calculate durations, and map your media files.
- 📚 **Library Management**: Filter by categories (Movies, Series, Telugu, English), track your "Continue Watching" progress, and mark videos as "Favorites" or "Watch Later".
- 🤫 **Hidden Content**: Hide specific videos from the main library grid.
- 📊 **Storage Stats**: Real-time tracking of library disk usage and available free space.
- 🎲 **Surprise Me**: Can't decide? Let StreamHub pick a random video for you.
- ⌨️ **Keyboard Shortcuts**: Fully featured custom video player with keyboard support (Space to pause, Arrows to seek, M to mute).

## 🛠️ Technology Stack

**Backend**
- Python / Django 5.1
- Django REST Framework
- SQLite Database
- FFmpeg (Thumbnail generation & metadata probing)

**Frontend**
- Next.js 15 (App Router)
- React 19
- TypeScript
- Tailwind CSS
- Framer Motion (Animations)
- TanStack React Query (State management)
- Lucide React (Icons)

## 🚀 Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+
- [FFmpeg](https://ffmpeg.org/download.html) installed and available on your system `PATH`

### 1. Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a virtual environment:
   ```bash
   python3 -m venv env
   source env/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Configure your media directory:
   Open `backend/core/settings.py` and set `LOCAL_MEDIA_DIR` to the absolute path of your video folder.
5. Run migrations and scan your media:
   ```bash
   python manage.py migrate
   python manage.py scan_media
   ```
6. Start the server:
   ```bash
   python manage.py runserver 8000
   ```

### 2. Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser!

*(Note: The frontend expects the backend to be running at `http://localhost:8000`. You can override this by setting `NEXT_PUBLIC_API_URL` in an `.env.local` file).*

## 📖 Usage

- **Scanning New Media**: Drop new videos into your media folder and run `python manage.py scan_media` from the backend directory to update the database.
- **Supported Formats**: Best experience with `.mp4` and `.webm`. (Browser compatibility applies).
