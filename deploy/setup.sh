#!/usr/bin/env bash
# Run once on the Ubuntu server as a sudo-capable user (not root).
# Usage:  bash deploy/setup.sh
# Edit the variables in the CONFIGURE section before running.
set -euo pipefail

# ── CONFIGURE ─────────────────────────────────────────────────────────────────
INSTALL_DIR="/opt/streamhub"
STATE_DIR="/var/lib/streamhub"
VIDEO_DIR="/data/videos"          # where your .mp4/.mkv files live
DOMAIN="stream.yourdomain.com"    # replace with your actual subdomain
HTTP_PORT="8090"                  # use 80 only if nothing else is using it
FRONTEND_PORT="3090"              # avoid common Docker/app ports like 3000
# ──────────────────────────────────────────────────────────────────────────────

echo "==> Installing system dependencies"
sudo apt-get update -qq
sudo apt-get install -y ca-certificates curl gnupg python3 python3-venv python3-pip nginx ffmpeg

PYTHON_BIN="$(command -v python3)"
"$PYTHON_BIN" - <<'PY'
import sys
if sys.version_info < (3, 12):
    raise SystemExit("Python 3.12+ is required. Use Ubuntu 24.04+ or install Python 3.12 before running this script.")
PY

if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(process.versions.node.split('.')[0] >= 20 ? 0 : 1)" 2>/dev/null; then
    echo "==> Installing Node.js 20"
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi
if ! npm -v | awk -F. '{ exit !(($1 > 10) || ($1 == 10 && $2 >= 5)) }'; then
    echo "==> Updating npm"
    sudo npm install -g npm@10
fi

echo "==> Creating streamhub user"
sudo useradd -r -d "$STATE_DIR" -s /bin/false streamhub 2>/dev/null || echo "user already exists"
sudo usermod -d "$STATE_DIR" streamhub

echo "==> Creating directories"
sudo mkdir -p "$INSTALL_DIR"/{backend,frontend,deploy}
sudo mkdir -p "$STATE_DIR"/{.cache,.npm}
sudo mkdir -p /var/log/streamhub
sudo mkdir -p "$VIDEO_DIR"
sudo chown -R streamhub:streamhub "$INSTALL_DIR" "$STATE_DIR" "$VIDEO_DIR" /var/log/streamhub

echo "==> Copying project files"
sudo cp -r backend/. "$INSTALL_DIR/backend/"
sudo cp -r frontend/. "$INSTALL_DIR/frontend/"
sudo cp -r deploy/. "$INSTALL_DIR/deploy/"
sudo chown -R streamhub:streamhub "$INSTALL_DIR"

echo "==> Setting up Python venv"
sudo -u streamhub env HOME="$STATE_DIR" "$PYTHON_BIN" -m venv "$INSTALL_DIR/backend/env"
sudo -u streamhub env HOME="$STATE_DIR" "$INSTALL_DIR/backend/env/bin/pip" install -q -r "$INSTALL_DIR/backend/requirements.txt"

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
    export HOME=$STATE_DIR
    set -a && source .env && set +a
    env/bin/python manage.py migrate --noinput
    env/bin/python manage.py collectstatic --noinput
"

echo "==> Installing Node dependencies and building frontend"
sudo -u streamhub bash -c "
    export HOME=$STATE_DIR
    export npm_config_cache=$STATE_DIR/.npm
    cd $INSTALL_DIR/frontend
    npm ci
    npm run build
"

echo "==> Installing nginx config"
sudo cp "$INSTALL_DIR/deploy/nginx.conf" /etc/nginx/sites-available/streamhub
# Patch the alias paths to match INSTALL_DIR
sudo sed -i "s|/opt/streamhub|${INSTALL_DIR}|g" /etc/nginx/sites-available/streamhub
sudo sed -i "s|listen 80;|listen ${HTTP_PORT};|g" /etc/nginx/sites-available/streamhub
sudo sed -i "s|127.0.0.1:3000|127.0.0.1:${FRONTEND_PORT}|g" /etc/nginx/sites-available/streamhub
sudo ln -sf /etc/nginx/sites-available/streamhub /etc/nginx/sites-enabled/streamhub
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx

echo "==> Installing systemd services"
for svc in streamhub-api streamhub-frontend; do
    sudo cp "$INSTALL_DIR/deploy/${svc}.service" /etc/systemd/system/
    sudo sed -i "s|/opt/streamhub|${INSTALL_DIR}|g" "/etc/systemd/system/${svc}.service"
done
sudo sed -i "s|PORT=3000|PORT=${FRONTEND_PORT}|g" /etc/systemd/system/streamhub-frontend.service
sudo sed -i "s|--port 3000|--port ${FRONTEND_PORT}|g" /etc/systemd/system/streamhub-frontend.service
sudo systemctl daemon-reload
sudo systemctl enable --now streamhub-api streamhub-frontend

echo ""
echo "Done! Services are running."
echo "  Status:  sudo systemctl status streamhub-api streamhub-frontend"
echo "  API logs: sudo journalctl -u streamhub-api -f"
echo ""
echo "Next: set up the Cloudflare tunnel — see deploy/cloudflared-config.yml"
