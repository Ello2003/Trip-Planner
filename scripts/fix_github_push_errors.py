#!/usr/bin/env python3
from pathlib import Path

p = Path('src/App.tsx')
t = p.read_text(encoding='utf-8')

if 'githubUserError' not in t:
    t = t.replace(
        "githubFetchRemote\n} from './utils/githubSync';",
        "githubFetchRemote,\n  githubUserError\n} from './utils/githubSync';",
        1,
    )

t = t.replace(
    "setSyncStatus({ kind: 'error', text: 'Push failed' });",
    "setSyncStatus({ kind: 'error', text: githubUserError('push', err) });",
)
t = t.replace(
    "showToast('Push failed');",
    "console.error('GitHub push failed', err); showToast(githubUserError('push', err));",
)
t = t.replace(
    "text: err.message === 'github-auth-failed' ? 'Sync failed: check token' : 'Sync failed'",
    "text: githubUserError('push', err)",
)
t = t.replace(
    "setSyncStatus({ kind: 'error', text: 'Pull failed' });",
    "setSyncStatus({ kind: 'error', text: githubUserError('pull', err) });",
)
t = t.replace(
    "showToast('Pull failed');",
    "showToast(githubUserError('pull', err));",
)
t = t.replace('} catch (_) {\n      setSyncStatus({ kind: \'error\', text: githubUserError(\'pull\', err) });', '} catch (err: any) {\n      setSyncStatus({ kind: \'error\', text: githubUserError(\'pull\', err) });')

p.write_text(t)
assert 'githubUserError' in t, 'githubUserError missing'
assert "showToast('Push failed')" not in t, 'generic push toast still present'
print('patched App.tsx OK')
