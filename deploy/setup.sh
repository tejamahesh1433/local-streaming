#!/usr/bin/env bash
# Run once on the Ubuntu server as a sudo-capable user (not root).
# Usage:  bash deploy/setup.sh
# Edit the variables in the CONFIGURE section before running.
set -euo pipefail

# ── CONFIGURE ─────────────────────────────────────────────────────────────────
INSTALL_DIR="/opt/streamhub"
VIDEO_DIR="/data/videos"          # where your .mp4/.mkv files live
DOMAIN="stream.yourdomain.com"    # replace with your actual subdomain
# ──────────────────────────────────────────────────────────────────────────────

echo "==> Installing system dependencies"
sudo apt-get update -qq
sudo apt-get install -y python3 python3-venv python3-pip nodejs npm nginx ffmpeg

echo "==> Creating streamhub user"
sudo useradd -r -s /bin/false streamhub 2>/dev/null || echo "user already exists"

echo "==> Creating directories"
sudo mkdir -p "$INSTALL_DIR"/{backend,frontend}
sudo mkdir -p /var/log/streamhub
sudo mkdir -p "$VIDEO_DIR"
sudo chown -R streamhub:streamhub "$INSTALL_DIR" /var/log/streamhub

echo "==> Copying project files"
sudo cp -r backend/. "$INSTALL_DIR/backend/"
sudo cp -r frontend/. "$INSTALL_DIR/frontend/"
sudo chown -R streamhub:streamhub "$INSTALL_DIR"

echo "==> Setting up Python venv"
sudo -u streamhub python3 -m venv "$INSTALL_DIR/backend/env"
sudo -u streamhub "$INSTALL_DIR/backend/env/bin/pip" install -q -r "$INSTALL_DIR/backend/requirements.txt"

echo "==> Generating .env"
SECRET=$(python3 -c "import secrets; print(secrets.token_urlsafe(50))")
sudo tee "$INSTALL_DIR/backend/.env" > /dev/null <<EOF
DJANGO_SECRET_KEY=${SECRET}
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=${DOMAIN},localhost,127.0.0.1
DJANGO_DB_DIR=${INSTALL_DIR}/backend
DJANGO_MEDIA_ROOT=${INSTALL_DIR}/backend/media
LOCAL_MEDIA_DIR=${VIDEO_DIR}
EOF
sudo chown streamhub:streamhub "$INSTALL_DIR/backend/.env"
sudo chmod 600 "$INSTALL_DIR/backend/.env"

echo "==> Running Django setup"
cd "$INSTALL_DIR/backend"
sudo -u streamhub bash -c "
    set -a && source .env && set +a
    env/bin/python manage.py migrate --noinput
    env/bin/python manage.py collectstatic --noinput
"

echo "==> Installing Node dependencies and building frontend"
sudo -u streamhub bash -c "
    cd $INSTALL_DIR/frontend
    npm ci --omit=dev
    npm run build
"

echo "==> Installing nginx config"
sudo cp deploy/nginx.conf /etc/nginx/sites-available/streamhub
# Patch the alias paths to match INSTALL_DIR
sudo sed -i "s|/opt/streamhub|${INSTALL_DIR}|g" /etc/nginx/sites-available/streamhub
sudo ln -sf /etc/nginx/sites-available/streamhub /etc/nginx/sites-enabled/streamhub
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

echo "==> Installing systemd services"
for svc in streamhub-api streamhub-frontend; do
    sudo cp "deploy/${svc}.service" /etc/systemd/system/
    sudo sed -i "s|/opt/streamhub|${INSTALL_DIR}|g" "/etc/systemd/system/${svc}.service"
done
sudo systemctl daemon-reload
sudo systemctl enable --now streamhub-api streamhub-frontend

echo ""
echo "Done! Services are running."
echo "  Status:  sudo systemctl status streamhub-api streamhub-frontend"
echo "  API logs: sudo journalctl -u streamhub-api -f"
echo ""
echo "Next: set up the Cloudflare tunnel — see deploy/cloudflared-config.yml"
