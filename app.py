import importlib.util
import os
import sys

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(ROOT_DIR, 'backend')

if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

# Load backend/app.py under a distinct module name to avoid circular self-import
# when Render/Gunicorn imports this root file as `app` (e.g. `gunicorn app:app`).
_backend_app_path = os.path.join(BACKEND_DIR, 'app.py')
_spec = importlib.util.spec_from_file_location('bhc_backend_app', _backend_app_path)
_backend_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_backend_module)

app = _backend_module.app

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port)
