# AlgoMind Backend Dockerfile — Python 3.12 + g++ + OpenJDK 21 + Node.js 20
# Enables real multi-language code execution (Python, C++ -std=c++14, Java, JavaScript, SQL) on Render.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# Install compilers & runtimes for Arena / Versus IDE
RUN apt-get update && apt-get install -y --no-install-recommends \
        g++ \
        default-jdk-headless \
        nodejs \
        sqlite3 \
        ca-certificates \
        curl \
    && rm -rf /var/lib/apt/lists/*

# Verify installed runtimes during build
RUN python3 --version && g++ --version | head -n 1 && javac -version && node --version

WORKDIR /app

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY . .

# Collect static assets at build time (safe without DB connection)
RUN python manage.py collectstatic --noinput || true

# Run as non-root user for stronger runtime isolation
RUN useradd -m -r algomind && chown -R algomind:algomind /app
USER algomind

EXPOSE 8000

# Run migrations on startup, then launch Gunicorn
CMD ["sh", "-c", "python manage.py migrate --noinput && gunicorn core.wsgi:application -c gunicorn.conf.py"]
