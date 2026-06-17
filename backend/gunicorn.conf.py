import multiprocessing

bind = "127.0.0.1:8000"

# 2 workers is plenty for a single-user home server.
# Increase if you're serving multiple concurrent streams.
workers = 2
worker_class = "sync"

# Video streaming can be slow; give workers time to finish sending.
timeout = 300
keepalive = 5

# Logs — directory must exist before starting
accesslog = "/var/log/streamhub/gunicorn-access.log"
errorlog  = "/var/log/streamhub/gunicorn-error.log"
loglevel  = "info"

# Reload workers gracefully when code changes (disable in production)
reload = False
