#!/usr/bin/env python3
"""Writes app/files.json: every file the phone app (Game Log's Browse side) keeps a copy of.

The app downloads these from yoshi.gg and swaps them in together, so its screens, the site's scripts and the data
always match. Run it after adding a site script, a page or a data file:

    python3 app/files.py           write app/files.json
    python3 app/files.py --check   exit 1 if app/files.json or app/index.html is out of date (tools/check.sh runs this)
"""
import json, pathlib, re, sys

REPO = pathlib.Path(__file__).resolve().parent.parent
# Site scripts the app doesn't use: share images and share cards open on yoshi.gg in the browser instead
NOT_IN_APP = {'share.js', 'card.js', 'profilecard.js', 'races.js'}  # races.js: recorded on yoshi.gg


def wanted():
    shell = (REPO / 'app/index.html').read_text()
    problems = [f'app/index.html does not load js/{f.name}'
                for f in sorted((REPO / 'js').glob('*.js')) if f.name not in NOT_IN_APP and f'src="js/{f.name}"' not in shell]
    code = ['app/index.html']
    # Everything the shell page loads (scripts and styles), in order
    for path in re.findall(r'(?:src|href)="([^"#?:]+)"', shell):
        if path != '/' and path not in code:
            if not (REPO / path).is_file(): problems.append(f'app/index.html loads {path}, which is not in the repo')
            code.append(path)
    code += [p for p in ('favicon.svg',) if (REPO / p).is_file()]
    # The site's pages: the app draws a page from its <main> markup
    code += sorted(f.name for f in REPO.glob('*.html') if re.search(r'<main\b', f.read_text()))
    data = sorted(f'data/{f.name}' for f in (REPO / 'data').glob('*.json')) + sorted(f'data/spotlight/{f.name}' for f in (REPO / 'data/spotlight').glob('*.json')) + ['metadata_data.json']
    return {'about': 'Written by app/files.py. The Game Log app keeps a copy of these files from yoshi.gg.',
            'files': code + data}, problems


def main():
    manifest, problems = wanted()
    text = json.dumps(manifest, indent=1) + '\n'
    target = REPO / 'app/files.json'
    if '--check' in sys.argv:
        if not target.is_file() or target.read_text() != text:
            problems.append('app/files.json is out of date: run python3 app/files.py')
        for p in problems: print('app:', p)
        sys.exit(1 if problems else 0)
    for p in problems: print('app:', p)
    target.write_text(text)
    print(f'app/files.json: {len(manifest["files"])} files')
    sys.exit(1 if problems else 0)


main()
