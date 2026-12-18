# Build /apartment/index.html from the editable source in this folder.
# Usage, from the repo root: python3 _tools/apartment/build.py
# The source loads three.js r170 from jsdelivr so it runs standalone; this swaps in the
# vendored copy under apartment/vendor/three, writes the site <head>, and cache-busts images.
# Images live in apartment/assets and are edited in place.
import os, re, hashlib
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = os.path.join(root, '_tools/apartment')
dst = os.path.join(root, 'apartment')
h = open(src + '/index.html').read()
ver = hashlib.sha1(h.encode()).hexdigest()[:8]
desc = 'An explorable 3D model of my apartment, rebuilt from a walkthrough video. Walk through it, take the guided tour, or look at it as a dollhouse or a floor plan.'
head = f'''<title>Apartment Walkthrough | Joe Ferber</title>
<meta name="description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:title" content="Apartment Walkthrough">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="https://joeferber.com/apartment/">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/assets/favicon.svg?v=2" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png?v=2">'''
h = re.sub(r'<title>[^<]*</title>\n<meta name="claude:search"[^\n]*', lambda m: head, h, count=1)
assert 'Apartment Walkthrough | Joe Ferber' in h
h = h.replace('"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"', '"three":"./vendor/three/three.module.min.js"')
h = h.replace('"three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"', '"three/addons/":"./vendor/three/addons/"')
assert 'cdn.jsdelivr' not in h
# cache-bust the images whenever the page changes
n = h.count("'assets/' + name"); assert n == 1, n
h = h.replace("'assets/' + name", f"'assets/' + name + '?v={ver}'")
h = h.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Single-file page. three.js r170 is vendored under vendor/three. -->', 1)
open(dst + '/index.html', 'w').write(h)
print('ok', ver)
