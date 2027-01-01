"""Run the standalone app's test suite with an isolated temporary browser profile."""
import os
from pathlib import Path
import subprocess
import sys

folder = Path(__file__).resolve().parent
output = folder / 'test-output'
fixtures = output / 'fixtures'
fixtures.mkdir(parents=True, exist_ok=True)
channel = sys.argv[1] if len(sys.argv) > 1 else 'chrome'
if channel not in ('chrome','msedge'):
    raise SystemExit('Choose chrome or msedge')
env = dict(os.environ, CHANNEL=channel, OUT=str(output), FIXTURES=str(fixtures))
for cmd in ([sys.executable, 'verify.py', 'fixtures', str(fixtures)],
            ['node', 'test.cjs', 'index.html'],
            [sys.executable, 'verify.py', 'check', str(output)]):
    subprocess.run(cmd, cwd=folder, env=env, check=True)

