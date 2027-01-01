#!/usr/bin/env python
import os
import sys

def main():
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError("Couldn't import Django.") from exc
    if len(sys.argv) >= 2 and sys.argv[1] == 'runserver':
        has_addrport = any(not arg.startswith('-') for arg in sys.argv[2:])
        if not has_addrport:
            sys.argv.append(os.environ.get('DJANGO_DEV_ADDRPORT', '127.0.0.1:8001'))
    execute_from_command_line(sys.argv)

if __name__ == '__main__':
    main()
