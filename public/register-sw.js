      // Service worker da PWA (offline contra bots). Guardas deliberadas:
      //  - só em contexto seguro (HTTPS/localhost) e página de topo: dentro
      //    de um iframe embutido (ex.: espaço Muse) não regista, para não
      //    interferir com a cache/atualizações desse espaço;
      //  - nunca em dev do Vite (bundle servido de /src/): sem HMR partido;
      //  - "?nosw" é a válvula de escape: desregista o SW e limpa a cache.
      // Sem reload forçado a meio de uma partida: a versão nova entra no
      // próximo arranque (a navegação do SW é network-first).
      (function () {
        if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
        try {
          if (window.self !== window.top) return;
        } catch (e) {
          return;
        }
        if (new URLSearchParams(location.search).has('nosw')) {
          navigator.serviceWorker.getRegistrations().then(function (regs) {
            regs.forEach(function (r) { r.unregister(); });
          }).catch(function () {});
          if ('caches' in window) {
            caches.keys().then(function (names) {
              names.forEach(function (n) {
                if (n.indexOf('strike-war-team-') === 0) caches.delete(n);
              });
            }).catch(function () {});
          }
          return;
        }
        var bundle = document.querySelector('script[type="module"][src]');
        if (bundle && bundle.getAttribute('src').indexOf('/src/') !== -1) return;
        var register = function () {
          navigator.serviceWorker.register('./sw.js').then(function (reg) {
            document.addEventListener('visibilitychange', function () {
              if (document.visibilityState === 'visible') reg.update().catch(function () {});
            });
          }).catch(function () { /* sem SW o jogo continua online na mesma */ });
        };
        // Depois do load, para não competir com o download do jogo.
        if (document.readyState === 'complete') register();
        else window.addEventListener('load', register, { once: true });
      })();
