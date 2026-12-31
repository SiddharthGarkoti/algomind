import logging
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger('core.exceptions')


def custom_exception_handler(exc, context):
    """
    Centralized DRF exception handler:
    - Preserves standard DRF validation/auth error payloads (and field keys).
    - Ensures a consistent 'detail' key exists for non-dict or list payloads.
    - Logs unhandled server exceptions and returns a safe 500 JSON response
      without exposing internal tracebacks to clients.
    """
    response = exception_handler(exc, context)
    view = context.get('view')
    request = context.get('request')

    if response is None:
        user_id = getattr(getattr(request, 'user', None), 'id', None)
        method = getattr(request, 'method', '?')
        path = getattr(request, 'path', '?')
        logger.exception(
            'Unhandled API exception in %s (%s %s, user=%s)',
            view.__class__.__name__ if view else 'UnknownView',
            method,
            path,
            user_id,
            exc_info=exc,
        )
        return Response(
            {'detail': 'An internal server error occurred. Please try again later.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if isinstance(response.data, list):
        response.data = {'detail': response.data[0] if response.data else 'Request failed.', 'errors': response.data}
    elif isinstance(response.data, dict) and 'detail' not in response.data:
        # Preserve field-level validation errors while providing a top-level detail message
        first_msg = None
        for val in response.data.values():
            if isinstance(val, list) and val:
                first_msg = str(val[0])
                break
            if isinstance(val, str):
                first_msg = val
                break
        if first_msg:
            response.data = {**response.data, 'detail': first_msg}

    return response
