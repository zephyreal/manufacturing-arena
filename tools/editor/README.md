`web/vendor/editor.js` 是由 `entry.js` 打包出来的，只有要改编辑器时才需要重新打包：

    npm install @codemirror/state @codemirror/view @codemirror/commands @codemirror/language @codemirror/autocomplete @codemirror/lang-python @lezer/highlight esbuild
    npx esbuild entry.js --bundle --minify --format=iife --global-name=Editor --outfile=../../web/vendor/editor.js
