# ITECH NRS Exposure Check — static page served by nginx
# Deploy target: Vercel (framework=container). Anything that serves
# the static files on port 80 works; this keeps the page dependency-free.
# NOTE: all page JavaScript lives in external files (home.js, penalty-calculator.js,
# analytics.js), so the CSP is a strict script-src 'self' with NO inline hashes. Do not add
# inline <script> blocks: a hash mismatch silently kills every button on the page.
FROM nginx:1.27-alpine
COPY default.conf /etc/nginx/conf.d/default.conf
COPY index.html penalty-calculator.html privacy.html penalty.css home.js penalty-calculator.js analytics.js 404.html robots.txt sitemap.xml og-image.jpg /usr/share/nginx/html/
EXPOSE 80
