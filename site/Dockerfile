# ITECH NRS Exposure Check — static page served by nginx
# Deploy target: Vercel (framework=container). Anything that serves
# the static files on port 80 works; this keeps the page dependency-free.
# NOTE: site/default.conf carries a Content-Security-Policy with sha256 hashes
# of the inline <script> blocks in index.html. If you edit index.html, recompute
# the script-src hashes (or the page will not run). One-liner:
#   python3 -c "import re,hashlib,base64,pathlib; h=pathlib.Path('site/index.html').read_text(); print(' '.join('sha256-'+base64.b64encode(hashlib.sha256(b.encode()).digest()).decode() for b in re.findall(r'<script(?:[^>]*)>([\\s\\S]*?)</script>', h)))"
FROM nginx:1.27-alpine
COPY default.conf /etc/nginx/conf.d/default.conf
COPY index.html penalty-calculator.html privacy.html penalty.css penalty-calculator.js analytics.js 404.html robots.txt sitemap.xml og-image.jpg /usr/share/nginx/html/
EXPOSE 80
