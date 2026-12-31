"""
Isolated Code Execution Sandbox Client (Judge0).
Never executes untrusted user code on the application server.
Enforces strict CPU time, wall time, and memory limits per submission.
"""
import base64
import binascii
import logging
import time
import requests
from django.conf import settings

logger = logging.getLogger('dsa')

# Judge0 CE standard language IDs
JUDGE0_LANGUAGE_IDS = {
    'c':           50,
    'cpp':         54,
    'c++':         54,
    'lld_cpp':     54,
    'java':        62,
    'lld_java':    62,
    'javascript':  63,
    'js':          63,
    'node':        63,
    'python':      71,
    'py':          71,
    'python3':     71,
    'lld_python':  71,
    'sql':         82,
    'mysql':       82,
    'postgres':    82,
    'postgresql':  82,
    'oracle':      82,
}

JUDGE0_FINAL_STATUS_IDS = {3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14}
MAX_CPU_TIME_SECONDS = 5.0
MAX_WALL_TIME_SECONDS = 10.0
MAX_MEMORY_KB = 262144  # 256 MB


def _encode_b64(text: str) -> str:
    return base64.b64encode((text or '').encode('utf-8')).decode('ascii')


def _decode_b64(value) -> str:
    if not value:
        return ''
    try:
        return base64.b64decode(value).decode('utf-8', errors='replace')
    except (ValueError, binascii.Error):
        return str(value)


def _judge0_headers() -> dict:
    headers = {'Content-Type': 'application/json'}
    token = getattr(settings, 'JUDGE0_AUTH_TOKEN', '')
    if token:
        headers['X-Auth-Token'] = token
    return headers


def classify_judge0_status(status_id: int | None, status_desc: str = '') -> str:
    if status_id == 3:
        return 'passed'
    if status_id == 4:
        return 'wrong_answer'
    if status_id == 5:
        return 'time_limit_exceeded'
    if status_id == 6:
        return 'compilation_error'
    if status_id in (7, 8, 9, 10, 11, 12):
        if 'memory' in (status_desc or '').lower():
            return 'memory_limit_exceeded'
        return 'runtime_error'
    return 'sandbox_unavailable'


def execute_in_sandbox(
    *,
    language: str,
    code: str,
    stdin: str = '',
    cpu_time_limit: float = 3.0,
    memory_limit_kb: int = 131072,
) -> dict:
    """
    Executes code in an isolated Judge0 sandbox with strict resource limits.
    Never falls back to local subprocess execution on the web server.
    """
    lang = (language or 'cpp').lower().strip()
    lang_id = JUDGE0_LANGUAGE_IDS.get(lang)
    if lang_id is None:
        return {
            'status': '6',
            'failure_category': 'compilation_error',
            'program_output': '',
            'program_message': '',
            'compiler_error': f'Unsupported language: {language}',
            'compiler_message': 'Unsupported Language',
            'output': f'Unsupported language: {language}',
            'time': '0.000',
            'memory': 0,
        }

    base_url = getattr(settings, 'JUDGE0_BASE_URL', '').rstrip('/')
    if not base_url:
        return {
            'status': '13',
            'failure_category': 'sandbox_unavailable',
            'program_output': '',
            'program_message': '',
            'compiler_error': 'Sandbox execution service is not configured.',
            'compiler_message': 'Sandbox Unavailable',
            'output': 'Sandbox execution service is not configured.',
            'time': '0.000',
            'memory': 0,
        }

    bounded_cpu = min(float(cpu_time_limit), MAX_CPU_TIME_SECONDS)
    bounded_wall = min(bounded_cpu * 2.0, MAX_WALL_TIME_SECONDS)
    bounded_mem = min(int(memory_limit_kb), MAX_MEMORY_KB)
    timeout = float(getattr(settings, 'JUDGE0_REQUEST_TIMEOUT', 15.0))
    poll_attempts = int(getattr(settings, 'JUDGE0_POLL_ATTEMPTS', 12))
    poll_interval = float(getattr(settings, 'JUDGE0_POLL_INTERVAL', 0.75))

    payload = {
        'language_id': lang_id,
        'source_code': _encode_b64(code),
        'stdin': _encode_b64(stdin),
        'cpu_time_limit': bounded_cpu,
        'wall_time_limit': bounded_wall,
        'memory_limit': bounded_mem,
    }

    try:
        sub_res = requests.post(
            f'{base_url}/submissions?base64_encoded=true&wait=false',
            json=payload,
            headers=_judge0_headers(),
            timeout=timeout,
        )
        sub_res.raise_for_status()
        token = sub_res.json().get('token')
        if not token:
            raise RuntimeError('Judge0 did not return a submission token.')

        result = {}
        for _ in range(poll_attempts):
            poll_res = requests.get(
                f'{base_url}/submissions/{token}?base64_encoded=true',
                headers=_judge0_headers(),
                timeout=timeout,
            )
            poll_res.raise_for_status()
            result = poll_res.json()
            sid = (result.get('status') or {}).get('id')
            if sid in JUDGE0_FINAL_STATUS_IDS:
                break
            time.sleep(poll_interval)
    except Exception as exc:
        logger.warning('Sandbox execution failed: %s', exc)
        return {
            'status': '13',
            'failure_category': 'sandbox_unavailable',
            'program_output': '',
            'program_message': '',
            'compiler_error': 'Code execution sandbox is temporarily unavailable.',
            'compiler_message': 'Sandbox Unavailable',
            'output': 'Code execution sandbox is temporarily unavailable.',
            'time': '0.000',
            'memory': 0,
        }

    status_info = result.get('status') or {}
    status_id = status_info.get('id')
    status_desc = status_info.get('description') or ''
    failure_cat = classify_judge0_status(status_id, status_desc)

    stdout = _decode_b64(result.get('stdout'))
    stderr = _decode_b64(result.get('stderr'))
    compile_output = _decode_b64(result.get('compile_output'))
    message = _decode_b64(result.get('message'))

    success = status_id == 3
    success_output = (stdout or 'Success (no output)').strip()
    error_output = (compile_output or stderr or message or status_desc or 'Execution failed').strip()

    return {
        'status': '0' if success else str(status_id or 1),
        'failure_category': failure_cat,
        'program_output': stdout,
        'program_message': success_output if success else '',
        'compiler_error': error_output if not success else '',
        'compiler_message': status_desc,
        'output': success_output if success else error_output,
        'time': result.get('time'),
        'memory': result.get('memory'),
    }
