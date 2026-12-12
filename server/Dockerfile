# WiiM TV server: everything the TV app needs, in one small image. Build from the server folder:
#   docker build -t wiim-tv .
FROM python:3.13-alpine
RUN apk add --no-cache openssl tzdata \
 && adduser -D -H -u 1000 wiimtv && mkdir /data && chown 1000:1000 /data
WORKDIR /app
COPY core/wiimtv.py core/fire.py core/run.py ./
COPY history/server.py ./history.py
COPY visual/relay.py visual/phone.html ./
ENV DATA_DIR=/data PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
VOLUME /data
EXPOSE 8097 8098 8099 8101 8102
USER 1000:1000
HEALTHCHECK --interval=60s --timeout=10s --start-period=30s --retries=3 \
  CMD python -I -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8098/health', timeout=5)"
CMD ["python", "-I", "/app/run.py"]
