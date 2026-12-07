"""Export the March 19, 2026 Tripy frontend to the /tripy/ GitHub Pages path."""
import json
import shutil
import sys
from pathlib import Path


def prepare():
    frontend = Path('frontend').resolve()
    app = frontend / 'src/app'
    # GitHub Pages has no server runtime. The Next HTTP routes remain in the source revision.
    shutil.rmtree(app / 'api')
    config = frontend / 'next.config.ts'
    config.write_text(config.read_text().replace('const nextConfig: NextConfig = {', """const nextConfig: NextConfig = {
      output: 'export',
      basePath: '/tripy',
      trailingSlash: true,
      experimental: { cpus: 2 },
      typescript: { ignoreBuildErrors: true },
      eslint: { ignoreDuringBuilds: true },
    """).replace('  images: {', '  images: {\n    unoptimized: true,'))
    # Export a shell for historical routes whose IDs are supplied by the backend.
    for page in app.glob('**/page.tsx'):
        dynamic = [p[1:-1] for p in page.parts if p.startswith('[') and p.endswith(']')]
        if not dynamic:
            continue
        param = dynamic[0]
        archived = page.with_name('OriginalPage.tsx')
        page.rename(archived)
        if "({ params }" in archived.read_text():
            render = f"export default function Page(props: {{ params: Promise<{{ {param}: string }}> }}) {{ return <OriginalPage params={{props.params}} />; }}"
        else:
            render = "export default function Page() { return <OriginalPage />; }"
        page.write_text("import OriginalPage from './OriginalPage';\n" + f"export function generateStaticParams() {{ return [{{ {param}: 'tripy-route-id' }}]; }}\n" + render + "\n")
    manifest = app / 'manifest.json'
    data = json.loads(manifest.read_text())
    for icon in data['icons']:
        icon['src'] = '/tripy' + icon['src']
    manifest.write_text(json.dumps(data))


def finish():
    out = Path('frontend/out')
    templates = [p for p in out.rglob('index.html') if 'tripy-route-id' in p.parts]
    routes = [('/tripy/' + p.parent.relative_to(out).as_posix() + '/').split('tripy-route-id') for p in templates]
    fallback = """(async function () {
      const path = location.pathname.replace(/\\/?$/, '/');
      const paths = ROUTE_PATHS;
      for (const [prefix, suffix] of paths) {
        if (!path.startsWith(prefix) || !path.endsWith(suffix)) continue;
        const id = path.slice(prefix.length, path.length - suffix.length);
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) continue;
        const response = await fetch(prefix + 'tripy-route-id' + suffix);
        if (!response.ok) return;
        const html = (await response.text()).replaceAll('tripy-route-id', id);
        document.open();
        document.write(html);
        document.close();
        return;
      }
    })().catch(() => {});""".replace('ROUTE_PATHS', json.dumps(routes))
    (out / 'pages-router.js').write_text(fallback)
    for path in [out / '404.html', out / '404/index.html']:
        if path.exists():
            path.write_text(path.read_text().replace('</body>', '<script src="/tripy/pages-router.js"></script></body>'))
    (out / '.nojekyll').touch()


if __name__ == '__main__':
    if sys.argv[1:] == ['prepare']:
        prepare()
    elif sys.argv[1:] == ['finish']:
        finish()
    else:
        raise SystemExit('Expected prepare or finish')
