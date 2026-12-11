npx esbuild src/main.js --bundle --splitting --format=esm --minify --outdir=public/app --target=es2020 --log-level=warning
V=$(date +%s); sed -i -E "s#app/main.js\?v=[A-Za-z0-9]+#app/main.js?v=$V#" public/index.html
