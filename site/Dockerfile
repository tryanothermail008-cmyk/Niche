# ITECH NRS Exposure Check — static page served by nginx
# Deploy target: Vercel (framework=container). Anything that serves
# index.html on port 80 works; this keeps the page dependency-free.
FROM nginx:1.27-alpine
COPY index.html /usr/share/nginx/html/index.html
EXPOSE 80
