"""
Resilient Redis cache backend with automatic in-process LocMemCache fallback.
If Redis temporarily disconnects, times out, or hits memory pressure, requests
degrade gracefully to per-worker memory instead of crashing with HTTP 500.
"""
import logging
import time

from django.core.cache.backends.locmem import LocMemCache
from django.core.cache.backends.redis import RedisCache

logger = logging.getLogger('core.cache')

_COOLDOWN_SEC = 15.0  # avoid hammering a dead Redis socket on every request


class ResilientRedisCache(RedisCache):
    def __init__(self, server, params):
        super().__init__(server, params)
        self._fallback = LocMemCache('algomind-redis-fallback', params)
        self._down_until = 0.0
        self._last_warn = 0.0

    def _warn_once(self, op, exc):
        now = time.monotonic()
        self._down_until = now + _COOLDOWN_SEC
        if now - self._last_warn >= 30.0:
            self._last_warn = now
            logger.warning('Redis %s failed (%s); using in-memory fallback for %.0fs', op, exc, _COOLDOWN_SEC)

    def _redis_ready(self):
        return time.monotonic() >= self._down_until

    def get(self, key, default=None, version=None):
        if not self._redis_ready():
            return self._fallback.get(key, default, version=version)
        try:
            return super().get(key, default, version=version)
        except Exception as exc:
            self._warn_once('get', exc)
            return self._fallback.get(key, default, version=version)

    def set(self, key, value, timeout=None, version=None):
        if not self._redis_ready():
            return self._fallback.set(key, value, timeout=timeout, version=version)
        try:
            return super().set(key, value, timeout=timeout, version=version)
        except Exception as exc:
            self._warn_once('set', exc)
            return self._fallback.set(key, value, timeout=timeout, version=version)

    def add(self, key, value, timeout=None, version=None):
        if not self._redis_ready():
            return self._fallback.add(key, value, timeout=timeout, version=version)
        try:
            return super().add(key, value, timeout=timeout, version=version)
        except Exception as exc:
            self._warn_once('add', exc)
            return self._fallback.add(key, value, timeout=timeout, version=version)

    def delete(self, key, version=None):
        self._fallback.delete(key, version=version)
        if not self._redis_ready():
            return False
        try:
            return super().delete(key, version=version)
        except Exception as exc:
            self._warn_once('delete', exc)
            return False

    def delete_many(self, keys, version=None):
        self._fallback.delete_many(keys, version=version)
        if not self._redis_ready():
            return
        try:
            return super().delete_many(keys, version=version)
        except Exception as exc:
            self._warn_once('delete_many', exc)
            return

    def get_many(self, keys, version=None):
        if not self._redis_ready():
            return self._fallback.get_many(keys, version=version)
        try:
            return super().get_many(keys, version=version)
        except Exception as exc:
            self._warn_once('get_many', exc)
            return self._fallback.get_many(keys, version=version)

    def set_many(self, mapping, timeout=None, version=None):
        if not self._redis_ready():
            return self._fallback.set_many(mapping, timeout=timeout, version=version)
        try:
            return super().set_many(mapping, timeout=timeout, version=version)
        except Exception as exc:
            self._warn_once('set_many', exc)
            return self._fallback.set_many(mapping, timeout=timeout, version=version)

    def has_key(self, key, version=None):
        if not self._redis_ready():
            return self._fallback.has_key(key, version=version)
        try:
            return super().has_key(key, version=version)
        except Exception as exc:
            self._warn_once('has_key', exc)
            return self._fallback.has_key(key, version=version)

    def incr(self, key, delta=1, version=None):
        if not self._redis_ready():
            return self._fallback.incr(key, delta=delta, version=version)
        try:
            return super().incr(key, delta=delta, version=version)
        except Exception as exc:
            self._warn_once('incr', exc)
            return self._fallback.incr(key, delta=delta, version=version)
