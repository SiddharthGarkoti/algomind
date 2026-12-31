import logging
import time
from django.conf import settings
from django.db import connection

logger = logging.getLogger('core.perf')


class QueryMonitoringMiddleware:
    """
    Lightweight query & latency monitoring middleware.
    Logs warnings when a request exceeds SLOW_REQUEST_MS (default 500ms)
    or executes more than HIGH_QUERY_COUNT (default 25) queries.
    """

    def __init__(self, get_response):
        self.get_response = get_response
        self.slow_ms = getattr(settings, 'SLOW_REQUEST_MS', 500)
        self.max_queries = getattr(settings, 'HIGH_QUERY_COUNT', 25)

    def __call__(self, request):
        start_time = time.perf_counter()
        start_queries = len(connection.queries) if settings.DEBUG else 0

        response = self.get_response(request)

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        query_count = (len(connection.queries) - start_queries) if settings.DEBUG else None

        if elapsed_ms >= self.slow_ms or (query_count is not None and query_count >= self.max_queries):
            logger.warning(
                'Slow/heavy request: %s %s -> %s in %.1fms (queries=%s)',
                request.method,
                request.path,
                response.status_code,
                elapsed_ms,
                query_count if query_count is not None else 'n/a',
            )

        return response
