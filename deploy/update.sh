#!/usr/bin/env bash
# Update an existing StreamHub install from this repository checkout.
# Usage: bash deploy/update.sh
set -euo pipefail

INSTALL_DIR="/opt/streamhub"
STATE_DIR="/var/lib/streamhub"
VIDEO_DIR="/data/videos"

echo "==> Syncing project files"
sudo mkdir -p "$INSTALL_DIR"/{backend,frontend,deploy} "$STATE_DIR"/{.cache,.npm} "$VIDEO_DIR"
sudo cp -r backend/. "$INSTALL_DIR/backend/"
sudo cp -r frontend/. "$INSTALL_DIR/frontend/"
sudo cp -r deploy/. "$INSTALL_DIR/deploy/"
sudo chown -R streamhub:streamhub "$INSTALL_DIR" "$STATE_DIR" "$VIDEO_DIR" /var/log/streamhub

echo "==> Updating Python dependencies and database"
sudo -u streamhub env HOME="$STATE_DIR" "$INSTALL_DIR/backend/env/bin/pip" install -q -r "$INSTALL_DIR/backend/requirements.txt"
sudo -u streamhub bash -c "
    export HOME=$STATE_DIR
    cd $INSTALL_DIR/backend
    set -a && source .env && set +a
    env/bin/python manage.py migrate --noinput
    env/bin/python manage.py collectstatic --noinput
"

echo "==> Updating frontend dependencies and build"
sudo -u streamhub bash -c "
    export HOME=$STATE_DIR
    export npm_config_cache=$STATE_DIR/.npm
    cd $INSTALL_DIR/frontend
    npm ci
    npm run build
"

echo "==> Refreshing service files"
sudo cp "$INSTALL_DIR/deploy/streamhub-api.service" /etc/systemd/system/streamhub-api.service
sudo cp "$INSTALL_DIR/deploy/streamhub-frontend.service" /etc/systemd/system/streamhub-frontend.service
sudo sed -i "s|/opt/streamhub|${INSTALL_DIR}|g" /etc/systemd/system/streamhub-api.service /etc/systemd/system/streamhub-frontend.service
sudo systemctl daemon-reload

echo "==> Restarting StreamHub"
sudo systemctl restart streamhub-api
sudo systemctl restart streamhub-frontend
sudo systemctl restart nginx
sudo systemctl --no-pager -l status streamhub-api streamhub-frontend nginx

echo ""
echo "Done. Open your app through Cloudflare or http://localhost:8090 on the server."
