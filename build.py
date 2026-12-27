"""Render the Flask page to static files in dist/ for GitHub Pages."""
import re
import shutil

from app import BASE_DIR, app

DIST = BASE_DIR / 'dist'


def build():
    response = app.test_client().get('/')
    assert response.status_code == 200, response.status
    # Relative paths work on both the custom domain and github.io/<repo>/.
    html = response.get_data(as_text=True).replace('="/static/', '="static/')

    shutil.rmtree(DIST, ignore_errors=True)
    shutil.copytree(BASE_DIR / 'static', DIST / 'static',
                    ignore=shutil.ignore_patterns('.*'))
    (DIST / 'index.html').write_text(html, encoding='utf-8')

    assets = re.findall(r'(?:src|href)="(static/[^"]+)"', html)
    missing = [a for a in assets if not (DIST / a).is_file()]
    assert assets and not missing, f'missing assets: {missing}'
    print(f'Built {DIST} ({len(assets)} assets)')


if __name__ == '__main__':
    build()
